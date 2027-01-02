/**
 * AI coach configuration, read from environment variables on the server.
 *
 * Every value has a safe default so a missing or malformed variable never
 * crashes a request: it either falls back to a conservative number or leaves
 * the AI coach disabled (the rule-based coach keeps working either way).
 *
 * The env var names are fixed by .env.example:
 *   AI_PROVIDER, AI_API_KEY, AI_MODEL, AI_BASE_URL,
 *   AI_MONTHLY_BUDGET_USD, AI_DAILY_REQUESTS_PER_USER,
 *   AI_MONTHLY_REQUESTS_PER_USER, AI_WARN_AT_FRACTION,
 *   AI_INPUT_COST_PER_MTOK, AI_OUTPUT_COST_PER_MTOK
 *
 * This module only parses values; it never logs them.
 */

export type AiProviderName = "anthropic" | "openai";

/** A plain record of env values (process.env or a test fixture). */
export type EnvLike = Record<string, string | undefined>;

export interface BudgetConfig {
  /** Global estimated spend cap per calendar month (UTC), in USD. */
  monthlyBudgetUsd: number;
  dailyRequestsPerUser: number;
  monthlyRequestsPerUser: number;
  /** Warn once global spend reaches this fraction of the monthly budget (0–1). */
  warnAtFraction: number;
  /** Estimated USD per million input tokens. */
  inputCostPerMTok: number;
  /** Estimated USD per million output tokens. */
  outputCostPerMTok: number;
}

/** Default Anthropic model when AI_MODEL is empty. */
export const DEFAULT_ANTHROPIC_MODEL = "claude-opus-5-6";

/**
 * List prices (USD per million tokens) for models this project knows about.
 * Used so spend is never *under*-estimated: the effective price is the higher
 * of the configured env price and the known list price. Prices change; check
 * the provider's pricing page and keep AI_*_COST_PER_MTOK current.
 */
export const KNOWN_MODEL_PRICES: Record<string, { input: number; output: number }> = {
  "claude-opus-5-6": { input: 4, output: 20 },
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
};

const DEFAULTS = {
  monthlyBudgetUsd: 5,
  dailyRequestsPerUser: 20,
  monthlyRequestsPerUser: 200,
  warnAtFraction: 0.8,
  inputCostPerMTok: 4,
  outputCostPerMTok: 20,
} as const;

function num(
  value: string | undefined,
  fallback: number,
  opts: { min?: number; max?: number; int?: boolean } = {},
) {
  if (value === undefined || value.trim() === "") return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  if (opts.min !== undefined && n < opts.min) return fallback;
  if (opts.max !== undefined && n > opts.max) return fallback;
  return opts.int ? Math.floor(n) : n;
}

/** The provider named by AI_PROVIDER, or null for "none", empty or unknown values. */
export function providerNameFromEnv(env: EnvLike): AiProviderName | null {
  const raw = (env.AI_PROVIDER ?? "").trim().toLowerCase();
  if (raw === "anthropic" || raw === "openai") return raw;
  return null;
}

/** Model id: AI_MODEL, or the provider default (Anthropic only; OpenAI-compatible needs AI_MODEL). */
export function modelFromEnv(env: EnvLike, provider: AiProviderName | null): string | null {
  const configured = (env.AI_MODEL ?? "").trim();
  if (configured) return configured;
  return provider === "anthropic" ? DEFAULT_ANTHROPIC_MODEL : null;
}

/** Budget settings with defaults; prices are raised to known list prices for known models. */
export function budgetConfigFromEnv(env: EnvLike, model?: string | null): BudgetConfig {
  let inputCostPerMTok = num(env.AI_INPUT_COST_PER_MTOK, DEFAULTS.inputCostPerMTok, { min: 0 });
  let outputCostPerMTok = num(env.AI_OUTPUT_COST_PER_MTOK, DEFAULTS.outputCostPerMTok, { min: 0 });
  const known = model ? KNOWN_MODEL_PRICES[model] : undefined;
  if (known) {
    inputCostPerMTok = Math.max(inputCostPerMTok, known.input);
    outputCostPerMTok = Math.max(outputCostPerMTok, known.output);
  }
  return {
    monthlyBudgetUsd: num(env.AI_MONTHLY_BUDGET_USD, DEFAULTS.monthlyBudgetUsd, { min: 0 }),
    dailyRequestsPerUser: num(env.AI_DAILY_REQUESTS_PER_USER, DEFAULTS.dailyRequestsPerUser, {
      min: 0,
      int: true,
    }),
    monthlyRequestsPerUser: num(env.AI_MONTHLY_REQUESTS_PER_USER, DEFAULTS.monthlyRequestsPerUser, {
      min: 0,
      int: true,
    }),
    warnAtFraction: num(env.AI_WARN_AT_FRACTION, DEFAULTS.warnAtFraction, { min: 0, max: 1 }),
    inputCostPerMTok,
    outputCostPerMTok,
  };
}
