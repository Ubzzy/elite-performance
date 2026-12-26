import { describe, expect, it } from "vitest";

import { niceScale, tickText } from "./scale";

const labels = (values: number[], zero = false) => {
  const s = niceScale(values, { zero });
  return s.ticks.map((t) => tickText(t, s.decimals));
};

describe("niceScale", () => {
  it("never repeats a tick label for a flat series", () => {
    const l = labels([114, 114, 114]);
    expect(new Set(l).size).toBe(l.length);
    expect(l.length).toBeGreaterThanOrEqual(3);
  });

  it("uses decimals when values are close together", () => {
    const s = niceScale([81.2, 81.8, 82.1]);
    expect(s.decimals).toBeGreaterThan(0);
    const l = s.ticks.map((t) => tickText(t, s.decimals));
    expect(new Set(l).size).toBe(l.length);
    expect(s.domain[0]).toBeLessThanOrEqual(81.2);
    expect(s.domain[1]).toBeGreaterThanOrEqual(82.1);
  });

  it("anchors bars at zero and covers the max", () => {
    const s = niceScale([12_500, 30_100, 8_000], { zero: true });
    expect(s.domain[0]).toBe(0);
    expect(s.domain[1]).toBeGreaterThanOrEqual(30_100);
    expect(labels([12_500, 30_100], true)).toContain("0");
  });

  it("handles empty input", () => {
    const s = niceScale([], { zero: true });
    expect(s.domain[0]).toBe(0);
    expect(s.ticks.length).toBeGreaterThan(1);
  });
});
