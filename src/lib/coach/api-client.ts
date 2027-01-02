/**
 * Browser client for /api/coach and /api/coach/status.
 *
 * Every failure becomes a typed fallback reason so the UI can answer with the
 * rule-based coach and say why; server error details are never shown.
 */
import { normalizeCitations, type Citation } from "@/lib/ai/citations";

export type CoachFallbackReason =
  | "user_daily"
  | "user_monthly"
  | "global_budget"
  | "burst"
  | "not_configured"
  | "no_consent"
  | "provider_error"
  | "unavailable"
  | "unauthorized"
  | "network";

export interface CoachUsage {
  requestsToday: number;
  dailyLimit: number;
  warn: boolean;
}

export type AskResult =
  | { kind: "ok"; reply: string; origin: "ai" | "cache" | "rules"; usage?: CoachUsage; citations: Citation[] }
  | { kind: "fallback"; reason: CoachFallbackReason; usage?: CoachUsage };

export interface CoachStatus {
  configured: boolean;
  consent: boolean;
  requestsToday: number;
  dailyLimit: number;
  warn: boolean;
}

export interface HistoryMessage {
  role: "user" | "assistant";
  content: string;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const KNOWN_REASONS = new Set<CoachFallbackReason>([
  "user_daily",
  "user_monthly",
  "global_budget",
  "burst",
  "not_configured",
  "no_consent",
  "provider_error",
  "unavailable",
]);

function isUsage(v: unknown): v is CoachUsage {
  const u = v as CoachUsage | null;
  return (
    !!u &&
    typeof u.requestsToday === "number" &&
    typeof u.dailyLimit === "number" &&
    typeof u.warn === "boolean"
  );
}

export async function askCoach(
  input: { question: string; history: HistoryMessage[]; context: string; accessToken: string },
  fetchImpl: FetchLike = (i, init) => fetch(i, init),
): Promise<AskResult> {
  let res: Response;
  try {
    res = await fetchImpl("/api/coach", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${input.accessToken}` },
      body: JSON.stringify({ question: input.question, history: input.history, context: input.context }),
    });
  } catch {
    return { kind: "fallback", reason: "network" };
  }
  let body: Record<string, unknown> = {};
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  const usage = isUsage(body.usage) ? body.usage : undefined;
  if (res.ok && typeof body.reply === "string") {
    const origin = body.origin === "cache" || body.origin === "rules" ? body.origin : "ai";
    // Citations are re-checked against the registry; title and URL come from the registry, not the response.
    return { kind: "ok", reply: body.reply, origin, usage, citations: normalizeCitations(body.citations) };
  }
  if (res.status === 401) return { kind: "fallback", reason: "unauthorized" };
  const reason =
    typeof body.reason === "string" && KNOWN_REASONS.has(body.reason as CoachFallbackReason)
      ? (body.reason as CoachFallbackReason)
      : res.status === 403
        ? "no_consent"
        : res.status === 429
          ? "burst"
          : res.status === 503
            ? "not_configured"
            : "provider_error";
  return { kind: "fallback", reason, usage };
}

export async function fetchCoachStatus(
  accessToken: string,
  fetchImpl: FetchLike = (i, init) => fetch(i, init),
): Promise<CoachStatus | null> {
  try {
    const res = await fetchImpl("/api/coach/status", { headers: { authorization: `Bearer ${accessToken}` } });
    if (!res.ok) return null;
    const b = (await res.json()) as Partial<CoachStatus>;
    if (typeof b.configured !== "boolean" || typeof b.consent !== "boolean") return null;
    return {
      configured: b.configured,
      consent: b.consent,
      requestsToday: typeof b.requestsToday === "number" ? b.requestsToday : 0,
      dailyLimit: typeof b.dailyLimit === "number" ? b.dailyLimit : 0,
      warn: b.warn === true,
    };
  } catch {
    return null;
  }
}

/** Short, user-facing explanation shown above a built-in answer. */
export function fallbackReasonMessage(reason: CoachFallbackReason): string {
  switch (reason) {
    case "user_daily":
      return "Daily AI limit reached — showing built-in guidance.";
    case "user_monthly":
      return "Monthly AI limit reached — showing built-in guidance.";
    case "global_budget":
      return "This month's AI budget is used up — showing built-in guidance.";
    case "burst":
      return "Lots of questions in a short time — showing built-in guidance. Try AI again in a minute.";
    case "not_configured":
      return "AI isn't set up on this server — showing built-in guidance.";
    case "no_consent":
      return "AI answers are off for your account — showing built-in guidance.";
    case "unauthorized":
      return "Your session needs a refresh for AI answers — showing built-in guidance.";
    case "network":
      return "Couldn't reach the server — showing built-in guidance.";
    case "unavailable":
    case "provider_error":
    default:
      return "The AI coach is unavailable right now — showing built-in guidance.";
  }
}

/**
 * Recent exchanges to send as history: only complete user → AI pairs, so
 * roles alternate and built-in answers (which the model didn't write) are
 * left out. At most `maxMessages` messages, each trimmed to `maxChars`.
 */
export function buildHistory(
  messages: { role: "user" | "assistant"; content: string; origin?: string }[],
  maxMessages = 6,
  maxChars = 2000,
): HistoryMessage[] {
  const pairs: HistoryMessage[][] = [];
  for (let i = 0; i < messages.length - 1; i++) {
    const a = messages[i];
    const b = messages[i + 1];
    if (a.role === "user" && b.role === "assistant" && (b.origin === "ai" || b.origin === "cache")) {
      pairs.push([
        { role: "user", content: a.content.slice(0, maxChars) },
        { role: "assistant", content: b.content.slice(0, maxChars) },
      ]);
      i++;
    }
  }
  return pairs.slice(-Math.floor(maxMessages / 2)).flat();
}
