/**
 * Framework-free request logic for POST /api/coach and GET /api/coach/status.
 *
 * The Next.js route files only translate between Request/Response and these
 * functions, so every path (401/403/503/429/502/200) is unit-tested with
 * injected dependencies and no network.
 *
 * Order of checks for POST:
 *   bearer token present → server can verify tokens → token valid → body valid
 *   → profile.aiConsent → emergency screen (fixed reply, no model) → provider
 *   and ledger configured → burst limit → evidence retrieval → cache (free) →
 *   budget caps with a worst-case pre-flight estimate → provider call →
 *   record usage → cache → citation validation.
 *
 * Citations: the server picks up to MAX_EVIDENCE_NOTES evidence notes for the
 * question with a deterministic keyword matcher (lib/coach/retrieve) and adds
 * them to the prompt. The evidence block is built from the registry on the
 * server, never from the request, and has its own cap (MAX_EVIDENCE_CHARS),
 * so MAX_CONTEXT_CHARS for the client's data summary is unchanged. Every reply,
 * fresh or cached, goes through validateCitations against exactly the ids that
 * were supplied, and is returned with structured citations { id, title, url }.
 * The raw model text is what is cached; validation is deterministic.
 */
import { z } from "zod";

import { bearerToken } from "@/lib/supabase/admin";

import {
  checkBudget,
  estimateCostUsd,
  maxRequestCostUsd,
  type BudgetDenyReason,
  type UsageLedger,
} from "./budget";
import type { BurstLimiter } from "./burst";
import { CACHE_TTL_MS, coachCacheKey } from "./cache";
import type { BudgetConfig } from "./config";
import { AiProviderError, type AiChatMessage, type AiProvider } from "./providers";
import { buildEvidenceContext, retrieveEvidence } from "@/lib/coach/retrieve";

import { validateCitations, type Citation } from "./citations";
import { buildUserPrompt, COACH_SYSTEM_PROMPT, screenInput, type SafetyCategory } from "./safety";

export const MAX_QUESTION_CHARS = 1000;
export const MAX_HISTORY_MESSAGES = 6;
export const MAX_HISTORY_MESSAGE_CHARS = 2000;
export const MAX_CONTEXT_CHARS = 6000;
/** Output allowance per reply (includes any model reasoning tokens). */
export const COACH_MAX_OUTPUT_TOKENS = 2048;

/**
 * Request body. `context` is a plain-text summary the browser builds from the
 * user's own data, which it read under row-level security with the user's own
 * session. Accepting it from the client is acceptable because:
 *  - it is the requesting user's own data, sent only after they opted in
 *    (profile.aiConsent, checked here on the server, not trusted from the client);
 *  - the server never uses it for authorization, identity, limits or billing:
 *    the user id comes from the verified access token, caps come from the
 *    service-role ledger;
 *  - the worst a user can do by editing it is get a worse answer about
 *    themselves, inside the same size and cost limits as everyone else.
 * The system prompt tells the model to treat it as data, not instructions.
 */
export const coachRequestSchema = z.object({
  question: z.string().trim().min(1).max(MAX_QUESTION_CHARS),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(MAX_HISTORY_MESSAGE_CHARS),
      }),
    )
    .max(MAX_HISTORY_MESSAGES)
    .optional()
    .default([]),
  context: z.string().max(MAX_CONTEXT_CHARS).optional().default(""),
});

export type CoachRequest = z.infer<typeof coachRequestSchema>;

export type FallbackReason = BudgetDenyReason | "burst" | "no_consent" | "provider_error" | "unavailable";

export interface UsageSummary {
  requestsToday: number;
  dailyLimit: number;
  warn: boolean;
}

export type CoachResponseBody =
  | { reply: string; origin: "ai" | "cache"; usage: UsageSummary; citations: Citation[] }
  | { reply: string; origin: "rules"; safety: SafetyCategory }
  | { fallback: true; reason: FallbackReason; usage?: UsageSummary }
  | { error: "unauthorized" | "invalid_request" };

export interface StatusResponseBody {
  configured: boolean;
  consent: boolean;
  requestsToday: number;
  dailyLimit: number;
  warn: boolean;
}

export interface HandlerResult<T> {
  status: number;
  body: T;
}

export interface CoachDeps {
  /** False when the server cannot verify tokens (no Supabase service role). */
  authConfigured: boolean;
  /** Returns the user id for a valid Supabase access token, else null. */
  verifyToken(token: string): Promise<string | null>;
  /** The user's profile.aiConsent (false when there is no profile). Throws if unreadable. */
  getConsent(userId: string): Promise<boolean>;
  provider: AiProvider | null;
  ledger: UsageLedger | null;
  config: BudgetConfig;
  burst: BurstLimiter;
  now?: () => Date;
  /** Diagnostics; receives only event names and non-sensitive fields. */
  log?: (event: string, detail?: Record<string, string | number | boolean | null>) => void;
}

function usageFrom(s: { requestsToday: number; dailyLimit: number; warn: boolean }): UsageSummary {
  return { requestsToday: s.requestsToday, dailyLimit: s.dailyLimit, warn: s.warn };
}

async function authenticate(
  deps: CoachDeps,
  authorization: string | null,
): Promise<{ userId: string } | HandlerResult<CoachResponseBody>> {
  const token = bearerToken(authorization);
  if (!token) return { status: 401, body: { error: "unauthorized" } };
  if (!deps.authConfigured) return { status: 503, body: { fallback: true, reason: "not_configured" } };
  let userId: string | null = null;
  try {
    userId = await deps.verifyToken(token);
  } catch {
    userId = null;
  }
  if (!userId) return { status: 401, body: { error: "unauthorized" } };
  return { userId };
}

export async function handleCoachRequest(
  deps: CoachDeps,
  input: { authorization: string | null; body: unknown },
): Promise<HandlerResult<CoachResponseBody>> {
  const now = deps.now?.() ?? new Date();
  const log = deps.log ?? (() => {});

  const auth = await authenticate(deps, input.authorization);
  if (!("userId" in auth)) return auth;
  const { userId } = auth;

  const parsed = coachRequestSchema.safeParse(input.body);
  if (!parsed.success) return { status: 400, body: { error: "invalid_request" } };
  const { question, history, context } = parsed.data;

  let consent: boolean;
  try {
    consent = await deps.getConsent(userId);
  } catch {
    log("coach.consent_unreadable");
    return { status: 503, body: { fallback: true, reason: "unavailable" } };
  }
  if (!consent) return { status: 403, body: { fallback: true, reason: "no_consent" } };

  const screen = screenInput(question);
  if (screen.flagged) {
    log("coach.safety_screen", { category: screen.category });
    return { status: 200, body: { reply: screen.reply, origin: "rules", safety: screen.category } };
  }

  const { provider, ledger, config } = deps;
  if (!provider || !ledger) return { status: 503, body: { fallback: true, reason: "not_configured" } };

  if (!deps.burst.take(userId, now.getTime())) {
    return { status: 429, body: { fallback: true, reason: "burst" } };
  }

  const evidence = buildEvidenceContext(retrieveEvidence(question));
  const messages: AiChatMessage[] = [
    ...history,
    { role: "user", content: buildUserPrompt(context, question, evidence.text) },
  ];
  const key = coachCacheKey({
    userId,
    model: provider.model,
    question,
    summary: context,
    history,
    sourceIds: evidence.sourceIds,
  });
  const finish = (raw: string) => {
    const checked = validateCitations(raw, evidence.sourceIds);
    if (checked.removedCitations || checked.removedLinks) {
      log("coach.citations_removed", { citations: checked.removedCitations, links: checked.removedLinks });
    }
    return checked;
  };

  try {
    const cached = await ledger.getCache(key, userId, now);
    if (cached) {
      await ledger.recordUsage({
        userId,
        provider: provider.name,
        model: provider.model,
        inputTokens: 0,
        outputTokens: 0,
        estCostUsd: 0,
        cached: true,
        createdAt: now,
      });
      const status = await checkBudget(ledger, userId, config, now);
      const checked = finish(cached);
      return {
        status: 200,
        body: {
          reply: checked.text,
          origin: "cache",
          usage: usageFrom(status),
          citations: checked.citations,
        },
      };
    }

    const promptChars = COACH_SYSTEM_PROMPT.length + messages.reduce((n, m) => n + m.content.length, 0);
    const worstCase = maxRequestCostUsd(promptChars, COACH_MAX_OUTPUT_TOKENS, config);
    const budget = await checkBudget(ledger, userId, config, now, worstCase);
    if (!budget.allowed) {
      log("coach.capped", { reason: budget.reason ?? null });
      return {
        status: 429,
        body: { fallback: true, reason: budget.reason ?? "global_budget", usage: usageFrom(budget) },
      };
    }

    let completion;
    try {
      completion = await provider.complete({
        system: COACH_SYSTEM_PROMPT,
        messages,
        maxTokens: COACH_MAX_OUTPUT_TOKENS,
      });
    } catch (err) {
      const code = err instanceof AiProviderError ? err.code : "unknown";
      const httpStatus = err instanceof AiProviderError ? err.status : null;
      log("coach.provider_error", { provider: provider.name, code, status: httpStatus });
      return { status: 502, body: { fallback: true, reason: "provider_error", usage: usageFrom(budget) } };
    }

    const cost = estimateCostUsd(completion.inputTokens, completion.outputTokens, config);
    try {
      await ledger.recordUsage({
        userId,
        provider: provider.name,
        model: provider.model,
        inputTokens: completion.inputTokens,
        outputTokens: completion.outputTokens,
        estCostUsd: cost,
        cached: false,
        createdAt: now,
      });
    } catch {
      // The answer was already paid for; return it, but make the gap visible.
      log("coach.usage_record_failed");
    }
    try {
      await ledger.putCache({
        key,
        userId,
        response: completion.text,
        model: provider.model,
        createdAt: now,
        expiresAt: new Date(now.getTime() + CACHE_TTL_MS),
      });
    } catch {
      log("coach.cache_write_failed");
    }
    // Expired answers are never served; clear this user's so the table stays small.
    try {
      await ledger.pruneCache(userId, now);
    } catch {
      log("coach.cache_prune_failed");
    }

    const spentAfter = budget.spentThisMonthUsd + cost;
    const checked = finish(completion.text);
    return {
      status: 200,
      body: {
        reply: checked.text,
        origin: "ai",
        citations: checked.citations,
        usage: {
          requestsToday: budget.requestsToday + 1,
          dailyLimit: budget.dailyLimit,
          warn: budget.warn || spentAfter >= config.monthlyBudgetUsd * config.warnAtFraction,
        },
      },
    };
  } catch {
    // Ledger failures fail closed: no provider call without accounting.
    log("coach.ledger_unavailable");
    return { status: 503, body: { fallback: true, reason: "unavailable" } };
  }
}

export async function handleStatusRequest(
  deps: CoachDeps,
  input: { authorization: string | null },
): Promise<HandlerResult<StatusResponseBody | CoachResponseBody>> {
  const now = deps.now?.() ?? new Date();
  const auth = await authenticate(deps, input.authorization);
  if (!("userId" in auth)) return auth;
  const { userId } = auth;

  let consent = false;
  try {
    consent = await deps.getConsent(userId);
  } catch {
    consent = false;
  }
  const configured = Boolean(deps.provider && deps.ledger);
  const base: StatusResponseBody = {
    configured,
    consent,
    requestsToday: 0,
    dailyLimit: deps.config.dailyRequestsPerUser,
    warn: false,
  };
  if (!configured || !deps.ledger) return { status: 200, body: base };
  try {
    const s = await checkBudget(deps.ledger, userId, deps.config, now);
    return { status: 200, body: { ...base, requestsToday: s.requestsToday, warn: s.warn } };
  } catch {
    deps.log?.("coach.ledger_unavailable");
    return { status: 200, body: { ...base, configured: false } };
  }
}
