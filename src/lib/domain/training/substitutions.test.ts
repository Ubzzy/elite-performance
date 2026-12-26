import { describe, expect, it } from "vitest";
import type { Equipment, Exercise } from "@/lib/types";
import { EXERCISES, EXERCISE_MAP, getExercise } from "./exercises";
import { isExerciseAllowed, substitutesFor } from "./substitutions";
import { countsAsVolume } from "./volume";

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

/**
 * A substitute "does the same job" when it trains one of the original's
 * primary muscles as a primary mover (strength and core work), or is the same
 * kind of work (conditioning and mobility, where the point is the effort, not
 * one muscle).
 */
function doesSameJob(original: Exercise, sub: Exercise): boolean {
  if (!countsAsVolume(original)) return sub.kind === original.kind;
  return countsAsVolume(sub) && sub.primaryMuscles.some((m) => original.primaryMuscles.includes(m));
}

const needsGear = EXERCISES.filter((e) => e.equipment.some((item) => item !== "bodyweight"));

describe("substitutes for missing equipment", () => {
  it("covers every exercise that needs equipment", () => {
    expect(needsGear.length).toBeGreaterThan(40);
  });

  it("offers a curated substitute that needs different or less equipment", () => {
    for (const e of needsGear) {
      const lighter = e.substitutes
        .map((id) => EXERCISE_MAP[id])
        .filter((sub) => doesSameJob(e, sub) && e.equipment.some((item) => !sub.equipment.includes(item)));
      expect(lighter.length, e.id).toBeGreaterThan(0);
    }
  });

  it("still finds a substitute when any single item the exercise needs is missing", () => {
    for (const e of needsGear)
      for (const missing of e.equipment) {
        const subs = substitutesFor(e.id, {
          equipment: FULL.filter((item) => item !== missing),
          limitations: [],
        });
        const usable = subs.filter((sub) => doesSameJob(e, sub));
        expect(usable.length, `${e.id} without ${missing}`).toBeGreaterThan(0);
        for (const sub of usable) expect(sub.equipment, `${e.id} -> ${sub.id}`).not.toContain(missing);
      }
  });

  it("falls back to a bodyweight option whenever the library has one for the same lead muscle", () => {
    for (const e of needsGear) {
      const lead = e.primaryMuscles[0];
      const bodyweight = EXERCISES.filter(
        (sub) =>
          sub.id !== e.id &&
          sub.equipment.length === 0 &&
          doesSameJob(e, sub) &&
          sub.primaryMuscles.includes(lead),
      );
      if (bodyweight.length === 0) continue; // e.g. side delts and biceps have no no-equipment isolation
      const subs = substitutesFor(e.id, { equipment: [], limitations: [] }).filter((sub) =>
        doesSameJob(e, sub),
      );
      expect(subs.length, e.id).toBeGreaterThan(0);
    }
  });

  it("lets a user without a pull-up bar or cables swap pull-ups for a bodyweight row", () => {
    const subs = substitutesFor("pull-up", { equipment: [], limitations: [] }).map((e) => e.id);
    expect(subs).toContain("doorframe-row");
  });
});
