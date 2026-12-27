import { describe, expect, it } from "vitest";

import {
  checkBudget,
  estimateCostUsd,
  estimateTokens,
  maxRequestCostUsd,
  MemoryUsageLedger,
  startOfUtcDay,
  startOfUtcMonth,
  type UsageRecord,
} from "./budget";
import { budgetConfigFromEnv, type BudgetConfig } from "./config";

const NOW = new Date("2026-12-26T15:00:00Z");
const CONFIG: BudgetConfig = {
  monthlyBudgetUsd: 5,
  dailyRequestsPerUser: 3,
  monthlyRequestsPerUser: 5,
  warnAtFraction: 0.8,
  inputCostPerMTok: 3,
  outputCostPerMTok: 15,
};

function rec(over: Partial<UsageRecord> = {}): UsageRecord {
  return {
    userId: "u1",
    provider: "anthropic",
    model: "m",
    inputTokens: 1000,
    outputTokens: 200,
    estCostUsd: 0.006,
    cached: false,
    createdAt: NOW,
    ...over,
  };
}

describe("cost estimates", () => {
  it("prices tokens per million", () => {
    expect(estimateCostUsd(1_000_000, 0, CONFIG)).toBe(3);
    expect(estimateCostUsd(1000, 200, CONFIG)).toBeCloseTo(0.006, 6);
    expect(estimateCostUsd(0, 0, CONFIG)).toBe(0);
  });

  it("estimates tokens pessimistically and prices the worst case", () => {
    expect(estimateTokens("a".repeat(300))).toBe(100);
    // 3000 chars ≈ 1000 input tokens + 2048 output tokens
    expect(maxRequestCostUsd(3000, 2048, CONFIG)).toBeCloseTo((1000 * 3 + 2048 * 15) / 1e6, 6);
  });

  it("uses UTC day and month boundaries", () => {
    expect(startOfUtcDay(NOW).toISOString()).toBe("2026-12-26T00:00:00.000Z");
    expect(startOfUtcMonth(NOW).toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });
});

describe("checkBudget", () => {
  it("allows a fresh user and reports remaining usage", async () => {
    const s = await checkBudget(new MemoryUsageLedger(), "u1", CONFIG, NOW);
    expect(s).toMatchObject({
      allowed: true,
      warn: false,
      requestsToday: 0,
      dailyLimit: 3,
      remainingToday: 3,
    });
    expect(s.reason).toBeUndefined();
  });

  it("refuses at the per-user daily cap, and resets the next UTC day", async () => {
    const ledger = new MemoryUsageLedger();
    for (let i = 0; i < 3; i++) await ledger.recordUsage(rec());
    const s = await checkBudget(ledger, "u1", CONFIG, NOW);
    expect(s).toMatchObject({ allowed: false, reason: "user_daily", requestsToday: 3, remainingToday: 0 });
    // Other users are unaffected.
    expect((await checkBudget(ledger, "u2", CONFIG, NOW)).allowed).toBe(true);
    // Next day: daily resets but the 3 still count toward the month.
    const tomorrow = new Date("2026-12-27T01:00:00Z");
    expect(await checkBudget(ledger, "u1", CONFIG, tomorrow)).toMatchObject({
      allowed: true,
      requestsThisMonth: 3,
    });
  });

  it("refuses at the per-user monthly cap", async () => {
    const ledger = new MemoryUsageLedger();
    for (let i = 0; i < 5; i++)
      await ledger.recordUsage(rec({ createdAt: new Date(`2026-12-0${i + 1}T10:00:00Z`) }));
    const s = await checkBudget(ledger, "u1", CONFIG, NOW);
    expect(s).toMatchObject({
      allowed: false,
      reason: "user_monthly",
      requestsToday: 0,
      requestsThisMonth: 5,
    });
    // Last month's usage doesn't count.
    expect((await checkBudget(ledger, "u1", CONFIG, new Date("2027-01-02T00:00:00Z"))).allowed).toBe(true);
  });

  it("refuses for everyone once the global budget is spent", async () => {
    const ledger = new MemoryUsageLedger();
    await ledger.recordUsage(rec({ userId: "big-spender", estCostUsd: 5 }));
    const s = await checkBudget(ledger, "u1", CONFIG, NOW);
    expect(s).toMatchObject({ allowed: false, reason: "global_budget", warn: true, remainingBudgetUsd: 0 });
  });

  it("warns at the configured fraction of the budget", async () => {
    const ledger = new MemoryUsageLedger();
    await ledger.recordUsage(rec({ userId: "x", estCostUsd: 3.99 }));
    expect((await checkBudget(ledger, "u1", CONFIG, NOW)).warn).toBe(false);
    await ledger.recordUsage(rec({ userId: "x", estCostUsd: 0.01 }));
    const s = await checkBudget(ledger, "u1", CONFIG, NOW);
    expect(s).toMatchObject({ allowed: true, warn: true, spentThisMonthUsd: 4 });
  });

  it("refuses pre-flight when the worst-case cost would exceed the remaining budget", async () => {
    const ledger = new MemoryUsageLedger();
    await ledger.recordUsage(rec({ userId: "x", estCostUsd: 4.97 }));
    expect((await checkBudget(ledger, "u1", CONFIG, NOW, 0.02)).allowed).toBe(true);
    const s = await checkBudget(ledger, "u1", CONFIG, NOW, 0.05);
    expect(s).toMatchObject({ allowed: false, reason: "global_budget" });
  });

  it("does not count cached replies toward request caps or spend", async () => {
    const ledger = new MemoryUsageLedger();
    for (let i = 0; i < 10; i++) await ledger.recordUsage(rec({ cached: true, estCostUsd: 0 }));
    const s = await checkBudget(ledger, "u1", CONFIG, NOW);
    expect(s).toMatchObject({ allowed: true, requestsToday: 0, spentThisMonthUsd: 0 });
  });

  it("refuses with not_configured when there is no ledger, and treats a zero budget as off", async () => {
    expect(await checkBudget(null, "u1", CONFIG, NOW)).toMatchObject({
      allowed: false,
      reason: "not_configured",
    });
    const zero = await checkBudget(new MemoryUsageLedger(), "u1", { ...CONFIG, monthlyBudgetUsd: 0 }, NOW);
    expect(zero).toMatchObject({ allowed: false, reason: "global_budget" });
  });
});

describe("budgetConfigFromEnv", () => {
  it("uses safe defaults for missing or invalid values", () => {
    expect(budgetConfigFromEnv({})).toEqual({
      monthlyBudgetUsd: 5,
      dailyRequestsPerUser: 20,
      monthlyRequestsPerUser: 200,
      warnAtFraction: 0.8,
      inputCostPerMTok: 4,
      outputCostPerMTok: 20,
    });
    const c = budgetConfigFromEnv({
      AI_MONTHLY_BUDGET_USD: "-1",
      AI_DAILY_REQUESTS_PER_USER: "abc",
      AI_WARN_AT_FRACTION: "2",
      AI_MONTHLY_REQUESTS_PER_USER: "50.7",
    });
    expect(c).toMatchObject({
      monthlyBudgetUsd: 5,
      dailyRequestsPerUser: 20,
      warnAtFraction: 0.8,
      monthlyRequestsPerUser: 50,
    });
  });

  it("never prices a known model below its list price", () => {
    const c = budgetConfigFromEnv(
      { AI_INPUT_COST_PER_MTOK: "3", AI_OUTPUT_COST_PER_MTOK: "15" },
      "claude-opus-5-6",
    );
    expect(c.inputCostPerMTok).toBe(4);
    expect(c.outputCostPerMTok).toBe(20);
    const higher = budgetConfigFromEnv({ AI_INPUT_COST_PER_MTOK: "9" }, "claude-opus-5-6");
    expect(higher.inputCostPerMTok).toBe(9);
  });
});

describe("expired cache rows", () => {
  it("prunes only this user's expired entries", async () => {
    const ledger = new MemoryUsageLedger();
    const now = new Date("2026-12-27T12:00:00Z");
    const at = (h: number) => new Date(now.getTime() + h * 3_600_000);
    const entry = (key: string, userId: string, expires: Date) => ({
      key,
      userId,
      response: "x",
      model: "m",
      createdAt: at(-48),
      expiresAt: expires,
    });
    await ledger.putCache(entry("old", "u1", at(-1)));
    await ledger.putCache(entry("fresh", "u1", at(1)));
    await ledger.putCache(entry("other", "u2", at(-1)));
    expect(await ledger.pruneCache("u1", now)).toBe(1);
    expect(await ledger.getCache("fresh", "u1", now)).toBe("x");
    expect(await ledger.pruneCache("u2", now)).toBe(1);
  });
});
