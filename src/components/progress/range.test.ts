import { describe, expect, it } from "vitest";

import { previousCovered, resolveRange, rollingWeeks, shiftBucket, trackedSpan } from "./range";

describe("rollingWeeks", () => {
  it("splits an equal-length range into full weeks ending today", () => {
    const r = resolveRange("4w", "2026-12-26", null);
    const weeks = rollingWeeks(r.from, r.to);
    expect(weeks).toHaveLength(4);
    expect(weeks[0]).toEqual({ from: "2026-11-29", to: "2026-12-05", days: 7 });
    expect(weeks[3]).toEqual({ from: "2026-12-20", to: "2026-12-26", days: 7 });
    expect(weeks.every((w) => w.days === 7)).toBe(true);
  });

  it("makes only the first bucket short when the range isn't a whole number of weeks", () => {
    const weeks = rollingWeeks("2026-12-15", "2026-12-26"); // 12 days
    expect(weeks.map((w) => w.days)).toEqual([5, 7]);
    expect(weeks[0].from).toBe("2026-12-15");
  });

  it("lines previous-period buckets up by shifting the range length", () => {
    const r = resolveRange("12w", "2026-12-26", null);
    const weeks = rollingWeeks(r.from, r.to);
    expect(weeks).toHaveLength(12);
    const prev = weeks.map((w) => shiftBucket(w, r.days));
    expect(prev[0].from).toBe(r.previous?.from);
    expect(prev[11].to).toBe(r.previous?.to);
  });
});

describe("previousCovered", () => {
  const r = resolveRange("4w", "2026-12-26", null);
  it("needs history from the start of the previous period", () => {
    expect(previousCovered(r, null)).toBe(false);
    expect(previousCovered(r, r.previous!.from)).toBe(true);
    expect(previousCovered(r, "2026-11-20")).toBe(false);
    expect(previousCovered(resolveRange("all", "2026-12-26", "2026-01-01"), "2026-01-01")).toBe(false);
  });
});

describe("trackedSpan", () => {
  const r = resolveRange("12w", "2026-12-26", null);

  it("uses the whole range when tracking started before it", () => {
    expect(trackedSpan(r, "2026-01-01")).toEqual({ from: r.from, days: 84, weeks: 12, partial: false });
    expect(trackedSpan(r, null)).toEqual({ from: r.from, days: 84, weeks: 12, partial: false });
  });

  it("starts at the first session when that's inside the range", () => {
    // Six weeks of history in a 12-week view: averages cover six weeks, not twelve.
    const s = trackedSpan(r, "2026-11-15");
    expect(s).toEqual({ from: "2026-11-15", days: 42, weeks: 6, partial: true });
  });

  it("never divides by less than one week", () => {
    expect(trackedSpan(r, "2026-12-25").weeks).toBe(1);
  });
});
