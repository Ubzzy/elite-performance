/**
 * Which side of the body diagram best shows an exercise.
 *
 * Pure helper (no React) so it can be unit tested. Muscles that are mostly
 * visible from the front count toward "front", posterior muscles toward
 * "back"; side delts show equally from both and count for neither.
 */
import type { MuscleGroup } from "@/lib/types";

export type BodyView = "front" | "back";

export const FRONT_MUSCLES: ReadonlySet<MuscleGroup> = new Set<MuscleGroup>([
  "chest",
  "upper_chest",
  "front_delts",
  "biceps",
  "forearms",
  "abs",
  "obliques",
  "quads",
  "adductors",
]);

export const BACK_MUSCLES: ReadonlySet<MuscleGroup> = new Set<MuscleGroup>([
  "rear_delts",
  "lats",
  "upper_back",
  "traps",
  "triceps",
  "lower_back",
  "hamstrings",
  "glutes",
  "calves",
  "abductors",
]);

/**
 * "front" when at least as many primary muscles face forward as backward
 * (ties and side-only exercises such as lateral raises show the front),
 * otherwise "back".
 */
export function preferredView(primary: readonly MuscleGroup[]): BodyView {
  let front = 0;
  let back = 0;
  for (const m of primary) {
    if (FRONT_MUSCLES.has(m)) front += 1;
    else if (BACK_MUSCLES.has(m)) back += 1;
  }
  return back > front ? "back" : "front";
}
