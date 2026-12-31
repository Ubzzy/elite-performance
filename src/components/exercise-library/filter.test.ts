import { describe, expect, it } from "vitest";

import { EXERCISES, getExercise } from "@/lib/domain/training";
import { MUSCLE_GROUPS, type PlanDay, type TrainingPlan } from "@/lib/types";

import {
  DEFAULT_FILTERS,
  MUSCLE_FILTER_GROUPS,
  filterExercises,
  hasActiveFilters,
  matchesFilters,
  planUsage,
  toggle,
  type LibraryFilters,
} from "./filter";

const f = (patch: Partial<LibraryFilters>): LibraryFilters => ({ ...DEFAULT_FILTERS, ...patch });

describe("library filters", () => {
  it("groups every muscle into exactly one region", () => {
    const all = MUSCLE_FILTER_GROUPS.flatMap((g) => g.muscles);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual([...MUSCLE_GROUPS].sort());
  });

  it("searches names, muscles and equipment with every term", () => {
    const ids = filterExercises(EXERCISES, f({ query: "romanian dumbbell" }), null).map((e) => e.id);
    expect(ids).toEqual(["dumbbell-romanian-deadlift"]);
    expect(filterExercises(EXERCISES, f({ query: "glutes" }), null).length).toBeGreaterThan(3);
    expect(filterExercises(EXERCISES, f({ query: "zzzz" }), null)).toEqual([]);
    // A machine is found by the name on its label.
    expect(filterExercises(EXERCISES, f({ query: "tilt seat calf" }), null).map((e) => e.id)).toEqual([
      "seated-calf-raise",
    ]);
  });

  it("ORs chips within a category and ANDs across categories", () => {
    const res = filterExercises(EXERCISES, f({ muscles: ["chest"], equipment: ["dumbbell", "cable"] }), null);
    expect(res.length).toBeGreaterThan(0);
    for (const e of res) {
      expect([...e.primaryMuscles, ...e.secondaryMuscles]).toContain("chest");
      expect(e.equipment.some((q) => q === "dumbbell" || q === "cable")).toBe(true);
    }
  });

  it("treats an empty equipment list as bodyweight", () => {
    const pushUp = getExercise("push-up")!;
    expect(matchesFilters(pushUp, f({ equipment: ["bodyweight"] }), null)).toBe(true);
    expect(matchesFilters(pushUp, f({ equipment: ["barbell"] }), null)).toBe(false);
  });

  it("filters by difficulty", () => {
    const res = filterExercises(EXERCISES, f({ difficulty: ["advanced"] }), null);
    expect(res.length).toBeGreaterThan(0);
    for (const e of res) expect(e.difficulty).toBe("advanced");
  });

  it("applies equipment and limitations only when a profile is known", () => {
    const squat = getExercise("barbell-back-squat")!;
    const opts = { equipment: ["dumbbell" as const], limitations: [] };
    expect(matchesFilters(squat, f({ fitsMine: true }), opts)).toBe(false);
    expect(matchesFilters(squat, f({ fitsMine: false }), opts)).toBe(true);
    expect(matchesFilters(squat, f({ fitsMine: true }), null)).toBe(true);
    const goblet = getExercise("goblet-squat")!;
    expect(matchesFilters(goblet, f({}), opts)).toBe(true);
    expect(
      matchesFilters(goblet, f({}), { equipment: ["dumbbell"], limitations: ["avoid_deep_knee_flexion"] }),
    ).toBe(false);
  });

  it("ranks primary-muscle matches first", () => {
    const res = filterExercises(EXERCISES, f({ muscles: ["triceps"] }), null);
    const firstSecondary = res.findIndex((e) => !e.primaryMuscles.includes("triceps"));
    expect(firstSecondary).toBeGreaterThan(0);
    for (const e of res.slice(firstSecondary)) expect(e.primaryMuscles).not.toContain("triceps");
  });

  it("detects active filters and toggles values", () => {
    expect(hasActiveFilters(DEFAULT_FILTERS)).toBe(false);
    expect(hasActiveFilters(f({ fitsMine: false }))).toBe(true);
    expect(hasActiveFilters(f({ query: "  " }))).toBe(false);
    expect(toggle(["a"], "b")).toEqual(["a", "b"]);
    expect(toggle(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("planUsage", () => {
  const day = (key: string, weekday: PlanDay["weekday"], ids: string[]): PlanDay => ({
    key,
    weekday,
    kind: "training",
    title: key.toUpperCase(),
    focus: "",
    warmup: [],
    estimatedMinutes: 45,
    exercises: ids.map((exerciseId) => ({
      exerciseId,
      sets: 3,
      repMin: 8,
      repMax: 12,
      targetRir: 2,
      restSeconds: 90,
    })),
  });

  it("orders exercises Monday-first and lists each day once", () => {
    const plan: TrainingPlan = {
      version: 1,
      name: "Test",
      splitName: "Test",
      rationale: [],
      weeklyVolume: {},
      generatedAt: "2026-01-01T00:00:00Z",
      days: [
        day("sun", 0, ["plank"]),
        day("mon", 1, ["push-up", "plank", "push-up"]),
        day("wed", 3, ["pull-up"]),
      ],
    };
    const usage = planUsage(plan);
    expect([...usage.keys()]).toEqual(["push-up", "plank", "pull-up"]);
    expect(usage.get("plank")!.map((a) => a.dayKey)).toEqual(["mon", "sun"]);
    expect(usage.get("push-up")!.length).toBe(1);
  });

  it("is empty without a plan", () => {
    expect(planUsage(null).size).toBe(0);
  });
});
