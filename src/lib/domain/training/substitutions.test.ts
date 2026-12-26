import { describe, expect, it } from "vitest";
import type { Equipment } from "@/lib/types";
import { getExercise } from "./exercises";
import { isExerciseAllowed, substitutesFor } from "./substitutions";

const FULL: Equipment[] = [
  "barbell",
  "dumbbell",
  "cable",
  "machine",
  "bench",
  "pullup_bar",
  "kettlebell",
  "bands",
];

describe("isExerciseAllowed", () => {
  it("requires every equipment item", () => {
    const bench = getExercise("barbell-bench-press")!;
    expect(isExerciseAllowed(bench, { equipment: ["barbell"], limitations: [] })).toBe(false);
    expect(isExerciseAllowed(bench, { equipment: ["barbell", "bench"], limitations: [] })).toBe(true);
  });
  it("always allows no-equipment exercises", () => {
    expect(isExerciseAllowed(getExercise("glute-bridge")!, { equipment: [], limitations: [] })).toBe(true);
  });
  it("excludes exercises tagged with a user limitation", () => {
    const ohp = getExercise("barbell-overhead-press")!;
    expect(isExerciseAllowed(ohp, { equipment: FULL, limitations: ["avoid_overhead_pressing"] })).toBe(false);
  });
});

describe("substitutesFor", () => {
  it("lists curated substitutes first and never the exercise itself", () => {
    const subs = substitutesFor("barbell-bench-press", { equipment: FULL, limitations: [] });
    expect(subs.map((e) => e.id).slice(0, 3)).toEqual([
      "dumbbell-bench-press",
      "machine-chest-press",
      "push-up",
    ]);
    expect(subs.map((e) => e.id)).not.toContain("barbell-bench-press");
  });

  it("filters by equipment and limitations", () => {
    const subs = substitutesFor("barbell-overhead-press", {
      equipment: ["dumbbell", "bench"],
      limitations: ["avoid_overhead_pressing"],
    });
    for (const e of subs) {
      expect(e.avoidWith).not.toContain("avoid_overhead_pressing");
      expect(e.equipment.every((i) => ["dumbbell", "bench"].includes(i))).toBe(true);
    }
    expect(subs.map((e) => e.id)).toContain("incline-dumbbell-press");
  });

  it("falls back to same primary muscle and pattern", () => {
    // Every curated barbell-row substitute needs equipment; with none available the
    // same-muscle, same-pattern fallback still finds a bodyweight horizontal pull.
    const subs = substitutesFor("barbell-row", { equipment: [], limitations: [] });
    expect(subs.map((e) => e.id)).toContain("doorframe-row");
    for (const e of subs) expect(e.pattern).toBe("horizontal_pull");
  });

  it("respects the limit and handles unknown ids", () => {
    expect(substitutesFor("barbell-back-squat", { equipment: FULL, limitations: [], limit: 2 })).toHaveLength(
      2,
    );
    expect(substitutesFor("barbell-back-squat", { equipment: FULL, limitations: [], limit: 0 })).toEqual([]);
    expect(substitutesFor("does-not-exist", { equipment: FULL, limitations: [] })).toEqual([]);
  });

  it("returns no duplicates", () => {
    const ids = substitutesFor("lat-pulldown", { equipment: FULL, limitations: [], limit: 20 }).map(
      (e) => e.id,
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
});
