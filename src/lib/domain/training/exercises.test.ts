import { describe, expect, it } from "vitest";
import { EQUIPMENT, LIMITATIONS, MUSCLE_GROUPS } from "@/lib/types";
import { EXERCISES, EXERCISE_MAP, getExercise } from "./exercises";

describe("exercise library", () => {
  it("has a curated size", () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(60);
    expect(EXERCISES.length).toBeLessThanOrEqual(80);
  });

  it("says how many dumbbells or kettlebells every such lift's weight is for", () => {
    const loaded = EXERCISES.filter(
      (e) => e.equipment.includes("dumbbell") || e.equipment.includes("kettlebell"),
    );
    expect(loaded.length).toBeGreaterThan(0);
    for (const e of loaded) expect([1, 2], `${e.id} needs an explicit count`).toContain(e.loadCount);
    // Lifts without dumbbells or kettlebells never carry one.
    for (const e of EXERCISES.filter((x) => !loaded.includes(x))) expect(e.loadCount, e.id).toBeUndefined();
    const two = loaded.filter((e) => e.loadCount === 2).map((e) => e.id);
    expect(two).toEqual(
      expect.arrayContaining(["dumbbell-bench-press", "dumbbell-curl", "dumbbell-lateral-raise"]),
    );
    expect(two).not.toContain("goblet-squat");
    expect(two).not.toContain("single-arm-dumbbell-row");
    expect(two).not.toContain("dumbbell-overhead-triceps-extension");
  });

  it("offers seated and standing calf raises as swaps for each other", () => {
    const seated = EXERCISE_MAP["seated-calf-raise"];
    expect(seated.equipment).toEqual(["machine"]);
    expect(seated.substitutes).toContain("standing-calf-raise");
    expect(EXERCISE_MAP["standing-calf-raise"].substitutes).toContain("seated-calf-raise");
    // One loaded machine: the logged weight counts once, and it isn't a barbell, so no plate helper.
    expect(seated.loadCount).toBeUndefined();
    expect(seated.equipment).not.toContain("barbell");
    expect(seated.cues.join(" ")).toMatch(/plates you add/);
  });

  it("has unique kebab-case ids", () => {
    const ids = EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("resolves every substitute and never lists itself", () => {
    for (const e of EXERCISES) {
      expect(e.substitutes.length, e.id).toBeGreaterThan(0);
      expect(e.substitutes, e.id).not.toContain(e.id);
      for (const sub of e.substitutes) expect(EXERCISE_MAP[sub], `${e.id} -> ${sub}`).toBeDefined();
      expect(new Set(e.substitutes).size, e.id).toBe(e.substitutes.length);
    }
  });

  it("lists every muscle group as a primary muscle of at least 2 exercises", () => {
    for (const m of MUSCLE_GROUPS) {
      const count = EXERCISES.filter((e) => e.primaryMuscles.includes(m)).length;
      expect(count, m).toBeGreaterThanOrEqual(2);
    }
  });

  it("uses only valid enums and 2–4 cues", () => {
    for (const e of EXERCISES) {
      expect(e.cues.length, e.id).toBeGreaterThanOrEqual(2);
      expect(e.cues.length, e.id).toBeLessThanOrEqual(4);
      for (const item of e.equipment) expect(EQUIPMENT).toContain(item);
      for (const tag of e.avoidWith) expect(LIMITATIONS).toContain(tag);
      for (const m of [...e.primaryMuscles, ...e.secondaryMuscles]) expect(MUSCLE_GROUPS).toContain(m);
      expect(e.primaryMuscles.length, e.id).toBeGreaterThan(0);
      expect(
        e.secondaryMuscles.some((m) => e.primaryMuscles.includes(m)),
        e.id,
      ).toBe(false);
    }
  });

  it("gives every exercise a difficulty and 1–3 concise common mistakes", () => {
    const levels = new Set<string>();
    for (const e of EXERCISES) {
      expect(["beginner", "intermediate", "advanced"], e.id).toContain(e.difficulty);
      levels.add(e.difficulty ?? "");
      const mistakes = e.commonMistakes ?? [];
      expect(mistakes.length, e.id).toBeGreaterThanOrEqual(1);
      expect(mistakes.length, e.id).toBeLessThanOrEqual(3);
      expect(new Set(mistakes).size, e.id).toBe(mistakes.length);
      for (const m of mistakes) {
        expect(m.trim(), e.id).toBe(m);
        expect(m.length, `${e.id}: ${m}`).toBeGreaterThanOrEqual(12);
        expect(m.length, `${e.id}: ${m}`).toBeLessThanOrEqual(90);
        // A mistake should not just repeat one of the technique cues.
        expect(e.cues, e.id).not.toContain(m);
      }
    }
    // The filter is only useful if all three levels are represented.
    expect([...levels].sort()).toEqual(["advanced", "beginner", "intermediate"]);
  });

  it("covers every equipment type", () => {
    for (const item of EQUIPMENT) {
      if (item === "bodyweight") {
        expect(EXERCISES.some((e) => e.equipment.length === 0)).toBe(true);
      } else {
        expect(
          EXERCISES.some((e) => e.equipment.includes(item)),
          item,
        ).toBe(true);
      }
    }
  });

  it("sets load increments consistently", () => {
    for (const e of EXERCISES) {
      if (e.bodyweight) expect(e.loadIncrementKg, e.id).toBe(0);
      else expect(e.loadIncrementKg, e.id).toBeGreaterThan(0);
      if (e.equipment.length === 0) expect(e.bodyweight, e.id).toBe(true);
    }
    expect(getExercise("barbell-back-squat")?.loadIncrementKg).toBe(2.5);
    expect(getExercise("dumbbell-bench-press")?.loadIncrementKg).toBe(2);
    expect(getExercise("lat-pulldown")?.loadIncrementKg).toBe(2.5);
    expect(getExercise("push-up")?.bodyweight).toBe(true);
  });

  it("tags limitation-sensitive movements", () => {
    expect(getExercise("barbell-overhead-press")?.avoidWith).toEqual(
      expect.arrayContaining(["avoid_overhead_pressing", "shoulder_sensitive"]),
    );
    expect(getExercise("barbell-back-squat")?.avoidWith).toContain("avoid_heavy_spinal_loading");
    expect(getExercise("conventional-deadlift")?.avoidWith).toContain("avoid_heavy_spinal_loading");
    expect(getExercise("reverse-lunge")?.avoidWith).toContain("avoid_deep_knee_flexion");
    expect(getExercise("box-jump")?.avoidWith).toContain("avoid_jumping");
    expect(getExercise("barbell-curl")?.avoidWith).toContain("wrist_sensitive");
  });

  it("includes the key physique and mobility movements", () => {
    const required = [
      "incline-dumbbell-press",
      "dumbbell-lateral-raise",
      "cable-lateral-raise",
      "cable-face-pull",
      "lat-pulldown",
      "pull-up",
      "dumbbell-shrug",
      "dumbbell-wrist-curl",
      "farmer-carry",
      "dead-bug",
      "pallof-press",
      "hanging-knee-raise",
      "plank",
      "romanian-deadlift",
      "seated-leg-curl",
      "barbell-hip-thrust",
      "standing-calf-raise",
      "machine-hip-abduction",
      "machine-hip-adduction",
      "zone2-bike",
      "kettlebell-swing",
      "thoracic-rotation",
      "hip-90-90",
      "ankle-rock",
      "hip-flexor-stretch",
      "doorway-pec-stretch",
      "hamstring-floss",
    ];
    for (const id of required) expect(getExercise(id), id).toBeDefined();
    expect(getExercise("nope")).toBeUndefined();
  });
});
