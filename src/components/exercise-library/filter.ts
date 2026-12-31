/**
 * Pure filtering helpers for the exercise library (no React), so the search
 * and chip logic can be unit tested.
 */
import { isExerciseAllowed, type AvailabilityOptions } from "@/lib/domain/training";
import { EQUIPMENT_LABELS, MUSCLE_LABELS, WEEK_ORDER } from "@/lib/training/labels";
import type { Equipment, Exercise, MuscleGroup, TrainingPlan, Weekday } from "@/lib/types";

export type Difficulty = NonNullable<Exercise["difficulty"]>;

export const DIFFICULTIES: readonly Difficulty[] = ["beginner", "intermediate", "advanced"];

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

/** Muscle filter chips, grouped by body region. */
export const MUSCLE_FILTER_GROUPS: { label: string; muscles: MuscleGroup[] }[] = [
  {
    label: "Chest & shoulders",
    muscles: ["chest", "upper_chest", "front_delts", "side_delts", "rear_delts"],
  },
  { label: "Back", muscles: ["lats", "upper_back", "traps", "lower_back"] },
  { label: "Arms", muscles: ["biceps", "triceps", "forearms"] },
  { label: "Core", muscles: ["abs", "obliques"] },
  { label: "Legs", muscles: ["quads", "hamstrings", "glutes", "calves", "abductors", "adductors"] },
];

export interface LibraryFilters {
  query: string;
  /** Matches when the exercise works any selected muscle (primary or secondary). */
  muscles: MuscleGroup[];
  /** Matches when the exercise uses any selected equipment item. */
  equipment: Equipment[];
  difficulty: Difficulty[];
  /** Only exercises allowed by the profile's equipment and movement preferences. */
  fitsMine: boolean;
}

export const DEFAULT_FILTERS: LibraryFilters = {
  query: "",
  muscles: [],
  equipment: [],
  difficulty: [],
  fitsMine: true,
};

/** True when anything differs from the defaults (used for "Clear filters"). */
export function hasActiveFilters(f: LibraryFilters): boolean {
  return (
    f.query.trim() !== "" ||
    f.muscles.length > 0 ||
    f.equipment.length > 0 ||
    f.difficulty.length > 0 ||
    f.fitsMine !== DEFAULT_FILTERS.fitsMine
  );
}

/** Adds the value when missing, removes it when present (immutable). */
export function toggle<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ");
}

/** Equipment shown for an exercise: an empty list means bodyweight only. */
export function displayEquipment(e: Exercise): Equipment[] {
  return e.equipment.length > 0 ? e.equipment : ["bodyweight"];
}

export function usesEquipment(e: Exercise, item: Equipment): boolean {
  return displayEquipment(e).includes(item);
}

function searchText(e: Exercise): string {
  return normalize(
    [
      e.name,
      ...(e.aliases ?? []),
      ...e.primaryMuscles.map((m) => MUSCLE_LABELS[m]),
      ...e.secondaryMuscles.map((m) => MUSCLE_LABELS[m]),
      ...displayEquipment(e).map((q) => EQUIPMENT_LABELS[q]),
      e.pattern.replace(/_/g, " "),
      e.kind,
    ].join(" "),
  );
}

/**
 * Whether an exercise passes every active filter. `availability` is null
 * when there is no profile; the "fits my equipment" filter is then ignored.
 */
export function matchesFilters(
  e: Exercise,
  f: LibraryFilters,
  availability: AvailabilityOptions | null,
): boolean {
  if (
    f.muscles.length > 0 &&
    !f.muscles.some((m) => e.primaryMuscles.includes(m) || e.secondaryMuscles.includes(m))
  )
    return false;
  if (f.equipment.length > 0 && !f.equipment.some((q) => usesEquipment(e, q))) return false;
  if (f.difficulty.length > 0 && (!e.difficulty || !f.difficulty.includes(e.difficulty))) return false;
  if (f.fitsMine && availability && !isExerciseAllowed(e, availability)) return false;
  const terms = normalize(f.query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const hay = searchText(e);
  return terms.every((t) => hay.includes(t));
}

/**
 * Filtered exercises sorted by name. With a muscle filter, exercises that
 * train a selected muscle as a primary mover come first.
 */
export function filterExercises(
  list: readonly Exercise[],
  f: LibraryFilters,
  availability: AvailabilityOptions | null,
): Exercise[] {
  const primaryRank = (e: Exercise) =>
    f.muscles.length > 0 && f.muscles.some((m) => e.primaryMuscles.includes(m)) ? 0 : 1;
  return list
    .filter((e) => matchesFilters(e, f, availability))
    .sort((a, b) => primaryRank(a) - primaryRank(b) || a.name.localeCompare(b.name));
}

export interface PlanAppearance {
  dayKey: string;
  title: string;
  weekday: Weekday;
}

/**
 * Where each exercise appears in a plan, Monday-first. The map's insertion
 * order is plan order (the first day and position an exercise appears in).
 */
export function planUsage(plan: TrainingPlan | null | undefined): Map<string, PlanAppearance[]> {
  const usage = new Map<string, PlanAppearance[]>();
  if (!plan) return usage;
  const days = WEEK_ORDER.flatMap((wd) => plan.days.filter((d) => d.weekday === wd));
  for (const day of days) {
    for (const planned of day.exercises) {
      const list = usage.get(planned.exerciseId) ?? [];
      if (!list.some((a) => a.dayKey === day.key)) {
        list.push({ dayKey: day.key, title: day.title, weekday: day.weekday });
      }
      usage.set(planned.exerciseId, list);
    }
  }
  return usage;
}
