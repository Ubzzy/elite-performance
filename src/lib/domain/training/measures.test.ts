import { describe, expect, it } from "vitest";
import type { PlannedExercise, TrainingPlan } from "@/lib/types";
import { EXERCISES, EXERCISE_MAP } from "./exercises";
import { SET_EDIT_LIMITS } from "@/lib/training/history-edits";
import {
  MEASURES,
  REPS_MAX,
  SET_VALUE_MAX,
  amountRecordLabel,
  e1rmApplies,
  exportMeasures,
  measureOf,
  normalizePlan,
  normalizePlanned,
  recordAmount,
  recordsApply,
  setMeasure,
} from "./measures";
import { findPersonalRecords, sessionVolumeKg } from "./progression";
import { generatePlan } from "./program";

const stretchOld: PlannedExercise = {
  exerciseId: "hip-flexor-stretch",
  sets: 2,
  repMin: 6,
  repMax: 10,
  targetRir: 4,
  restSeconds: 30,
  note: "Slow, comfortable range — 6–10 reps (or breaths) per side. Mobility, not a workout.",
};

describe("exercise measures", () => {
  it("never lets a set or plan value past what the database accepts (workout_sets_reps_check)", () => {
    expect(SET_VALUE_MAX).toBe(1000);
    for (const m of Object.values(MEASURES)) {
      expect(m.logMax).toBeLessThanOrEqual(SET_VALUE_MAX);
      expect(m.planMax).toBeLessThanOrEqual(m.logMax);
    }
    // Reps stay at 100; holds, time and distance can go past it.
    expect(REPS_MAX).toBe(100);
    expect(MEASURES.reps.logMax).toBe(REPS_MAX);
    expect(MEASURES.reps.planMax).toBe(50);
    expect(MEASURES.seconds.logMax).toBeGreaterThanOrEqual(120);
    expect(SET_EDIT_LIMITS.reps.max).toBeLessThanOrEqual(SET_VALUE_MAX);
  });

  it("gives every exercise one measure, and the holds, carries and cardio the right one", () => {
    const by = (id: string) => measureOf(EXERCISE_MAP[id]);
    expect(by("hip-flexor-stretch")).toBe("seconds");
    expect(by("doorway-pec-stretch")).toBe("seconds");
    expect(by("plank")).toBe("seconds");
    expect(by("side-plank")).toBe("seconds");
    expect(by("copenhagen-plank")).toBe("seconds");
    expect(by("dead-hang")).toBe("seconds");
    expect(by("farmer-carry")).toBe("metres");
    expect(by("suitcase-carry")).toBe("metres");
    expect(by("zone2-bike")).toBe("minutes");
    expect(by("brisk-walk")).toBe("minutes");
    // Explosive or rep-based work stays in reps, conditioning or not.
    expect(by("kettlebell-swing")).toBe("reps");
    expect(by("box-jump")).toBe("reps");
    // Mobility drills that are movements stay in reps.
    for (const id of ["thoracic-rotation", "hip-90-90", "ankle-rock", "hamstring-floss"])
      expect(by(id)).toBe("reps");
    for (const ex of EXERCISES) expect(["reps", "seconds", "minutes", "metres"]).toContain(measureOf(ex));
    expect(EXERCISE_MAP["hip-flexor-stretch"].perSide).toBe(true);
    expect(EXERCISE_MAP["plank"].perSide).toBeUndefined();
  });

  it("shows an older 6–10 rep stretch as 2 × 30 s and drops the reps note", () => {
    const next = normalizePlanned(stretchOld);
    expect(next).toMatchObject({ sets: 2, repMin: 30, repMax: 30, restSeconds: 30 });
    expect(next.note).toBeUndefined();
    // A prescription that's already a hold, or another exercise, is left alone.
    const hold = { ...stretchOld, repMin: 30, repMax: 45 };
    expect(normalizePlanned(hold)).toBe(hold);
    const floss = { ...stretchOld, exerciseId: "hamstring-floss" };
    expect(normalizePlanned(floss)).toBe(floss);
  });

  it("normalizes a stored plan without touching the original", () => {
    const plan = {
      days: [
        { key: "thu", exercises: [stretchOld, { ...stretchOld, exerciseId: "ankle-rock" }] },
        { key: "mon", exercises: [{ ...stretchOld, exerciseId: "barbell-bench-press" }] },
      ],
    } as unknown as TrainingPlan;
    const out = normalizePlan(plan);
    expect(out).not.toBe(plan);
    expect(out.days[0].exercises[0].repMax).toBe(30);
    expect(out.days[0].exercises[1]).toBe(plan.days[0].exercises[1]);
    expect(out.days[1]).toBe(plan.days[1]);
    expect(plan.days[0].exercises[0].repMax).toBe(10);
    const clean = {
      days: [{ key: "mon", exercises: [{ ...stretchOld, repMin: 30, repMax: 30 }] }],
    } as unknown as TrainingPlan;
    expect(normalizePlan(clean)).toBe(clean);
  });

  it("keeps stretch sets logged as reps reading as reps", () => {
    const ex = EXERCISE_MAP["hip-flexor-stretch"];
    expect(setMeasure(ex, 8)).toBe("reps");
    expect(setMeasure(ex, 30)).toBe("seconds");
    // Planks were always logged in seconds, so small values are still seconds.
    expect(setMeasure(EXERCISE_MAP["plank"], 10)).toBe("seconds");
  });

  it("new plans prescribe held stretches as 2 × 30 s with no reps wording", () => {
    const all = [1, 2, 3, 4, 5].flatMap((n) => {
      const days = ([1, 2, 3, 5, 6] as const).slice(0, n);
      const plan = generatePlan(
        {
          goal: "recomposition",
          experience: "intermediate",
          trainingDays: [...days],
          equipment: ["barbell", "dumbbell", "bench", "cable", "machine", "pullup_bar"],
          limitations: [],
          sessionMinutes: 60,
        } as unknown as Parameters<typeof generatePlan>[0],
        new Date("2026-03-02T12:00:00.000Z"),
      );
      return plan.days.flatMap((d) => d.exercises);
    });
    const stretches = all.filter(
      (pe) =>
        measureOf(EXERCISE_MAP[pe.exerciseId]) === "seconds" &&
        EXERCISE_MAP[pe.exerciseId].kind === "mobility",
    );
    expect(stretches.length).toBeGreaterThan(0);
    for (const pe of stretches) expect(pe).toMatchObject({ sets: 2, repMin: 30, repMax: 30 });
    for (const pe of all) expect(pe.note ?? "").not.toMatch(/Reps are/);
  });

  it("keeps records to strength work and skips an estimated 1RM for carries", () => {
    expect(recordsApply("hip-flexor-stretch")).toBe(false);
    expect(recordsApply("zone2-bike")).toBe(false);
    expect(recordsApply("plank")).toBe(true);
    expect(e1rmApplies("farmer-carry")).toBe(false);
    expect(e1rmApplies("barbell-bench-press")).toBe(true);
    expect(recordAmount("plank", 45)).toBe("45 s");
    expect(recordAmount("farmer-carry", 40)).toBe("40 m");
    expect(recordAmount("barbell-bench-press", 8)).toBe("8 reps");
    expect(amountRecordLabel("plank")).toBe("Longest hold");

    const set = (id: string, exerciseId: string, weightKg: number | null, reps: number) => ({
      id,
      sessionId: "s1",
      userId: "u",
      exerciseId,
      exerciseOrder: 1,
      setNumber: 1,
      weightKg,
      reps,
      rir: null,
      completed: true,
      isWarmup: false,
      substitutedFrom: null,
      updatedAt: "2026-12-01T10:00:00Z",
    });
    const records = findPersonalRecords([
      {
        session: { id: "s1", startedAt: "2026-12-01T10:00:00Z" },
        sets: [
          set("a", "farmer-carry", 32, 40),
          set("b", "hip-flexor-stretch", null, 30),
          set("c", "plank", null, 45),
        ],
      },
    ] as unknown as Parameters<typeof findPersonalRecords>[0]);
    const kinds = records.map((r) => `${r.exerciseId}:${r.kind}`).sort();
    expect(kinds).toEqual(["farmer-carry:weight", "plank:reps_at_weight"]);
    // Volume is weight × reps, so a carry's metres don't count toward it.
    expect(
      sessionVolumeKg([set("a", "farmer-carry", 32, 40), set("d", "barbell-bench-press", 80, 8)] as never),
    ).toBe(640);
  });

  it("explains non-rep measures in a data export", () => {
    const out = exportMeasures([
      {
        sets: [
          { id: "1", exerciseId: "plank", reps: 40 },
          { id: "2", exerciseId: "hip-flexor-stretch", reps: 8 },
          { id: "3", exerciseId: "barbell-bench-press", reps: 8 },
        ],
      },
    ]);
    expect(out.exercises).toEqual({
      plank: { measure: "seconds", perSide: false },
      "hip-flexor-stretch": { measure: "seconds", perSide: true },
    });
    expect(out.setsCountedInReps).toEqual(["2"]);
  });
});
