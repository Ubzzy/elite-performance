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

/**
 * Muscle groups whose weekly sets the generator keeps inside
 * VOLUME_LANDMARKS for the user's experience.
 *
 * The published weekly-set ranges are measured per whole muscle (for example
 * the pectorals or the quadriceps), while the library tracks a few muscles in
 * finer regions: chest / upper chest are both the pectorals, and lats / upper
 * back are both "the back". Requiring the full range for each region on its
 * own would ask for roughly double the evidence-based dose, so those regions
 * are pooled here. Side delts stay separate because pressing barely trains
 * them, so they need their own direct work.
 *
 * Left out on purpose:
 * - front delts, calves, traps, forearms and the other SMALL_MUSCLES, which
 *   have their own, lower minimum and get most of their work indirectly;
 * - rear delts, which every row and pull trains heavily, and abs, which
 *   squats, hinges and carries train isometrically; neither has a separate,
 *   well-established weekly-set range, so the generator only makes sure they
 *   are trained (see MAJOR_MUSCLES) rather than holding them to the range.
 */
export const TARGET_GROUPS = {
  chest: ["chest", "upper_chest"],
  back: ["lats", "upper_back"],
  side_delts: ["side_delts"],
  biceps: ["biceps"],
  triceps: ["triceps"],
  quads: ["quads"],
  hamstrings: ["hamstrings"],
  glutes: ["glutes"],
} as const satisfies Record<string, readonly MuscleGroup[]>;

export type TargetGroup = keyof typeof TARGET_GROUPS;
export const TARGET_GROUP_KEYS = Object.keys(TARGET_GROUPS) as TargetGroup[];
export type GroupVolume = Record<TargetGroup, number>;

export function countsAsVolume(exercise: Exercise): boolean {
  return exercise.kind !== "conditioning" && exercise.kind !== "mobility";
}

/**
 * Credit one set of `exercise` gives a pooled group, with the same weighting
 * as single muscles: 1 when any muscle of the group is a primary mover, 0.5
 * when one is only a secondary mover, 0 otherwise. A set is counted once per
 * group, so a bench press set is one chest set, not 1.5.
 */
export function groupCredit(exercise: Exercise, group: TargetGroup): number {
  if (!countsAsVolume(exercise)) return 0;
  const members: readonly MuscleGroup[] = TARGET_GROUPS[group];
  if (exercise.primaryMuscles.some((m) => members.includes(m))) return 1;
  if (exercise.secondaryMuscles.some((m) => members.includes(m))) return 0.5;
  return 0;
}

/** Adds `sets` of an exercise into a pooled-group tally (mutates `into`). */
export function addExerciseGroupVolume(into: GroupVolume, exercise: Exercise, sets: number): GroupVolume {
  if (sets <= 0) return into;
  for (const g of TARGET_GROUP_KEYS) into[g] += groupCredit(exercise, g) * sets;
  return into;
}

export function emptyGroupVolume(): GroupVolume {
  return Object.fromEntries(TARGET_GROUP_KEYS.map((g) => [g, 0])) as GroupVolume;
}

/** Weekly working sets per pooled group prescribed by a plan (training days only). */
export function groupVolumeFromPlan(plan: Pick<TrainingPlan, "days">): GroupVolume {
  const v = emptyGroupVolume();
  for (const day of plan.days) {
    if (day.kind !== "training") continue;
    for (const pe of day.exercises) {
      const exercise = EXERCISE_MAP[pe.exerciseId];
      if (exercise) addExerciseGroupVolume(v, exercise, pe.sets);
    }
  }
  return v;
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
