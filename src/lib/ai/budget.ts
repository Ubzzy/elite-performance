/**
 * Cost control for the AI coach: per-user request caps, a global monthly
 * spend cap, a warning threshold and a pre-flight worst-case cost check.
 *
 * Storage goes through the injectable `UsageLedger`:
 *  - SupabaseUsageLedger: service-role client against `ai_usage` / `ai_cache`
 *    (users can read their own usage rows but never write them, so caps can't
 *    be reset from the browser).
 *  - MemoryUsageLedger: in-process, for tests.
 *
 * Periods are UTC calendar days and months. Cached replies are recorded with
 * `cached = true` and zero cost and do not count against request caps.
 *
 * Known limitation: two requests that arrive at the same moment can both pass
 * the check before either is recorded. The per-user burst limit and the
 * pre-flight worst-case estimate keep that overshoot small.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { BudgetConfig } from "./config";

export interface UsageRecord {
  userId: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  estCostUsd: number;
  cached: boolean;
  kind?: string;
  createdAt: Date;
}

export interface CacheEntry {
  key: string;
  userId: string;
  response: string;
  model: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface UsageLedger {
  /** Non-cached requests by this user since the start of `now`'s UTC day. */
  userRequestsToday(userId: string, now: Date): Promise<number>;
  /** Non-cached requests by this user since the start of `now`'s UTC month. */
  userRequestsThisMonth(userId: string, now: Date): Promise<number>;
  /** Estimated spend (USD) across all users since the start of `now`'s UTC month. */
  globalSpendThisMonth(now: Date): Promise<number>;
  recordUsage(rec: UsageRecord): Promise<void>;
  /** Cached response for this user and key, if it has not expired. */
  getCache(key: string, userId: string, now: Date): Promise<string | null>;
  putCache(entry: CacheEntry): Promise<void>;
  /** Deletes this user's expired cache rows; returns how many went. */
  pruneCache(userId: string, now: Date): Promise<number>;
}

// ---------------------------------------------------------------------------
// Periods, token and cost estimates
// ---------------------------------------------------------------------------

export function startOfUtcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function startOfUtcMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/**
 * Deliberately pessimistic token estimate (~3 characters per token; typical
 * English is closer to 4) so the pre-flight check errs on the side of refusing.
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3);
}

export function estimateCostUsd(
  inputTokens: number,
  outputTokens: number,
  config: Pick<BudgetConfig, "inputCostPerMTok" | "outputCostPerMTok">,
): number {
  const cost = (inputTokens * config.inputCostPerMTok + outputTokens * config.outputCostPerMTok) / 1_000_000;
  return Math.round(cost * 1e6) / 1e6;
}

/** Worst-case cost of one request: estimated input plus the full output allowance. */
export function maxRequestCostUsd(
  promptChars: number,
  maxOutputTokens: number,
  config: Pick<BudgetConfig, "inputCostPerMTok" | "outputCostPerMTok">,
): number {
  return estimateCostUsd(Math.ceil(promptChars / 3), maxOutputTokens, config);
}

// ---------------------------------------------------------------------------
// Budget check
// ---------------------------------------------------------------------------

export type BudgetDenyReason = "user_daily" | "user_monthly" | "global_budget" | "not_configured";

export interface BudgetStatus {
  allowed: boolean;
  reason?: BudgetDenyReason;
  /** True once global spend has reached the warn fraction of the monthly budget. */
  warn: boolean;
  requestsToday: number;
  dailyLimit: number;
  requestsThisMonth: number;
  monthlyLimit: number;
  remainingToday: number;
  remainingThisMonth: number;
  spentThisMonthUsd: number;
  remainingBudgetUsd: number;
}

/**
 * Whether one more provider call is allowed for this user.
 * `estimatedMaxCostUsd` is the worst-case cost of the call about to be made;
 * the call is refused if it could push spend past the monthly budget.
 * Pass `ledger = null` when usage storage isn't configured (always refused).
 */
export async function checkBudget(
  ledger: UsageLedger | null,
  userId: string,
  config: BudgetConfig,
  now: Date,
  estimatedMaxCostUsd = 0,
): Promise<BudgetStatus> {
  if (!ledger) {
    return {
      allowed: false,
      reason: "not_configured",
      warn: false,
      requestsToday: 0,
      dailyLimit: config.dailyRequestsPerUser,
      requestsThisMonth: 0,
      monthlyLimit: config.monthlyRequestsPerUser,
      remainingToday: 0,
      remainingThisMonth: 0,
      spentThisMonthUsd: 0,
      remainingBudgetUsd: 0,
    };
  }
  const [requestsToday, requestsThisMonth, spent] = await Promise.all([
    ledger.userRequestsToday(userId, now),
    ledger.userRequestsThisMonth(userId, now),
    ledger.globalSpendThisMonth(now),
  ]);
  const budget = config.monthlyBudgetUsd;
  const remainingBudgetUsd = Math.max(0, Math.round((budget - spent) * 1e6) / 1e6);
  const warn = budget <= 0 || spent >= budget * config.warnAtFraction;
  const base = {
    warn,
    requestsToday,
    dailyLimit: config.dailyRequestsPerUser,
    requestsThisMonth,
    monthlyLimit: config.monthlyRequestsPerUser,
    remainingToday: Math.max(0, config.dailyRequestsPerUser - requestsToday),
    remainingThisMonth: Math.max(0, config.monthlyRequestsPerUser - requestsThisMonth),
    spentThisMonthUsd: Math.round(spent * 1e6) / 1e6,
    remainingBudgetUsd,
  };

  let reason: BudgetDenyReason | undefined;
  if (requestsToday >= config.dailyRequestsPerUser) reason = "user_daily";
  else if (requestsThisMonth >= config.monthlyRequestsPerUser) reason = "user_monthly";
  else if (budget <= 0 || spent >= budget || spent + Math.max(0, estimatedMaxCostUsd) > budget) {
    reason = "global_budget";
  }
  return reason ? { ...base, allowed: false, reason } : { ...base, allowed: true };
}

// ---------------------------------------------------------------------------
// In-memory ledger (tests)
// ---------------------------------------------------------------------------

export class MemoryUsageLedger implements UsageLedger {
  readonly records: UsageRecord[] = [];
  readonly cache = new Map<string, CacheEntry>();

  private count(userId: string, since: Date): number {
    return this.records.filter((r) => r.userId === userId && !r.cached && r.createdAt >= since).length;
  }

  async userRequestsToday(userId: string, now: Date) {
    return this.count(userId, startOfUtcDay(now));
  }

  async userRequestsThisMonth(userId: string, now: Date) {
    return this.count(userId, startOfUtcMonth(now));
  }

  async globalSpendThisMonth(now: Date) {
    const since = startOfUtcMonth(now);
    return this.records.filter((r) => r.createdAt >= since).reduce((s, r) => s + r.estCostUsd, 0);
  }

  async recordUsage(rec: UsageRecord) {
    this.records.push({ ...rec });
  }

  async getCache(key: string, userId: string, now: Date) {
    const hit = this.cache.get(key);
    if (!hit || hit.userId !== userId || hit.expiresAt <= now) return null;
    return hit.response;
  }

  async putCache(entry: CacheEntry) {
    this.cache.set(entry.key, { ...entry });
  }

  async pruneCache(userId: string, now: Date) {
    let n = 0;
    for (const [key, e] of this.cache) {
      if (e.userId === userId && e.expiresAt <= now) {
        this.cache.delete(key);
        n++;
      }
    }
    return n;
  }
}

// ---------------------------------------------------------------------------
// Supabase ledger (service role; server only)
// ---------------------------------------------------------------------------

/** Rows read per page when summing spend; spend reads stop (fail closed) beyond MAX_SPEND_PAGES. */
const SPEND_PAGE_SIZE = 1000;
const MAX_SPEND_PAGES = 50;

export class LedgerUnavailableError extends Error {
  constructor(what: string) {
    super(`Usage ledger unavailable: ${what}`);
    this.name = "LedgerUnavailableError";
  }
}

/**
 * Ledger backed by `ai_usage` and `ai_cache`. Must be given the service-role
 * client (see src/lib/supabase/admin.ts); `ai_cache` has no RLS policies and
 * `ai_usage` is read-only for authenticated users. Errors are thrown as
 * LedgerUnavailableError so callers fail closed (no provider call).
 */
export class SupabaseUsageLedger implements UsageLedger {
  constructor(private readonly db: SupabaseClient) {}

  private async countSince(userId: string, since: Date): Promise<number> {
    const { count, error } = await this.db
      .from("ai_usage")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("cached", false)
      .gte("created_at", since.toISOString());
    if (error || count === null) throw new LedgerUnavailableError("count");
    return count;
  }

  userRequestsToday(userId: string, now: Date) {
    return this.countSince(userId, startOfUtcDay(now));
  }

  userRequestsThisMonth(userId: string, now: Date) {
    return this.countSince(userId, startOfUtcMonth(now));
  }

  async globalSpendThisMonth(now: Date): Promise<number> {
    // PostgREST aggregates are off by default on Supabase, so sum client-side.
    // Monthly row counts are small because the budget caps usage.
    const since = startOfUtcMonth(now).toISOString();
    let total = 0;
    for (let page = 0; page < MAX_SPEND_PAGES; page++) {
      const from = page * SPEND_PAGE_SIZE;
      const { data, error } = await this.db
        .from("ai_usage")
        .select("est_cost_usd")
        .eq("cached", false)
        .gte("created_at", since)
        .order("created_at", { ascending: true })
        .range(from, from + SPEND_PAGE_SIZE - 1);
      if (error || !data) throw new LedgerUnavailableError("spend");
      for (const row of data as { est_cost_usd: number | string | null }[]) {
        const n = Number(row.est_cost_usd);
        if (Number.isFinite(n)) total += n;
      }
      if (data.length < SPEND_PAGE_SIZE) return total;
    }
    throw new LedgerUnavailableError("spend (too many rows)");
  }

  async recordUsage(rec: UsageRecord): Promise<void> {
    const { error } = await this.db.from("ai_usage").insert({
      user_id: rec.userId,
      provider: rec.provider.slice(0, 40),
      model: rec.model.slice(0, 100),
      input_tokens: Math.max(0, Math.round(rec.inputTokens)),
      output_tokens: Math.max(0, Math.round(rec.outputTokens)),
      est_cost_usd: Math.max(0, rec.estCostUsd),
      cached: rec.cached,
      kind: (rec.kind ?? "chat").slice(0, 40),
      created_at: rec.createdAt.toISOString(),
    });
    if (error) throw new LedgerUnavailableError("record");
  }

  async getCache(key: string, userId: string, now: Date): Promise<string | null> {
    const { data, error } = await this.db
      .from("ai_cache")
      .select("response")
      .eq("cache_key", key)
      .eq("user_id", userId)
      .gt("expires_at", now.toISOString())
      .maybeSingle();
    if (error) throw new LedgerUnavailableError("cache read");
    const row = data as { response?: unknown } | null;
    return row && typeof row.response === "string" ? row.response : null;
  }

  async putCache(entry: CacheEntry): Promise<void> {
    const { error } = await this.db.from("ai_cache").upsert(
      {
        cache_key: entry.key,
        user_id: entry.userId,
        response: entry.response,
        model: entry.model,
        created_at: entry.createdAt.toISOString(),
        expires_at: entry.expiresAt.toISOString(),
      },
      { onConflict: "cache_key" },
    );
    if (error) throw new LedgerUnavailableError("cache write");
  }

  async pruneCache(userId: string, now: Date): Promise<number> {
    const { data, error } = await this.db
      .from("ai_cache")
      .delete()
      .eq("user_id", userId)
      .lte("expires_at", now.toISOString())
      .select("cache_key");
    if (error) throw new LedgerUnavailableError("cache prune");
    return Array.isArray(data) ? data.length : 0;
  }
}
