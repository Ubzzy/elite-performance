import "server-only";
/**
 * AI provider abstraction for the coach.
 *
 * Two implementations, both plain `fetch` (no SDK dependency):
 *  - Anthropic Messages API (POST {base}/v1/messages)
 *  - Any OpenAI-compatible chat completions endpoint (POST {base}/chat/completions)
 *
 * Keys are read from server-side env only and are never logged or echoed.
 * Upstream error bodies are never surfaced: failures become an
 * AiProviderError with a small, fixed set of codes.
 */
import { modelFromEnv, providerNameFromEnv, type AiProviderName, type EnvLike } from "./config";

export interface AiChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AiCompletionRequest {
  system: string;
  messages: AiChatMessage[];
  maxTokens: number;
}

export interface AiCompletion {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export interface AiProvider {
  readonly name: AiProviderName;
  readonly model: string;
  complete(req: AiCompletionRequest): Promise<AiCompletion>;
}

export type AiProviderErrorCode =
  | "auth" // key rejected or not permitted
  | "rate_limited" // provider-side 429
  | "overloaded" // 529 / 503
  | "server" // other 5xx
  | "bad_request" // 400/404/413/422: our request or model id is wrong
  | "timeout"
  | "network"
  | "refused" // model declined (safety) or content filtered
  | "bad_response"; // unparseable or empty response

/** Error with a safe, fixed message. `status` is the upstream HTTP status, if any. */
export class AiProviderError extends Error {
  readonly code: AiProviderErrorCode;
  readonly status: number | null;
  constructor(code: AiProviderErrorCode, status: number | null = null) {
    super(`AI provider error: ${code}${status ? ` (HTTP ${status})` : ""}`);
    this.name = "AiProviderError";
    this.code = code;
    this.status = status;
  }
}

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export interface ProviderOptions {
  apiKey: string;
  model: string;
  baseUrl?: string;
  /** Milliseconds before the request is aborted (default 20 s). */
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}

export const DEFAULT_TIMEOUT_MS = 20_000;
export const ANTHROPIC_BASE_URL = "https://api.anthropic.com";
export const ANTHROPIC_VERSION = "2026-10-21";
export const OPENAI_BASE_URL = "https://api.openai.com/v1";

function statusToCode(status: number): AiProviderErrorCode {
  if (status === 401 || status === 403) return "auth";
  if (status === 429) return "rate_limited";
  if (status === 529 || status === 503) return "overloaded";
  if (status >= 500) return "server";
  return "bad_request";
}

async function postJson(
  fetchImpl: FetchLike,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs: number,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (err) {
    if (controller.signal.aborted || (err instanceof Error && err.name === "AbortError")) {
      throw new AiProviderError("timeout");
    }
    throw new AiProviderError("network");
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    // Drain without reading into anything we might return or log.
    try {
      await res.body?.cancel();
    } catch {
      /* ignore */
    }
    throw new AiProviderError(statusToCode(res.status), res.status);
  }
  try {
    return await res.json();
  } catch {
    throw new AiProviderError("bad_response", res.status);
  }
}

const toCount = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);

// ---------------------------------------------------------------------------
// Anthropic
// ---------------------------------------------------------------------------

/** Models that accept `output_config.effort` (thinking depth / token spend). */
const EFFORT_MODELS = /^claude-(opus-(4-[6-9]|5)|sonnet-(4-6|5)|haiku-5|fable-)/;
/** Models for which the server-side refusal fallback beta is enabled. */
const FALLBACK_MODELS = new Set([
  "claude-fable-5-2",
  "claude-fable-5-1",
  "claude-opus-5-6",
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-sonnet-5-6",
  "claude-sonnet-5-5",
]);
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

/** Builds the Messages API request body (exported for tests). */
export function anthropicRequestBody(model: string, req: AiCompletionRequest): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model,
    max_tokens: req.maxTokens,
    system: req.system,
    messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
  };
  // Short coaching answers do well at low effort, which also keeps thinking
  // tokens (billed as output) down.
  if (EFFORT_MODELS.test(model)) body.output_config = { effort: "low" };
  if (FALLBACK_MODELS.has(model)) body.fallbacks = "default";
  return body;
}

export function createAnthropicProvider(opts: ProviderOptions): AiProvider {
  const base = (opts.baseUrl || ANTHROPIC_BASE_URL).replace(/\/+$/, "");
  const fetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init));
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const model = opts.model;
  return {
    name: "anthropic",
    model,
    async complete(req) {
      const headers: Record<string, string> = {
        "x-api-key": opts.apiKey,
        "anthropic-version": ANTHROPIC_VERSION,
      };
      if (FALLBACK_MODELS.has(model)) headers["anthropic-beta"] = FALLBACK_BETA;
      const json = (await postJson(
        fetchImpl,
        `${base}/v1/messages`,
        headers,
        anthropicRequestBody(model, req),
        timeoutMs,
      )) as {
        content?: { type?: string; text?: string }[];
        stop_reason?: string;
        usage?: { input_tokens?: number; output_tokens?: number };
      } | null;
      if (!json || typeof json !== "object") throw new AiProviderError("bad_response");
      if (json.stop_reason === "refusal") throw new AiProviderError("refused");
      const text = (Array.isArray(json.content) ? json.content : [])
        .filter((b) => b && b.type === "text" && typeof b.text === "string")
        .map((b) => b.text as string)
        .join("")
        .trim();
      if (!text) throw new AiProviderError("bad_response");
      return {
        text,
        inputTokens: toCount(json.usage?.input_tokens),
        outputTokens: toCount(json.usage?.output_tokens),
      };
    },
  };
}

// ---------------------------------------------------------------------------
// OpenAI-compatible chat completions
// ---------------------------------------------------------------------------

export function openAiRequestBody(model: string, req: AiCompletionRequest): Record<string, unknown> {
  return {
    model,
    max_tokens: req.maxTokens,
    messages: [
      { role: "system", content: req.system },
      ...req.messages.map((m) => ({ role: m.role, content: m.content })),
    ],
  };
}

export function createOpenAiCompatibleProvider(opts: ProviderOptions): AiProvider {
  const base = (opts.baseUrl || OPENAI_BASE_URL).replace(/\/+$/, "");
  const fetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init));
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const model = opts.model;
  return {
    name: "openai",
    model,
    async complete(req) {
      const json = (await postJson(
        fetchImpl,
        `${base}/chat/completions`,
        { authorization: `Bearer ${opts.apiKey}` },
        openAiRequestBody(model, req),
        timeoutMs,
      )) as {
        choices?: { message?: { content?: unknown }; finish_reason?: string }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      } | null;
      if (!json || typeof json !== "object") throw new AiProviderError("bad_response");
      const choice = Array.isArray(json.choices) ? json.choices[0] : undefined;
      if (choice?.finish_reason === "content_filter") throw new AiProviderError("refused");
      const content = choice?.message?.content;
      const text = typeof content === "string" ? content.trim() : "";
      if (!text) throw new AiProviderError("bad_response");
      return {
        text,
        inputTokens: toCount(json.usage?.prompt_tokens),
        outputTokens: toCount(json.usage?.completion_tokens),
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

/**
 * Accepts https URLs, plus plain http for localhost (a local OpenAI-compatible
 * server). Anything else is rejected so a typo can't send the key in clear text.
 */
export function isAllowedBaseUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.username || url.password) return false;
    if (url.protocol === "https:") return true;
    return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch {
    return false;
  }
}

/**
 * Provider from env, or null when AI is off: AI_PROVIDER is none/missing/unknown,
 * AI_API_KEY is empty, no model can be determined (OpenAI-compatible needs
 * AI_MODEL), or AI_BASE_URL is not an allowed URL.
 */
export function createProviderFromEnv(
  env: EnvLike,
  extra: { fetchImpl?: FetchLike; timeoutMs?: number } = {},
): AiProvider | null {
  const name = providerNameFromEnv(env);
  if (!name) return null;
  const apiKey = (env.AI_API_KEY ?? "").trim();
  if (!apiKey) return null;
  const model = modelFromEnv(env, name);
  if (!model) return null;
  if (name === "anthropic") {
    // AI_BASE_URL is documented for OpenAI-compatible providers only.
    return createAnthropicProvider({ apiKey, model, ...extra });
  }
  const baseUrl = (env.AI_BASE_URL ?? "").trim() || undefined;
  if (baseUrl && !isAllowedBaseUrl(baseUrl)) return null;
  return createOpenAiCompatibleProvider({ apiKey, model, baseUrl, ...extra });
}
