/** Human-readable labels for training enums (display only). */
import type { Equipment, Exercise, Limitation, MuscleGroup, PlanDayKind, Weekday } from "@/lib/types";

export const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  chest: "Chest",
  upper_chest: "Upper chest",
  front_delts: "Front delts",
  side_delts: "Side delts",
  rear_delts: "Rear delts",
  lats: "Lats",
  upper_back: "Upper back",
  traps: "Traps",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Forearms",
  abs: "Abs",
  obliques: "Obliques",
  lower_back: "Lower back",
  quads: "Quads",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
  calves: "Calves",
  abductors: "Abductors",
  adductors: "Adductors",
};

export function muscleLabel(m: MuscleGroup): string {
  return MUSCLE_LABELS[m] ?? m;
}

/** Body regions used to group the coverage chart and library filters. */
export const MUSCLE_REGIONS: { region: string; muscles: MuscleGroup[] }[] = [
  { region: "Chest", muscles: ["chest", "upper_chest"] },
  { region: "Shoulders", muscles: ["front_delts", "side_delts", "rear_delts"] },
  { region: "Back", muscles: ["lats", "upper_back", "traps", "lower_back"] },
  { region: "Arms", muscles: ["biceps", "triceps", "forearms"] },
  { region: "Core", muscles: ["abs", "obliques"] },
  { region: "Legs", muscles: ["quads", "hamstrings", "glutes", "calves", "abductors", "adductors"] },
];

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: "Barbell",
  dumbbell: "Dumbbells",
  cable: "Cable",
  machine: "Machine",
  bodyweight: "Bodyweight",
  pullup_bar: "Pull-up bar",
  bench: "Bench",
  kettlebell: "Kettlebell",
  bands: "Bands",
};

export function equipmentLabel(e: Equipment): string {
  return EQUIPMENT_LABELS[e] ?? e;
}

/** Plain-language reason an exercise is flagged for a limitation. */
export const LIMITATION_TEXT: Record<Limitation, { label: string; explain: string }> = {
  avoid_overhead_pressing: {
    label: "Overhead pressing",
    explain: "Presses weight overhead, so it is skipped if you'd rather avoid overhead pressing.",
  },
  avoid_heavy_spinal_loading: {
    label: "Heavy spinal loading",
    explain:
      "Loads the spine heavily (bar on the back or a heavy hinge), so it is skipped if you'd rather avoid that.",
  },
  avoid_deep_knee_flexion: {
    label: "Deep knee bend",
    explain: "Takes the knees into a deep bend, so it is skipped if deep knee bending bothers you.",
  },
  avoid_jumping: {
    label: "Jumping",
    explain: "Involves jumping or hard landings, so it is skipped if you'd rather avoid impact.",
  },
  wrist_sensitive: {
    label: "Sensitive wrists",
    explain: "Puts noticeable load through the wrists, so it is skipped if your wrists are sensitive.",
  },
  shoulder_sensitive: {
    label: "Sensitive shoulders",
    explain: "Puts the shoulder in a demanding position, so it is skipped if your shoulders are sensitive.",
  },
};

export const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function weekdayLabel(d: Weekday, style: "long" | "short" = "long"): string {
  return (style === "long" ? WEEKDAY_LONG : WEEKDAY_SHORT)[d] ?? "";
}

/** Monday-first order for the weekly view. */
export const WEEK_ORDER: Weekday[] = [1, 2, 3, 4, 5, 6, 0];

export const DAY_KIND_LABELS: Record<PlanDayKind, string> = {
  training: "Training",
  active_recovery: "Active recovery",
  rest: "Rest",
};

export const EXERCISE_KIND_LABELS: Record<Exercise["kind"], string> = {
  compound: "Compound",
  isolation: "Isolation",
  core: "Core",
  conditioning: "Conditioning",
  mobility: "Mobility",
};

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Dec 20" in local time (no locale data needed). Empty for an invalid date. */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`;
}
