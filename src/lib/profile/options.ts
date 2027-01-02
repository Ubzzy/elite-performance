/**
 * Plain-language labels and presets for the profile form (onboarding and
 * settings). Pure data, no React, so it is safe to import anywhere.
 */
import {
  EQUIPMENT,
  type ActivityLevel,
  type Allergen,
  type DashboardModule,
  type DietPreference,
  type Equipment,
  type Experience,
  type Goal,
  type Limitation,
  type Sex,
  type Weekday,
} from "@/lib/types";

export interface Choice<T extends string> {
  value: T;
  label: string;
  description?: string;
}

export const GOAL_OPTIONS: Choice<Goal>[] = [
  { value: "fat_loss", label: "Lose fat", description: "Keep strength while bringing body fat down." },
  { value: "muscle_gain", label: "Build muscle", description: "Add size with a small calorie surplus." },
  {
    value: "recomposition",
    label: "Recomposition",
    description: "Build muscle and lose fat slowly at the same time.",
  },
  {
    value: "strength",
    label: "Get stronger",
    description: "Lift heavier on the main lifts with lower reps and longer rests.",
  },
  { value: "performance", label: "Performance", description: "Get stronger and fitter; looks come second." },
  {
    value: "general_fitness",
    label: "General fitness",
    description: "Feel fitter and healthier with balanced, moderate training.",
  },
];

/** Short goal names for headings and summaries. */
export const GOAL_LABELS: Record<Goal, string> = {
  fat_loss: "Lose fat",
  muscle_gain: "Build muscle",
  recomposition: "Recomposition",
  strength: "Get stronger",
  performance: "Performance",
  general_fitness: "General fitness",
};

export const EXPERIENCE_OPTIONS: Choice<Experience>[] = [
  { value: "beginner", label: "Beginner", description: "Under a year of consistent lifting." },
  { value: "intermediate", label: "Intermediate", description: "1–3 years; you know the main lifts." },
  { value: "advanced", label: "Advanced", description: "3+ years of structured training." },
];

/** Display order Monday → Sunday; values match Date.getDay(). */
export const WEEKDAY_OPTIONS: { value: Weekday; short: string; long: string }[] = [
  { value: 1, short: "Mon", long: "Monday" },
  { value: 2, short: "Tue", long: "Tuesday" },
  { value: 3, short: "Wed", long: "Wednesday" },
  { value: 4, short: "Thu", long: "Thursday" },
  { value: 5, short: "Fri", long: "Friday" },
  { value: 6, short: "Sat", long: "Saturday" },
  { value: 0, short: "Sun", long: "Sunday" },
];

export const SESSION_PRESETS = [45, 60, 75, 90] as const;

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: "Barbell & plates",
  dumbbell: "Dumbbells",
  cable: "Cable station",
  machine: "Machines",
  bodyweight: "Bodyweight",
  pullup_bar: "Pull-up bar",
  bench: "Bench",
  kettlebell: "Kettlebells",
  bands: "Resistance bands",
};

export interface EquipmentPreset {
  id: "full_gym" | "home_dumbbells" | "bodyweight";
  label: string;
  description: string;
  equipment: Equipment[];
}

export const EQUIPMENT_PRESETS: EquipmentPreset[] = [
  {
    id: "full_gym",
    label: "Full gym",
    description: "Barbells, dumbbells, cables and machines.",
    equipment: [...EQUIPMENT],
  },
  {
    id: "home_dumbbells",
    label: "Home dumbbells",
    description: "Dumbbells and a bench.",
    equipment: ["dumbbell", "bench", "bodyweight"],
  },
  {
    id: "bodyweight",
    label: "Bodyweight only",
    description: "No equipment needed.",
    equipment: ["bodyweight"],
  },
];

export const LIMITATION_OPTIONS: Choice<Limitation>[] = [
  { value: "avoid_overhead_pressing", label: "Pressing overhead" },
  {
    value: "avoid_heavy_spinal_loading",
    label: "Heavy loads on the back",
    description: "e.g. heavy back squats and deadlifts",
  },
  { value: "avoid_deep_knee_flexion", label: "Deep knee bending", description: "e.g. deep squats, lunges" },
  { value: "avoid_jumping", label: "Jumping and impact" },
  { value: "wrist_sensitive", label: "Weight on the wrists", description: "e.g. push-ups, front rack" },
  { value: "shoulder_sensitive", label: "Shoulder-heavy movements", description: "e.g. dips, upright rows" },
];

export const SEX_OPTIONS: Choice<Sex>[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "unspecified", label: "Prefer not to say" },
];

export const ACTIVITY_OPTIONS: Choice<ActivityLevel>[] = [
  { value: "sedentary", label: "Mostly sitting", description: "Desk job, little walking outside training." },
  { value: "light", label: "Lightly active", description: "Some walking most days." },
  { value: "moderate", label: "Moderately active", description: "On your feet a good part of the day." },
  { value: "very_active", label: "Very active", description: "Physical job or lots of daily movement." },
];

export const DIET_LABELS: Record<DietPreference, string> = {
  omnivore: "No restrictions",
  vegetarian: "Vegetarian",
  vegan: "Vegan",
  pescatarian: "Pescatarian",
  halal: "Halal",
  dairy_free: "Dairy-free",
  gluten_free: "Gluten-free",
};

export const ALLERGEN_LABELS: Record<Allergen, string> = {
  nuts: "Tree nuts",
  peanuts: "Peanuts",
  dairy: "Dairy",
  eggs: "Eggs",
  gluten: "Gluten",
  soy: "Soy",
  fish: "Fish",
  shellfish: "Shellfish",
};

export const MODULE_LABELS: Record<DashboardModule, { label: string; description: string }> = {
  today_workout: { label: "Today's workout", description: "The session planned for today." },
  readiness: { label: "Readiness", description: "Your recovery check-in and training advice." },
  weekly_summary: {
    label: "This week",
    description: "Sessions and working sets this week, with a link to the weekly review.",
  },
  muscle_map: { label: "Muscle map", description: "Which muscles you trained this week." },
  nutrition: { label: "Nutrition", description: "Calories and protein so far today." },
  hydration_supplements: { label: "Hydration & supplements", description: "Water and daily supplements." },
  strength: {
    label: "Records",
    description: "Notable personal records this week (hidden when there are none).",
  },
  trend: { label: "Body-weight trend", description: "Your smoothed weight trend." },
  insight: { label: "Coach insight", description: "One useful note from your data." },
};

/** Weekday name for summaries, e.g. "Mon". */
export function weekdayShort(day: Weekday): string {
  return WEEKDAY_OPTIONS.find((d) => d.value === day)?.short ?? "";
}

/** Sort weekdays Monday-first for display. */
export function sortWeekdays(days: readonly Weekday[]): Weekday[] {
  const order = (d: Weekday) => (d === 0 ? 7 : d);
  return [...days].sort((a, b) => order(a) - order(b));
}

/** Which preset (if any) matches the equipment list exactly. */
export function matchingPreset(equipment: readonly Equipment[]): EquipmentPreset["id"] | null {
  const set = new Set(equipment);
  const preset = EQUIPMENT_PRESETS.find(
    (p) => p.equipment.length === set.size && p.equipment.every((e) => set.has(e)),
  );
  return preset?.id ?? null;
}
