import { describe, expect, it } from "vitest";
import type { RecoveryCheckin } from "@/lib/types";
import {
  assessReadiness,
  baseReadinessScore,
  levelForScore,
  readinessTrend,
  type CheckinInput,
} from "./readiness";

const ci = (
  sleepHours: number | null,
  sleepQuality: number,
  energy: number,
  soreness: number,
  stress: number,
  painFlag = false,
): CheckinInput => ({
  sleepHours,
  sleepQuality,
  energy,
  soreness,
  stress,
  painFlag,
});

let n = 0;
const rec = (date: string, c: CheckinInput): RecoveryCheckin => ({
  id: `c${n++}`,
  userId: "u1",
  checkinDate: date,
  note: null,
  ...c,
});

// Weights: hours 15, quality 20, energy 25, soreness 20 (inverted), stress 20 (inverted).
// hours value = (h − 4)/4 clamped; 1–5 value = (x − 1)/4.
const AT_70 = ci(6, 4, 3, 1, 2); // 15·0.5 + 20·0.75 + 25·0.5 + 20·1 + 20·0.75 = 7.5+15+12.5+20+15 = 70
const AT_69 = ci(5, 2, 5, 1, 2); // 3.75 + 5 + 25 + 20 + 15 = 68.75 → 69
const AT_45 = ci(5, 2, 2, 1, 3); // 3.75 + 5 + 6.25 + 20 + 10 = 45
const AT_44 = ci(5, 1, 1, 1, 1); // 3.75 + 0 + 0 + 20 + 20 = 43.75 → 44

describe("assessReadiness boundaries", () => {
  it("70 → train", () => {
    const r = assessReadiness(AT_70);
    expect(r).toMatchObject({ score: 70, level: "train" });
    expect(r.reasons).toEqual(["Little soreness", "Good sleep quality", "Low stress"]);
    expect(r.advice).toMatch(/Train as planned/);
  });
  it("69 → reduce", () => {
    expect(assessReadiness(AT_69)).toMatchObject({ score: 69, level: "reduce" });
  });
  it("45 → reduce", () => {
    const r = assessReadiness(AT_45);
    expect(r).toMatchObject({ score: 45, level: "reduce" });
    expect(r.advice).toMatch(/reducing intensity or volume/);
  });
  it("44 → recover, reasons are the biggest factors", () => {
    const r = assessReadiness(AT_44);
    expect(r).toMatchObject({ score: 44, level: "recover" });
    // costs: energy 25, quality 20, hours 15·0.75 = 11.25
    expect(r.reasons).toEqual(["Low energy", "Poor sleep quality", "Short sleep (5 h)"]);
    expect(r.advice).toMatch(/Prioritize recovery/);
  });
  it("extremes are 0 and 100", () => {
    expect(assessReadiness(ci(9, 5, 5, 1, 1)).score).toBe(100);
    expect(assessReadiness(ci(3, 1, 1, 5, 5)).score).toBe(0);
  });
  it("levelForScore thresholds", () => {
    expect([100, 70, 69, 45, 44, 0].map(levelForScore)).toEqual([
      "train",
      "train",
      "reduce",
      "reduce",
      "recover",
      "recover",
    ]);
  });
  it("advice always says it is an estimate, not a diagnosis", () => {
    for (const c of [AT_70, AT_45, AT_44, { ...AT_70, painFlag: true }]) {
      expect(assessReadiness(c).advice).toMatch(/estimate, not a diagnosis/);
    }
  });
  it("returns 1–3 reasons", () => {
    for (const c of [AT_70, AT_69, AT_45, AT_44, ci(7, 3, 3, 3, 3)]) {
      const r = assessReadiness(c).reasons;
      expect(r.length).toBeGreaterThanOrEqual(1);
      expect(r.length).toBeLessThanOrEqual(3);
    }
  });
});

describe("pain override", () => {
  it("forces recover and caps the score at 44 even when everything else is great", () => {
    const r = assessReadiness(ci(8, 5, 5, 1, 1, true));
    expect(r.level).toBe("recover");
    expect(r.score).toBe(44);
    expect(r.reasons[0]).toMatch(/pain/);
    expect(r.advice).toMatch(/Avoid training through pain/);
    expect(r.advice).toMatch(/qualified health professional/);
  });
  it("keeps a lower score as is", () => {
    expect(assessReadiness({ ...AT_44, sleepQuality: 1, energy: 1, painFlag: true }).score).toBe(44);
    expect(assessReadiness(ci(3, 1, 1, 5, 5, true)).score).toBe(0);
  });
});

describe("missing sleep hours", () => {
  it("lets sleep quality carry all 35 sleep points", () => {
    // 35·0.75 + 25·0.5 + 20·1 + 20·0.75 = 26.25 + 12.5 + 20 + 15 = 73.75 → 74
    const r = assessReadiness({ ...AT_70, sleepHours: null });
    expect(r.score).toBe(74);
    expect(r.reasons.some((x) => /h\)/.test(x))).toBe(false);
  });
  it("treats invalid 1–5 values as neutral", () => {
    expect(baseReadinessScore(ci(null, Number.NaN, 3, 3, 3))).toBe(50);
  });
});

describe("trend adjustment", () => {
  const low = [rec("2026-12-20", AT_44), rec("2026-12-21", AT_44), rec("2026-12-22", AT_44)];

  it("subtracts 5 when the last 3 check-ins average below 50", () => {
    const r = assessReadiness(AT_70, low);
    expect(r.score).toBe(65);
    expect(r.level).toBe("reduce");
    expect(r.reasons).toContain("Your last few check-ins have been low");
  });
  it("needs at least 3 earlier check-ins", () => {
    expect(assessReadiness(AT_70, low.slice(0, 2)).score).toBe(70);
  });
  it("uses only the 3 most recent by date, regardless of input order", () => {
    const good = [rec("2026-12-23", AT_70), rec("2026-12-24", AT_70), rec("2026-12-25", AT_70)];
    expect(assessReadiness(AT_70, [...good, low[0]].reverse()).score).toBe(70);
  });
});

describe("readinessTrend", () => {
  it("returns scores oldest first, each with its own trend context", () => {
    const list = [
      rec("2026-12-23", AT_70),
      rec("2026-12-21", AT_44),
      rec("2026-12-20", AT_44),
      rec("2026-12-22", AT_44),
    ];
    expect(readinessTrend(list)).toEqual([
      { date: "2026-12-20", score: 44 },
      { date: "2026-12-21", score: 44 },
      { date: "2026-12-22", score: 44 },
      { date: "2026-12-23", score: 65 },
    ]);
  });
  it("keeps the last check-in for a duplicated date and handles empty input", () => {
    expect(readinessTrend([rec("2026-12-20", AT_44), rec("2026-12-20", AT_70)])).toEqual([
      { date: "2026-12-20", score: 70 },
    ]);
    expect(readinessTrend([])).toEqual([]);
  });
});
