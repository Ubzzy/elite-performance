/**
 * Exercise availability and substitution helpers.
 *
 * An exercise is available when every equipment item it needs is in the
 * user's list (the "bodyweight" item is always available) and none of its
 * `avoidWith` tags match the user's flagged limitations.
 */
import type { Equipment, Exercise, Limitation } from "@/lib/types";
import { EXERCISES, EXERCISE_MAP } from "./exercises";

export interface AvailabilityOptions {
  equipment: Equipment[];
  limitations: Limitation[];
}

export function hasEquipmentFor(exercise: Exercise, equipment: Equipment[]): boolean {
  return exercise.equipment.every((item) => item === "bodyweight" || equipment.includes(item));
}

export function conflictsWithLimitations(exercise: Exercise, limitations: Limitation[]): boolean {
  return exercise.avoidWith.some((tag) => limitations.includes(tag));
}

export function isExerciseAllowed(exercise: Exercise, opts: AvailabilityOptions): boolean {
  return hasEquipmentFor(exercise, opts.equipment) && !conflictsWithLimitations(exercise, opts.limitations);
}

/**
 * Allowed alternatives for an exercise: its curated substitutes first (in
 * their listed order), then other library exercises that share a primary
 * muscle and the same movement pattern (exercises whose first primary muscle
 * matches come before looser matches). Never returns the exercise itself.
 */
export function substitutesFor(
  exerciseId: string,
  opts: AvailabilityOptions & { limit?: number },
): Exercise[] {
  const original = EXERCISE_MAP[exerciseId];
  if (!original) return [];
  const limit = opts.limit ?? 5;
  if (limit <= 0) return [];

  const out: Exercise[] = [];
  const seen = new Set<string>([original.id]);
  const push = (candidate: Exercise | undefined) => {
    if (!candidate || seen.has(candidate.id)) return;
    seen.add(candidate.id);
    if (isExerciseAllowed(candidate, opts)) out.push(candidate);
  };

  for (const id of original.substitutes) push(EXERCISE_MAP[id]);

  const samePattern = EXERCISES.filter(
    (e) =>
      e.pattern === original.pattern && e.primaryMuscles.some((m) => original.primaryMuscles.includes(m)),
  );
  const leadMuscle = original.primaryMuscles[0];
  const exactLead = samePattern.filter((e) => e.primaryMuscles[0] === leadMuscle);
  const looser = samePattern.filter((e) => e.primaryMuscles[0] !== leadMuscle);
  for (const e of [...exactLead, ...looser]) push(e);

  return out.slice(0, limit);
}
