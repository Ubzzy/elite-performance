import { describe, expect, it } from "vitest";

import { seedDemoIfEmpty } from "@/lib/data/demo-seed";
import { LocalDataStore, MemoryStorage } from "@/lib/data/local-store";
import { addDaysIso, loadCoachContext } from "@/lib/domain/coach/context";

import { compareWeeks, signed } from "./weekly-stats";

async function demoContext() {
  const store = new LocalDataStore(new MemoryStorage());
  await seedDemoIfEmpty(store);
  const profile = (await store.getProfile())!;
  return loadCoachContext(store, profile, new Date());
}

describe("compareWeeks", () => {
  it("builds 7 consecutive days ending today that agree with the summary", async () => {
    const ctx = await demoContext();
    const week = compareWeeks(ctx);
    expect(week.days).toHaveLength(7);
    expect(week.days[0].date).toBe(addDaysIso(ctx.today, -6));
    expect(week.days[6].date).toBe(ctx.today);
    expect(week.days[6].isToday).toBe(true);
    const sets = week.days.reduce((n, d) => n + d.sets, 0);
    expect(sets).toBe(week.current.totalSets);
    const sessions = week.days.reduce((n, d) => n + d.sessions.length, 0);
    expect(sessions).toBe(week.current.sessionsCompleted);
    expect(week.previous).not.toBeNull();
    for (const d of week.days) expect(Number.isFinite(d.volumeKg)).toBe(true);
  });

  it("has no previous week for a brand-new user", async () => {
    const ctx = await demoContext();
    const week = compareWeeks({ ...ctx, sessions: [], checkins: [] });
    expect(week.previous).toBeNull();
    expect(week.current.sessionsCompleted).toBe(0);
    expect(week.days.every((d) => d.sets === 0)).toBe(true);
  });
});

describe("signed", () => {
  it("formats differences with a sign", () => {
    expect(signed(12)).toBe("+12");
    expect(signed(-1500)).toBe("−1,500");
    expect(signed(0)).toBe("No change");
  });
});
