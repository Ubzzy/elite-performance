/**
 * Weekly training-volume accounting.
 *
 * Volume = hard working sets per muscle. A set counts 1 for each primary
 * muscle of the exercise and 0.5 for each secondary muscle. Conditioning and
 * mobility work are not counted as hypertrophy volume.
 *
 * The landmarks below are coaching heuristics drawn from common
 * evidence-informed ranges (roughly 10–20 weekly sets for trained lifters),
 * not hard physiological limits.
 */
import { MUSCLE_GROUPS } from "@/lib/types";
import type { Exercise, Experience, MuscleGroup, TrainingPlan, WorkoutSet } from "@/lib/types";
import { EXERCISE_MAP } from "./exercises";

export type MuscleVolume = Partial<Record<MuscleGroup, number>>;

/** Typical weekly working-set range per major muscle, by experience. */
export const VOLUME_LANDMARKS: Record<Experience, { min: number; max: number }> = {
  beginner: { min: 6, max: 12 },
  intermediate: { min: 10, max: 18 },
  advanced: { min: 12, max: 20 },
};

/** Absolute ceiling the generator never exceeds for any muscle. */
export const MAX_WEEKLY_SETS = 22;

/**
 * Smaller muscles get plenty of indirect work from compound lifts and carries
 * and recover quickly, so their "low" threshold is lower. Their maximum stays
 * the same as for major muscles. Front delts are included because every
 * pressing movement trains them heavily, so they rarely need direct work.
 */
export const SMALL_MUSCLES: readonly MuscleGroup[] = [
  "front_delts",
  "forearms",
  "abductors",
  "adductors",
  "traps",
  "obliques",
  "lower_back",
  "calves",
];

export const SMALL_MUSCLE_MIN: Record<Experience, number> = {
  beginner: 2,
  intermediate: 4,
  advanced: 6,
};

/** Muscles that a balanced 3+ day plan should always train directly or indirectly. */
export const MAJOR_MUSCLES: readonly MuscleGroup[] = [
  "chest",
  "upper_chest",
  "front_delts",
  "side_delts",
  "rear_delts",
  "lats",
  "upper_back",
  "biceps",
  "triceps",
  "abs",
  "quads",
  "hamstrings",
  "glutes",
  "calves",
];

export function countsAsVolume(exercise: Exercise): boolean {
  return exercise.kind !== "conditioning" && exercise.kind !== "mobility";
}

/** Adds `sets` of an exercise into a volume tally (mutates `into`). */
export function addExerciseVolume(into: MuscleVolume, exercise: Exercise, sets: number): MuscleVolume {
  if (!countsAsVolume(exercise) || sets <= 0) return into;
  for (const m of exercise.primaryMuscles) into[m] = (into[m] ?? 0) + sets;
  for (const m of exercise.secondaryMuscles) into[m] = (into[m] ?? 0) + sets * 0.5;
  return into;
}

function tidy(v: MuscleVolume): MuscleVolume {
  const out: MuscleVolume = {};
  for (const m of MUSCLE_GROUPS) {
    const value = v[m];
    if (value && value > 0) out[m] = Math.round(value * 2) / 2;
  }
  return out;
}

/** Weekly working sets per muscle prescribed by a plan (training days only). */
export function volumeFromPlan(plan: Pick<TrainingPlan, "days">): MuscleVolume {
  const v: MuscleVolume = {};
  for (const day of plan.days) {
    if (day.kind !== "training") continue;
    for (const pe of day.exercises) {
      const exercise = EXERCISE_MAP[pe.exerciseId];
      if (exercise) addExerciseVolume(v, exercise, pe.sets);
    }
  }
  return tidy(v);
}

/** Working sets per muscle actually performed: completed, non-warm-up sets only. */
export function volumeFromSets(sets: WorkoutSet[]): MuscleVolume {
  const v: MuscleVolume = {};
  for (const s of sets) {
    if (!s.completed || s.isWarmup) continue;
    const exercise = EXERCISE_MAP[s.exerciseId];
    if (exercise) addExerciseVolume(v, exercise, 1);
  }
  return tidy(v);
}

export function volumeTargetFor(muscle: MuscleGroup, experience: Experience): { min: number; max: number } {
  const base = VOLUME_LANDMARKS[experience];
  return SMALL_MUSCLES.includes(muscle) ? { min: SMALL_MUSCLE_MIN[experience], max: base.max } : base;
}

export type CoverageStatus = "low" | "ok" | "high";

export interface CoverageRow {
  muscle: MuscleGroup;
  sets: number;
  status: CoverageStatus;
}

/** Status of every muscle group against the experience-based landmarks. */
export function coverageReport(volume: MuscleVolume, experience: Experience): CoverageRow[] {
  return MUSCLE_GROUPS.map((muscle) => {
    const sets = volume[muscle] ?? 0;
    const { min, max } = volumeTargetFor(muscle, experience);
    const status: CoverageStatus = sets < min ? "low" : sets > max ? "high" : "ok";
    return { muscle, sets, status };
  });
}
