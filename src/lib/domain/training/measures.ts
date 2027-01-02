/**
 * What one set's number means for each exercise: reps, seconds held, minutes
 * or metres. The value is always stored in workout_sets.reps (and repMin/repMax
 * in plans); this module is the one place that decides how it reads.
 */
import type { Exercise, ExerciseMeasure, PlannedExercise, TrainingPlan } from "@/lib/types";
import { EXERCISE_MAP } from "./exercises";

type MeasureSource = Pick<Exercise, "measure" | "perSide" | "legacyRepsBelow"> | undefined;

export interface MeasureInfo {
  /** Short unit after a number: "reps", "s", "min", "m". */
  unit: string;
  /** Field label: "Reps", "Seconds". */
  label: string;
  /** Lower-case word for sentences: "reps", "seconds". */
  word: string;
  /** Stepper placeholder. */
  placeholder: string;
  /** Highest value the plan editor accepts. */
  planMax: number;
  /** Highest value the logger accepts. */
  logMax: number;
}

/**
 * Highest value one set can store. The database's workout_sets_reps_check
 * constraint accepts 0–1000 in workout_sets.reps, whatever it counts
 * (migration 20261227000006), so no limit in the app may go above this.
 */
export const SET_VALUE_MAX = 1000;

/** Most reps one set can log: more than 100 is a typo, not a set. */
export const REPS_MAX = 100;

export const MEASURES: Record<ExerciseMeasure, MeasureInfo> = {
  reps: { unit: "reps", label: "Reps", word: "reps", placeholder: "Reps", planMax: 50, logMax: REPS_MAX },
  // Up to 15 minutes of holding.
  seconds: { unit: "s", label: "Seconds", word: "seconds", placeholder: "Sec", planMax: 600, logMax: 900 },
  // Up to 10 hours, matching the longest workout the app records.
  minutes: { unit: "min", label: "Minutes", word: "minutes", placeholder: "Min", planMax: 300, logMax: 600 },
  // Up to a kilometre of carrying.
  metres: {
    unit: "m",
    label: "Metres",
    word: "metres",
    placeholder: "Metres",
    planMax: 500,
    logMax: SET_VALUE_MAX,
  },
};

/** Highest value that can be logged for this set of this exercise. */
export function setValueMax(exercise: MeasureSource, value: number | null = null): number {
  return MEASURES[setMeasure(exercise, value)].logMax;
}

/** The exercise's measure; reps when the library doesn't say otherwise. */
export function measureOf(exercise: MeasureSource): ExerciseMeasure {
  return exercise?.measure ?? "reps";
}

export function measureInfo(exercise: MeasureSource): MeasureInfo {
  return MEASURES[measureOf(exercise)];
}

/**
 * The measure of one logged value. Sets logged before an exercise became a
 * hold (a stretch done for 8 reps) keep reading as reps rather than turning
 * into 8 seconds.
 */
export function setMeasure(exercise: MeasureSource, value: number | null): ExerciseMeasure {
  const m = measureOf(exercise);
  if (exercise?.legacyRepsBelow && value !== null && value > 0 && value < exercise.legacyRepsBelow)
    return "reps";
  return m;
}

/** 30 → "30 s", 12 → "12 reps", 40 → "40 m", 20 → "20 min". */
export function formatAmount(value: number, measure: ExerciseMeasure): string {
  return `${value} ${MEASURES[measure].unit}`;
}

/** " per side" for one-side-at-a-time exercises, else "". */
export function perSideSuffix(exercise: MeasureSource): string {
  return exercise?.perSide ? " per side" : "";
}

/** The prescription a held stretch gets: 2 × 30 s per side. */
export const STRETCH_HOLD = { sets: 2, repMin: 30, repMax: 30, restSeconds: 30 } as const;

/**
 * Older plans gave the held stretches 6–10 reps. Shows such a prescription as
 * the hold it should be, without changing what's stored until the plan is
 * next saved.
 */
export function normalizePlanned(planned: PlannedExercise): PlannedExercise {
  const ex = EXERCISE_MAP[planned.exerciseId];
  if (!ex?.legacyRepsBelow || planned.repMax >= ex.legacyRepsBelow) return planned;
  const next: PlannedExercise = { ...planned, ...STRETCH_HOLD };
  // The old note talked about reps, which no longer fits a hold.
  delete next.note;
  return next;
}

/** normalizePlanned across a whole plan; returns the same object when nothing changes. */
export function normalizePlan(plan: TrainingPlan): TrainingPlan {
  if (!plan || !Array.isArray(plan.days)) return plan;
  let changed = false;
  const days = plan.days.map((day) => {
    if (!Array.isArray(day.exercises)) return day;
    const exercises = day.exercises.map((pe) => {
      const next = normalizePlanned(pe);
      if (next !== pe) changed = true;
      return next;
    });
    return exercises.some((pe, i) => pe !== day.exercises[i]) ? { ...day, exercises } : day;
  });
  return changed ? { ...plan, days } : plan;
}

/**
 * For a data export: what the reps value means for every exercise in it that
 * isn't counted in reps, so the file reads correctly on its own. Sets logged
 * as reps before an exercise became a hold are listed by id.
 */
export function exportMeasures(
  sessions: { sets: { id: string; exerciseId: string; reps: number | null }[] }[],
): {
  note: string;
  exercises: Record<string, { measure: ExerciseMeasure; perSide: boolean }>;
  setsCountedInReps: string[];
} {
  const exercises: Record<string, { measure: ExerciseMeasure; perSide: boolean }> = {};
  const setsCountedInReps: string[] = [];
  for (const s of sessions) {
    for (const set of s.sets) {
      const ex = EXERCISE_MAP[set.exerciseId];
      const m = measureOf(ex);
      if (m === "reps") continue;
      exercises[set.exerciseId] = { measure: m, perSide: ex?.perSide ?? false };
      if (setMeasure(ex, set.reps) === "reps") setsCountedInReps.push(set.id);
    }
  }
  return {
    note: "Each set's reps value counts reps, except for the exercises listed here, where it counts the measure shown (per side where marked).",
    exercises,
    setsCountedInReps,
  };
}

// ---------------------------------------------------------------------------
// Records
// ---------------------------------------------------------------------------

/** Mobility drills and cardio don't produce records. */
export function recordsApply(exerciseId: string): boolean {
  const ex = EXERCISE_MAP[exerciseId];
  return !ex || (ex.kind !== "mobility" && ex.kind !== "conditioning");
}

/** An estimated 1RM only makes sense when the number is reps (not metres carried). */
export function e1rmApplies(exerciseId: string): boolean {
  return recordsApply(exerciseId) && measureOf(EXERCISE_MAP[exerciseId]) === "reps";
}

/** "12 reps", "45 s", "40 m" for an unloaded record or a heaviest set's amount. */
export function recordAmount(exerciseId: string, value: number): string {
  return formatAmount(value, measureOf(EXERCISE_MAP[exerciseId]));
}

/** "Most reps", "Longest hold", "Longest carry", "Longest time". */
export function amountRecordLabel(exerciseId: string): string {
  switch (measureOf(EXERCISE_MAP[exerciseId])) {
    case "seconds":
      return "Longest hold";
    case "metres":
      return "Longest carry";
    case "minutes":
      return "Longest time";
    default:
      return "Most reps";
  }
}
