import { describe, expect, it } from "vitest";

import {
  MAX_WEEKLY_SETS,
  WARMUP_MINUTES,
  estimateExerciseMinutes,
  generatePlan,
  volumeFromPlan,
} from "@/lib/domain/training";
import type { PlanDay, TrainingPlan, Weekday } from "@/lib/types";

import {
  MAX_EXERCISES_PER_DAY,
  addExercise,
  defaultPrescription,
  estimateDayMinutes,
  insertExercise,
  moveDay,
  moveExercise,
  planWarnings,
  recomputePlan,
  removeExercise,
  samePlanDays,
  SESSION_LENGTH_PRESETS,
  fitSessionLength,
  searchExercises,
  sessionLengthChanges,
  swapExercise,
  updatePrescription,
  validatePrescription,
} from "./plan-edits";
import { EXERCISE_MAP } from "@/lib/domain/training";

function day(key: string, weekday: Weekday, kind: PlanDay["kind"], exercises: PlanDay["exercises"]): PlanDay {
  return { key, weekday, kind, title: key, focus: "", warmup: [], exercises, estimatedMinutes: 0 };
}

function basePlan(): TrainingPlan {
  return recomputePlan({
    version: 1,
    name: "Test plan",
    splitName: "Upper/Lower",
    rationale: [],
    generatedAt: "2026-12-01T00:00:00.000Z",
    weeklyVolume: {},
    days: [
      day("upper-a", 1, "training", [
        { exerciseId: "barbell-bench-press", sets: 3, repMin: 6, repMax: 10, targetRir: 2, restSeconds: 120 },
        { exerciseId: "lat-pulldown", sets: 3, repMin: 8, repMax: 12, targetRir: 2, restSeconds: 90 },
        {
          exerciseId: "zone2-bike",
          sets: 1,
          repMin: 10,
          repMax: 15,
          targetRir: 4,
          restSeconds: 0,
          note: "Reps are minutes.",
        },
      ]),
      day("rest-tue", 2, "rest", []),
      day("lower-a", 3, "training", [
        { exerciseId: "barbell-back-squat", sets: 3, repMin: 5, repMax: 8, targetRir: 2, restSeconds: 150 },
      ]),
      day("rest-thu", 4, "rest", []),
      day("rest-fri", 5, "rest", []),
      day("rest-sat", 6, "rest", []),
      day("rest-sun", 0, "rest", []),
    ],
  });
}

/** Deep snapshot so tests can prove inputs were not mutated. */
function snapshot<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

const upper = (p: TrainingPlan) => p.days.find((d) => d.key === "upper-a")!;
const ids = (p: TrainingPlan, key = "upper-a") =>
  p.days.find((d) => d.key === key)!.exercises.map((e) => e.exerciseId);

describe("fixtures", () => {
  it("uses real library exercises", () => {
    for (const id of ["barbell-bench-press", "lat-pulldown", "zone2-bike", "barbell-back-squat"]) {
      expect(EXERCISE_MAP[id], id).toBeDefined();
    }
  });
});

describe("recomputePlan / estimateDayMinutes", () => {
  it("matches the generator's formula (warm-up + work) for training days", () => {
    const p = basePlan();
    const expected = Math.round(
      WARMUP_MINUTES + upper(p).exercises.reduce((s, pe) => s + estimateExerciseMinutes(pe), 0),
    );
    expect(upper(p).estimatedMinutes).toBe(expected);
    expect(p.days.find((d) => d.key === "rest-tue")!.estimatedMinutes).toBe(0);
  });

  it("does not add a warm-up to active recovery days", () => {
    const d = day("rec", 6, "active_recovery", [
      { exerciseId: "zone2-bike", sets: 1, repMin: 20, repMax: 20, targetRir: 4, restSeconds: 0 },
    ]);
    expect(estimateDayMinutes(d)).toBe(20);
  });

  it("recomputes weekly volume and sorts days Monday-first", () => {
    const p = basePlan();
    expect(p.weeklyVolume).toEqual(volumeFromPlan(p));
    expect(p.days.map((d) => d.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0]);
  });

  it("agrees with a generated plan's own estimates", () => {
    const generated = generatePlan(
      {
        experience: "intermediate",
        goal: "muscle_gain",
        trainingDays: [1, 3, 5],
        sessionMinutes: 60,
        equipment: ["barbell", "dumbbell", "bench", "cable", "machine", "pullup_bar"],
        limitations: [],
      },
      new Date("2026-12-01T12:00:00Z"),
    );
    const re = recomputePlan(generated);
    for (const d of generated.days) {
      expect(re.days.find((x) => x.key === d.key)!.estimatedMinutes).toBe(d.estimatedMinutes);
    }
    expect(re.weeklyVolume).toEqual(generated.weeklyVolume);
  });
});

describe("moveExercise", () => {
  it("moves an exercise down and up", () => {
    const p = basePlan();
    const down = moveExercise(p, "upper-a", 0, 1);
    expect(ids(down)).toEqual(["lat-pulldown", "barbell-bench-press", "zone2-bike"]);
    const up = moveExercise(down, "upper-a", 1, -1);
    expect(ids(up)).toEqual(ids(p));
  });

  it("is a no-op past either end, for bad indexes and unknown days", () => {
    const p = basePlan();
    expect(moveExercise(p, "upper-a", 0, -1)).toBe(p);
    expect(moveExercise(p, "upper-a", 2, 1)).toBe(p);
    expect(moveExercise(p, "upper-a", 9, 1)).toBe(p);
    expect(moveExercise(p, "nope", 0, 1)).toBe(p);
  });

  it("does not mutate the input", () => {
    const p = basePlan();
    const before = snapshot(p);
    moveExercise(p, "upper-a", 0, 1);
    expect(p).toEqual(before);
  });
});

describe("swapExercise", () => {
  it("keeps the prescription and drops the old note", () => {
    const p = basePlan();
    const swapped = swapExercise(p, "upper-a", 2, "brisk-walk");
    const pe = upper(swapped).exercises[2];
    expect(pe).toEqual({
      exerciseId: "brisk-walk",
      sets: 1,
      repMin: 10,
      repMax: 15,
      targetRir: 4,
      restSeconds: 0,
    });
  });

  it("gives a non-conditioning replacement real rest when the old slot had none", () => {
    const p = basePlan();
    const swapped = swapExercise(p, "upper-a", 2, "dumbbell-curl");
    expect(upper(swapped).exercises[2].restSeconds).toBeGreaterThanOrEqual(30);
  });

  it("recomputes volume (chest sets move to the new muscle)", () => {
    const p = basePlan();
    const swapped = swapExercise(p, "upper-a", 0, "barbell-back-squat");
    expect(swapped.weeklyVolume.chest ?? 0).toBeLessThan(p.weeklyVolume.chest ?? 0);
    expect(swapped.weeklyVolume.quads).toBe((p.weeklyVolume.quads ?? 0) + 3);
  });

  it("ignores unknown exercises, same-exercise swaps and bad indexes", () => {
    const p = basePlan();
    expect(swapExercise(p, "upper-a", 0, "not-an-exercise")).toBe(p);
    expect(swapExercise(p, "upper-a", 0, "barbell-bench-press")).toBe(p);
    expect(swapExercise(p, "upper-a", 7, "lat-pulldown")).toBe(p);
  });

  it("does not mutate the input", () => {
    const p = basePlan();
    const before = snapshot(p);
    swapExercise(p, "upper-a", 0, "lat-pulldown");
    expect(p).toEqual(before);
  });
});

describe("addExercise / removeExercise", () => {
  it("appends with a default prescription and updates minutes and volume", () => {
    const p = basePlan();
    const added = addExercise(p, "lower-a", "romanian-deadlift");
    const lower = added.days.find((d) => d.key === "lower-a")!;
    expect(lower.exercises.at(-1)).toEqual(defaultPrescription(EXERCISE_MAP["romanian-deadlift"]));
    expect(lower.estimatedMinutes).toBeGreaterThan(p.days.find((d) => d.key === "lower-a")!.estimatedMinutes);
    expect(added.weeklyVolume.hamstrings ?? 0).toBeGreaterThan(p.weeklyVolume.hamstrings ?? 0);
  });

  it("refuses unknown exercises and full days", () => {
    const p = basePlan();
    expect(addExercise(p, "lower-a", "nope")).toBe(p);
    let full = p;
    for (let i = 0; i < MAX_EXERCISES_PER_DAY + 2; i++) full = addExercise(full, "lower-a", "dumbbell-curl");
    expect(full.days.find((d) => d.key === "lower-a")!.exercises).toHaveLength(MAX_EXERCISES_PER_DAY);
  });

  it("removes by index and recomputes", () => {
    const p = basePlan();
    const removed = removeExercise(p, "upper-a", 0);
    expect(ids(removed)).toEqual(["lat-pulldown", "zone2-bike"]);
    expect(removed.weeklyVolume.chest).toBeUndefined();
    expect(upper(removed).estimatedMinutes).toBeLessThan(upper(p).estimatedMinutes);
    expect(removeExercise(p, "upper-a", 5)).toBe(p);
  });

  it("inserts an exercise back where it was (undo remove)", () => {
    const p = basePlan();
    const removed = removeExercise(p, "upper-a", 1);
    const restored = insertExercise(removed, "upper-a", 1, upper(p).exercises[1]);
    expect(samePlanDays(p, restored)).toBe(true);
    expect(restored.weeklyVolume).toEqual(p.weeklyVolume);
    expect(ids(insertExercise(removed, "upper-a", 99, upper(p).exercises[1]))).toEqual([
      "barbell-bench-press",
      "zone2-bike",
      "lat-pulldown",
    ]);
    expect(insertExercise(removed, "upper-a", 0, { ...upper(p).exercises[1], exerciseId: "nope" })).toBe(
      removed,
    );
  });

  it("default prescriptions are inside the editor limits", () => {
    for (const id of ["barbell-bench-press", "dumbbell-curl", "plank", "zone2-bike"]) {
      const pe = defaultPrescription(EXERCISE_MAP[id]);
      expect(validatePrescription(pe, { ...pe })).toEqual({});
    }
  });

  it("does not mutate the input", () => {
    const p = basePlan();
    const before = snapshot(p);
    addExercise(p, "upper-a", "dumbbell-curl");
    removeExercise(p, "upper-a", 1);
    expect(p).toEqual(before);
  });
});

describe("validatePrescription / updatePrescription", () => {
  const pe = { exerciseId: "dumbbell-curl", sets: 3, repMin: 8, repMax: 12, targetRir: 2, restSeconds: 60 };

  it("accepts values inside the limits", () => {
    expect(validatePrescription(pe, { sets: 1 })).toEqual({});
    expect(
      validatePrescription(pe, { sets: 8, repMin: 1, repMax: 50, targetRir: 0, restSeconds: 300 }),
    ).toEqual({});
    expect(validatePrescription(pe, { targetRir: 5, restSeconds: 30 })).toEqual({});
  });

  it("rejects out-of-range and fractional values", () => {
    expect(validatePrescription(pe, { sets: 0 }).sets).toBeDefined();
    expect(validatePrescription(pe, { sets: 9 }).sets).toBeDefined();
    expect(validatePrescription(pe, { sets: 2.5 }).sets).toBeDefined();
    expect(validatePrescription(pe, { repMax: 51 }).repMax).toBeDefined();
    expect(validatePrescription(pe, { repMin: 0 }).repMin).toBeDefined();
    expect(validatePrescription(pe, { targetRir: 6 }).targetRir).toBeDefined();
    expect(validatePrescription(pe, { targetRir: -1 }).targetRir).toBeDefined();
    expect(validatePrescription(pe, { restSeconds: 20 }).restSeconds).toBeDefined();
    expect(validatePrescription(pe, { restSeconds: 301 }).restSeconds).toBeDefined();
    expect(validatePrescription(pe, { sets: Number.NaN }).sets).toBeDefined();
  });

  it("requires min ≤ max when either bound changes", () => {
    expect(validatePrescription(pe, { repMin: 13 }).repMin).toMatch(/can't be above/);
    expect(validatePrescription(pe, { repMax: 7 }).repMin).toMatch(/can't be above/);
    expect(validatePrescription(pe, { repMin: 12, repMax: 12 })).toEqual({});
  });

  it("allows no rest only for conditioning", () => {
    expect(validatePrescription(pe, { restSeconds: 0 }).restSeconds).toBeDefined();
    expect(
      validatePrescription({ ...pe, exerciseId: "zone2-bike" }, { restSeconds: 0 }).restSeconds,
    ).toBeUndefined();
  });

  it("only checks fields being changed", () => {
    const legacy = { ...pe, restSeconds: 0, sets: 10 };
    expect(validatePrescription(legacy, { repMin: 10 })).toEqual({});
  });

  it("applies a valid patch and recomputes", () => {
    const p = basePlan();
    const r = updatePrescription(p, "upper-a", 0, { sets: 5 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(upper(r.plan).exercises[0].sets).toBe(5);
    expect(r.plan.weeklyVolume.chest).toBe((p.weeklyVolume.chest ?? 0) + 2);
    expect(upper(r.plan).estimatedMinutes).toBeGreaterThan(upper(p).estimatedMinutes);
  });

  it("returns errors and leaves the plan alone for an invalid patch", () => {
    const p = basePlan();
    const before = snapshot(p);
    const r = updatePrescription(p, "upper-a", 0, { repMin: 20 });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.repMin).toBeDefined();
    expect(p).toEqual(before);
  });

  it("ignores stray keys in the patch", () => {
    const p = basePlan();
    const r = updatePrescription(p, "upper-a", 0, { sets: 4, exerciseId: "hack" } as never);
    expect(r.ok && upper(r.plan).exercises[0].exerciseId).toBe("barbell-bench-press");
  });

  it("is a no-op for a missing exercise", () => {
    const p = basePlan();
    const r = updatePrescription(p, "upper-a", 9, { sets: 4 });
    expect(r).toEqual({ ok: true, plan: p });
  });
});

describe("moveDay", () => {
  it("moves a training day onto a rest day and swaps their weekdays", () => {
    const p = basePlan();
    const moved = moveDay(p, "lower-a", 4);
    expect(moved.days.find((d) => d.key === "lower-a")!.weekday).toBe(4);
    expect(moved.days.find((d) => d.key === "rest-thu")!.weekday).toBe(3);
    expect(moved.days.map((d) => d.key)).toEqual([
      "upper-a",
      "rest-tue",
      "rest-thu",
      "lower-a",
      "rest-fri",
      "rest-sat",
      "rest-sun",
    ]);
  });

  it("swaps two training days", () => {
    const p = basePlan();
    const moved = moveDay(p, "upper-a", 3);
    expect(moved.days.find((d) => d.key === "upper-a")!.weekday).toBe(3);
    expect(moved.days.find((d) => d.key === "lower-a")!.weekday).toBe(1);
  });

  it("keeps exactly one day per weekday", () => {
    let p = basePlan();
    for (const [key, wd] of [
      ["upper-a", 0],
      ["lower-a", 6],
      ["upper-a", 2],
      ["rest-sun", 1],
    ] as const) {
      p = moveDay(p, key, wd);
      const weekdays = p.days.map((d) => d.weekday).sort();
      expect(weekdays).toEqual([0, 1, 2, 3, 4, 5, 6]);
    }
  });

  it("is a no-op for the same weekday, unknown days or invalid weekdays", () => {
    const p = basePlan();
    expect(moveDay(p, "upper-a", 1)).toBe(p);
    expect(moveDay(p, "nope", 2)).toBe(p);
    expect(moveDay(p, "upper-a", 7 as Weekday)).toBe(p);
  });

  it("does not mutate the input", () => {
    const p = basePlan();
    const before = snapshot(p);
    moveDay(p, "upper-a", 5);
    expect(p).toEqual(before);
  });
});

describe("planWarnings", () => {
  it("flags sessions more than 10 minutes over the profile's session length", () => {
    const p = basePlan();
    const minutes = upper(p).estimatedMinutes;
    expect(planWarnings(p, { sessionMinutes: minutes - 10 })).toEqual([]);
    expect(planWarnings(p, { sessionMinutes: minutes - 11 })).toContainEqual({
      kind: "long_session",
      dayKey: "upper-a",
      minutes,
      limit: minutes - 11,
    });
    expect(planWarnings(p, { sessionMinutes: null })).toEqual([]);
  });

  it("flags a muscle above the weekly ceiling", () => {
    let p = basePlan();
    for (let i = 0; i < 3; i++) p = addExercise(p, "lower-a", "barbell-back-squat");
    const r = updatePrescription(p, "lower-a", 0, { sets: 8 });
    if (!r.ok) throw new Error("patch failed");
    let plan = r.plan;
    for (const i of [1, 2, 3]) {
      const x = updatePrescription(plan, "lower-a", i, { sets: 5 });
      if (!x.ok) throw new Error("patch failed");
      plan = x.plan;
    }
    expect((plan.weeklyVolume.quads ?? 0) > MAX_WEEKLY_SETS).toBe(true);
    expect(planWarnings(plan, { sessionMinutes: 600 })).toContainEqual(
      expect.objectContaining({ kind: "muscle_volume", muscle: "quads" }),
    );
  });

  it("flags a training day with no exercises", () => {
    const p = removeExercise(basePlan(), "lower-a", 0);
    expect(planWarnings(p, { sessionMinutes: 60 })).toContainEqual({ kind: "empty_day", dayKey: "lower-a" });
  });
});

describe("samePlanDays", () => {
  it("detects edits and their reversal", () => {
    const p = basePlan();
    expect(samePlanDays(p, snapshot(p))).toBe(true);
    const edited = moveExercise(p, "upper-a", 0, 1);
    expect(samePlanDays(p, edited)).toBe(false);
    expect(samePlanDays(p, moveExercise(edited, "upper-a", 1, -1))).toBe(true);
    expect(samePlanDays(p, moveDay(p, "upper-a", 2))).toBe(false);
  });
});

describe("searchExercises", () => {
  it("finds a machine by the name on its label", () => {
    for (const q of ["tilt seat calf", "seated calf", "Tilt Seat Calf"]) {
      const res = searchExercises(q, { equipment: ["machine"], limitations: [] });
      expect(res[0]?.exercise.id, q).toBe("seated-calf-raise");
    }
  });

  it("matches by name and lists allowed exercises first", () => {
    const res = searchExercises("press", { equipment: ["dumbbell", "bench"], limitations: [] });
    expect(res.length).toBeGreaterThan(0);
    const firstBlocked = res.findIndex((m) => !m.allowed);
    const lastAllowed = res.map((m) => m.allowed).lastIndexOf(true);
    if (firstBlocked !== -1) expect(lastAllowed).toBeLessThan(firstBlocked);
    expect(res.every((m) => /press/i.test(m.exercise.name) || m.exercise.pattern.includes("push"))).toBe(
      true,
    );
  });

  it("explains why an exercise doesn't fit", () => {
    const res = searchExercises("barbell back squat", {
      equipment: ["dumbbell"],
      limitations: ["avoid_heavy_spinal_loading"],
    });
    const squat = res.find((m) => m.exercise.id === "barbell-back-squat")!;
    expect(squat.allowed).toBe(false);
    expect(squat.missingEquipment).toContain("barbell");
    expect(squat.conflicts).toContain("avoid_heavy_spinal_loading");
  });

  it("matches muscles, excludes ids and respects the limit", () => {
    const res = searchExercises("hamstrings", {
      equipment: [],
      limitations: [],
      exclude: ["romanian-deadlift"],
      limit: 3,
    });
    expect(res.length).toBeLessThanOrEqual(3);
    expect(res.some((m) => m.exercise.id === "romanian-deadlift")).toBe(false);
  });
});

describe("fitSessionLength", () => {
  const FULL_GYM = [
    "barbell",
    "dumbbell",
    "cable",
    "machine",
    "bench",
    "pullup_bar",
    "kettlebell",
    "bands",
  ] as const;
  const generate = (
    sessionMinutes: number,
    experience: "beginner" | "intermediate" | "advanced" = "intermediate",
  ) =>
    generatePlan(
      {
        experience,
        goal: "muscle_gain",
        trainingDays: [1, 2, 4, 5],
        sessionMinutes,
        equipment: [...FULL_GYM],
        limitations: [],
      },
      new Date("2026-12-01T00:00:00.000Z"),
    );
  const training = (p: TrainingPlan) => p.days.filter((d) => d.kind === "training");
  const totalSets = (p: TrainingPlan) =>
    training(p).reduce((sum, d) => sum + d.exercises.reduce((n, pe) => n + pe.sets, 0), 0);
  /** Exercise ids of `after` appear in `before` in the same relative order. */
  const keepsOrder = (before: PlanDay, after: PlanDay) => {
    const ids = before.exercises.map((pe) => pe.exerciseId);
    let at = -1;
    for (const pe of after.exercises) {
      const next = ids.indexOf(pe.exerciseId, at + 1);
      if (next === -1) return false;
      at = next;
    }
    return true;
  };

  it("offers the same presets as onboarding", () => {
    expect([...SESSION_LENGTH_PRESETS]).toEqual([45, 60, 75, 90]);
  });

  it("shortens every session to the new length and keeps the user's exercises, order and prescriptions", () => {
    for (const experience of ["beginner", "intermediate", "advanced"] as const) {
      const plan = generate(90, experience);
      const next = fitSessionLength(plan, 45, { experience });
      expect(next).not.toBe(plan);
      expect(totalSets(next)).toBeLessThan(totalSets(plan));
      for (const d of training(next)) {
        expect(d.estimatedMinutes, `${experience} ${d.key}`).toBeLessThanOrEqual(45);
        expect(d.exercises.length).toBeGreaterThanOrEqual(3);
        const before = plan.days.find((x) => x.key === d.key)!;
        expect(keepsOrder(before, d), d.key).toBe(true);
        // The main lift always stays.
        expect(d.exercises[0].exerciseId).toBe(before.exercises[0].exerciseId);
        for (const pe of d.exercises) {
          const old = before.exercises.find((x) => x.exerciseId === pe.exerciseId)!;
          expect([pe.repMin, pe.repMax, pe.targetRir, pe.restSeconds]).toEqual([
            old.repMin,
            old.repMax,
            old.targetRir,
            old.restSeconds,
          ]);
        }
      }
    }
  });

  it("uses extra time for muscles below the weekly range without adding exercises", () => {
    const plan = generate(45);
    const next = fitSessionLength(plan, 75, { experience: "intermediate" });
    expect(totalSets(next)).toBeGreaterThan(totalSets(plan));
    for (const d of training(next)) {
      expect(d.estimatedMinutes).toBeLessThanOrEqual(75);
      const before = plan.days.find((x) => x.key === d.key)!;
      expect(d.exercises.map((pe) => pe.exerciseId)).toEqual(before.exercises.map((pe) => pe.exerciseId));
    }
    for (const sets of Object.values(next.weeklyVolume)) expect(sets).toBeLessThanOrEqual(MAX_WEEKLY_SETS);
  });

  it("keeps hand edits: swapped exercises and moved days survive a re-fit", () => {
    let plan = generate(75);
    const upper = training(plan)[0];
    const swappedIndex = 1;
    plan = swapExercise(plan, upper.key, swappedIndex, "chest-supported-row");
    plan = moveDay(plan, upper.key, 3);
    const next = fitSessionLength(plan, 60, { experience: "intermediate" });
    const day = next.days.find((d) => d.key === upper.key)!;
    expect(day.weekday).toBe(3);
    expect(day.exercises.map((pe) => pe.exerciseId)).toContain("chest-supported-row");
    for (const d of training(next)) expect(d.estimatedMinutes).toBeLessThanOrEqual(60);
  });

  it("follows the generator's rules: a fresh plan already fits the length it was built for", () => {
    for (const experience of ["beginner", "intermediate", "advanced"] as const)
      for (const minutes of SESSION_LENGTH_PRESETS) {
        const plan = generate(minutes, experience);
        expect(fitSessionLength(plan, minutes, { experience }), `${experience} ${minutes}`).toBe(plan);
      }
  });

  it("leaves rest and recovery days alone and recomputes estimates and volume", () => {
    const plan = generate(75);
    const next = fitSessionLength(plan, 45, { experience: "intermediate" });
    plan.days.forEach((d, i) => {
      if (d.kind !== "training") expect(next.days[i]).toBe(d);
    });
    for (const d of next.days) expect(d.estimatedMinutes).toBe(estimateDayMinutes(d));
    expect(next.weeklyVolume).toEqual(volumeFromPlan(next));
  });

  it("updates the session length the rationale mentions", () => {
    const plan = generate(75);
    expect(plan.rationale.join(" ")).toMatch(/fit about 75 minutes/);
    const next = fitSessionLength(plan, 45, { experience: "intermediate" });
    expect(next.rationale.join(" ")).toMatch(/fit about 45 minutes/);
  });

  it("does not mutate its input and returns the same plan when nothing changes", () => {
    const plan = generate(60);
    const copy = structuredClone(plan);
    fitSessionLength(plan, 45, { experience: "intermediate" });
    expect(plan).toEqual(copy);
    expect(fitSessionLength(plan, Number.NaN, { experience: "intermediate" })).toBe(plan);
    expect(fitSessionLength(plan, 0, { experience: "intermediate" })).toBe(plan);
    // Fitting to the length a plan was just fitted to changes nothing.
    for (const minutes of SESSION_LENGTH_PRESETS) {
      const fitted = fitSessionLength(plan, minutes, { experience: "intermediate" });
      expect(fitSessionLength(fitted, minutes, { experience: "intermediate" }), `${minutes}`).toBe(fitted);
    }
  });

  it("keeps exercises it doesn't recognise and counts their time", () => {
    const plan = generate(75);
    const key = training(plan)[0].key;
    const legacy = {
      exerciseId: "retired-move",
      sets: 3,
      repMin: 8,
      repMax: 12,
      targetRir: 2,
      restSeconds: 90,
    };
    const withLegacy: TrainingPlan = {
      ...plan,
      days: plan.days.map((d) => (d.key === key ? { ...d, exercises: [...d.exercises, legacy] } : d)),
    };
    const next = fitSessionLength(withLegacy, 45, { experience: "intermediate" });
    const day = next.days.find((d) => d.key === key)!;
    expect(day.exercises.map((pe) => pe.exerciseId)).toContain("retired-move");
    expect(day.estimatedMinutes).toBeLessThanOrEqual(45);
  });
});

describe("sessionLengthChanges", () => {
  it("summarises minutes, sets and dropped exercises per training day", () => {
    const plan = generatePlan(
      {
        experience: "intermediate",
        goal: "muscle_gain",
        trainingDays: [1, 3, 5],
        sessionMinutes: 90,
        equipment: ["barbell", "dumbbell", "cable", "machine", "bench", "pullup_bar"],
        limitations: [],
      },
      new Date("2026-12-01T00:00:00.000Z"),
    );
    const next = fitSessionLength(plan, 45, { experience: "intermediate" });
    const changes = sessionLengthChanges(plan, next);
    expect(changes).toHaveLength(3);
    for (const c of changes) {
      const before = plan.days.find((d) => d.key === c.dayKey)!;
      const after = next.days.find((d) => d.key === c.dayKey)!;
      expect(c.title).toBe(before.title);
      expect(c.beforeMinutes).toBe(before.estimatedMinutes);
      expect(c.afterMinutes).toBe(after.estimatedMinutes);
      expect(c.afterMinutes).toBeLessThan(c.beforeMinutes);
      expect(c.setsAfter).toBeLessThanOrEqual(c.setsBefore);
      for (const id of c.removed) {
        expect(before.exercises.some((pe) => pe.exerciseId === id)).toBe(true);
        expect(after.exercises.some((pe) => pe.exerciseId === id)).toBe(false);
      }
    }
    expect(changes.some((c) => c.removed.length > 0)).toBe(true);
  });
});
