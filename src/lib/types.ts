/**
 * Shared domain types for ELITE PERFORMANCE.
 *
 * This file is the single source of truth for the shapes that move between
 * the UI, the pure domain logic (src/lib/domain), and the persistence
 * adapters (src/lib/data). Database columns use snake_case; these types use
 * camelCase and the Supabase adapter maps between them.
 *
 * Units: all stored values are metric (kg, cm, ml). Unit conversion for
 * display happens in src/lib/domain/units.ts.
 */

// ---------------------------------------------------------------------------
// Primitive enums
// ---------------------------------------------------------------------------

export const MUSCLE_GROUPS = [
  "chest",
  "upper_chest",
  "front_delts",
  "side_delts",
  "rear_delts",
  "lats",
  "upper_back",
  "traps",
  "biceps",
  "triceps",
  "forearms",
  "abs",
  "obliques",
  "lower_back",
  "quads",
  "hamstrings",
  "glutes",
  "calves",
  "abductors",
  "adductors",
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const EQUIPMENT = [
  "barbell",
  "dumbbell",
  "cable",
  "machine",
  "bodyweight",
  "pullup_bar",
  "bench",
  "kettlebell",
  "bands",
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

/**
 * Movement limitations the user can flag in onboarding. Exercises carry the
 * matching tags so the program generator can exclude or substitute them.
 * These are preferences ("movements to avoid"), not medical diagnoses.
 */
export const LIMITATIONS = [
  "avoid_overhead_pressing",
  "avoid_heavy_spinal_loading",
  "avoid_deep_knee_flexion",
  "avoid_jumping",
  "wrist_sensitive",
  "shoulder_sensitive",
] as const;
export type Limitation = (typeof LIMITATIONS)[number];

export type Sex = "male" | "female" | "unspecified";
export type Experience = "beginner" | "intermediate" | "advanced";
export type Goal =
  "fat_loss" | "muscle_gain" | "recomposition" | "strength" | "performance" | "general_fitness";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "very_active";
export type UnitSystem = "metric" | "imperial";
/** 0 = Sunday ... 6 = Saturday (matches Date.getDay()). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const DIET_PREFERENCES = [
  "omnivore",
  "vegetarian",
  "vegan",
  "pescatarian",
  "halal",
  "dairy_free",
  "gluten_free",
] as const;
export type DietPreference = (typeof DIET_PREFERENCES)[number];

export const ALLERGENS = ["nuts", "peanuts", "dairy", "eggs", "gluten", "soy", "fish", "shellfish"] as const;
export type Allergen = (typeof ALLERGENS)[number];

/** Dashboard modules in their default order: today's actions first, then progress. */
export const DASHBOARD_MODULES = [
  "today_workout",
  "readiness",
  "nutrition",
  "weekly_summary",
  "strength",
  "insight",
  "muscle_map",
  "trend",
  "hydration_supplements",
] as const;
export type DashboardModule = (typeof DASHBOARD_MODULES)[number];

/**
 * Modules a stock dashboard keeps hidden, so it answers "what do I do today
 * and how am I doing" without everything at once. They stay available in
 * Customize, and the muscle map is part of the weekly review.
 */
export const DEFAULT_HIDDEN_MODULES: readonly DashboardModule[] = [
  "muscle_map",
  "trend",
  "hydration_supplements",
];

/**
 * Hidden sets that earlier versions stored for a dashboard nobody had
 * customised. A profile whose saved layout is one of these (and has no saved
 * order) still has the stock dashboard and gets the current default.
 */
const STOCK_HIDDEN_SETS: readonly (readonly string[])[] = [
  [],
  ["hydration_supplements", "strength", "trend"],
  DEFAULT_HIDDEN_MODULES,
];

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}

/** True when the user has never saved a dashboard choice (nothing hidden, no saved order). */
export function hasDefaultDashboard(profile: {
  hiddenModules?: readonly string[] | null;
  dashboardOrder?: readonly string[] | null;
}): boolean {
  return (profile.hiddenModules ?? []).length === 0 && (profile.dashboardOrder ?? []).length === 0;
}

/**
 * True when the dashboard has never been customised: no saved order (the
 * Customize dialog always saves one) and a hidden set that some version used
 * as its default. Such dashboards follow the current default layout.
 */
export function usesStockDashboard(profile: {
  hiddenModules?: readonly string[] | null;
  dashboardOrder?: readonly string[] | null;
}): boolean {
  if ((profile.dashboardOrder ?? []).length > 0) return false;
  const hidden = profile.hiddenModules ?? [];
  return STOCK_HIDDEN_SETS.some((set) => sameSet(set, hidden));
}

/** The hidden modules that apply: the current default for a stock dashboard, otherwise the saved choice. */
export function effectiveHiddenModules(profile: {
  hiddenModules?: readonly string[] | null;
  dashboardOrder?: readonly string[] | null;
}): DashboardModule[] {
  if (usesStockDashboard(profile)) return [...DEFAULT_HIDDEN_MODULES];
  const known = new Set<string>(DASHBOARD_MODULES);
  return (profile.hiddenModules ?? []).filter((m): m is DashboardModule => known.has(m));
}

/**
 * Give a profile that is being set up for the first time the default hidden
 * modules, unless it already carries a dashboard choice. Returns a copy.
 */
export function withDefaultDashboard<
  T extends { hiddenModules: DashboardModule[]; dashboardOrder: DashboardModule[] },
>(input: T): T {
  if (!hasDefaultDashboard(input)) return input;
  return { ...input, hiddenModules: [...DEFAULT_HIDDEN_MODULES] };
}

/**
 * Resolve the dashboard's module order: the user's saved order first (unknown
 * ids dropped, duplicates removed), then any remaining modules in default order.
 */
export function orderDashboardModules(saved: readonly string[] | null | undefined): DashboardModule[] {
  const known = new Set<string>(DASHBOARD_MODULES);
  const out: DashboardModule[] = [];
  for (const id of saved ?? []) {
    if (known.has(id) && !out.includes(id as DashboardModule)) out.push(id as DashboardModule);
  }
  for (const id of DASHBOARD_MODULES) if (!out.includes(id)) out.push(id);
  return out;
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export interface NutritionOverrides {
  calories?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  fiberG?: number;
  waterMl?: number;
}

export interface Profile {
  id: string;
  displayName: string | null;
  /** Age in years. Optional; nutrition falls back to defaults when missing. */
  age: number | null;
  sex: Sex;
  heightCm: number | null;
  weightKg: number | null;
  bodyFatPct: number | null;
  experience: Experience;
  goal: Goal;
  trainingDays: Weekday[];
  sessionMinutes: number;
  equipment: Equipment[];
  limitations: Limitation[];
  limitationNotes: string | null;
  dietPreferences: DietPreference[];
  allergies: Allergen[];
  activityLevel: ActivityLevel;
  typicalSleepHours: number | null;
  units: UnitSystem;
  nutritionEnabled: boolean;
  nutritionOverrides: NutritionOverrides;
  /**
   * Muscle groups the user wants to emphasise. The plan generator gives them a
   * little extra weekly volume within safe limits; balance is still enforced.
   */
  priorityMuscles: MuscleGroup[];
  /** Dashboard modules the user has hidden. */
  hiddenModules: DashboardModule[];
  /**
   * Preferred dashboard order. Modules not listed keep their default position
   * after the listed ones (see orderDashboardModules), so new modules appear
   * automatically for existing users.
   */
  dashboardOrder: DashboardModule[];
  /** Explicit consent to send summarized app data to a third-party AI provider. */
  aiConsent: boolean;
  onboardingComplete: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ProfileInput = Omit<Profile, "id" | "createdAt" | "updatedAt">;

// ---------------------------------------------------------------------------
// Exercise library
// ---------------------------------------------------------------------------

export type MovementPattern =
  | "horizontal_push"
  | "vertical_push"
  | "horizontal_pull"
  | "vertical_pull"
  | "squat"
  | "hinge"
  | "lunge"
  | "isolation"
  | "core"
  | "carry"
  | "conditioning"
  | "mobility";

export interface Exercise {
  /** Stable slug, e.g. "barbell-bench-press". Stored in workout_sets.exercise_id. */
  id: string;
  name: string;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  /** All items are required (e.g. ["barbell", "bench"]). Empty = no equipment. */
  equipment: Equipment[];
  pattern: MovementPattern;
  kind: "compound" | "isolation" | "core" | "conditioning" | "mobility";
  /** 2–4 short technique cues, written for this project. */
  cues: string[];
  /** Limitations for which this exercise should be avoided. */
  avoidWith: Limitation[];
  /** Ordered list of substitute exercise ids, best first. */
  substitutes: string[];
  /** Suggested load increment in kg when progressing. */
  loadIncrementKg: number;
  /** Relative technical difficulty, for the library filter. */
  difficulty?: "beginner" | "intermediate" | "advanced";
  /** 1–3 common technique mistakes, written for this project. */
  commonMistakes?: string[];
  /** True when load is not tracked (bodyweight-only holds, mobility). */
  bodyweight?: boolean;
  /**
   * What one set's number counts. Stored in workout_sets.reps either way.
   * Defaults to "reps" when absent.
   */
  measure?: ExerciseMeasure;
  /** Done one side at a time; the prescribed number is per side. */
  perSide?: boolean;
  /**
   * Older plans and logs counted this exercise in reps. Plans at or below this
   * many are shown as the current hold, and logged values below it stay reps.
   */
  legacyRepsBelow?: number;
  /**
   * Dumbbell and kettlebell lifts: how many the logged weight is for. 2 when
   * each hand holds one: the weight is logged per dumbbell, and total weight
   * counts both. Records, 1RM, progression and plates stay per dumbbell.
   */
  loadCount?: 1 | 2;
  /** Other names people use for it, searched alongside the name. */
  aliases?: string[];
}

export type ExerciseMeasure = "reps" | "seconds" | "minutes" | "metres";

// ---------------------------------------------------------------------------
// Training plan (generated document, stored as JSON)
// ---------------------------------------------------------------------------

export interface PlannedExercise {
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  /** Target reps in reserve for working sets. */
  targetRir: number;
  restSeconds: number;
  /** Optional coaching note, e.g. "pause 1s on chest". */
  note?: string;
}

export type PlanDayKind = "training" | "active_recovery" | "rest";

export interface PlanDay {
  /** Stable key within a plan, e.g. "upper-a". */
  key: string;
  weekday: Weekday;
  kind: PlanDayKind;
  title: string;
  focus: string;
  warmup: string[];
  exercises: PlannedExercise[];
  /** Estimated session length in minutes. */
  estimatedMinutes: number;
}

export interface TrainingPlan {
  version: 1;
  name: string;
  splitName: string;
  rationale: string[];
  days: PlanDay[];
  /** Working sets per muscle per week (secondary muscles count 0.5). */
  weeklyVolume: Partial<Record<MuscleGroup, number>>;
  generatedAt: string;
}

/**
 * A change to one week's schedule after a missed workout. It never edits the
 * saved plan: it only says where this week's workouts moved to, and which
 * were skipped.
 */
export interface WeekChange {
  /** Monday of the week, as a local date (YYYY-MM-DD). */
  week: string;
  /** Plan day key → the local date it was moved to this week. */
  moved: Record<string, string>;
  /** Plan day keys skipped this week. */
  skipped: string[];
  /** When this week was last changed (ISO timestamp). */
  updatedAt: string;
}

export interface Program {
  id: string;
  userId: string;
  plan: TrainingPlan;
  /** This-week-only schedule changes (recent weeks only); the plan itself stays as saved. */
  weekChanges?: WeekChange[];
  isActive: boolean;
  /** Set while the user has paused the program (e.g. holiday, illness). */
  pausedAt: string | null;
  /** True once the user has hand-edited the generated plan. */
  customized: boolean;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Workout logging
// ---------------------------------------------------------------------------

export interface WorkoutSession {
  id: string;
  userId: string;
  programId: string | null;
  dayKey: string | null;
  title: string;
  startedAt: string;
  completedAt: string | null;
  notes: string | null;
  /** Per-exercise notes for this session, keyed by exercise id. */
  exerciseNotes: Record<string, string>;
}

export interface WorkoutSet {
  /** Client-generated UUID so saves are idempotent upserts (safe to retry offline). */
  id: string;
  sessionId: string;
  userId: string;
  exerciseId: string;
  /** Order of the exercise within the session (0-based). */
  exerciseOrder: number;
  setNumber: number;
  weightKg: number | null;
  reps: number | null;
  rir: number | null;
  completed: boolean;
  isWarmup: boolean;
  /** Original planned exercise id when the user substituted. */
  substitutedFrom: string | null;
  updatedAt: string;
}

export interface SessionWithSets {
  session: WorkoutSession;
  sets: WorkoutSet[];
}

// ---------------------------------------------------------------------------
// Body metrics & photos
// ---------------------------------------------------------------------------

export interface BodyMetric {
  id: string;
  userId: string;
  /** ISO date (YYYY-MM-DD). One row per user per date. */
  measuredOn: string;
  weightKg: number | null;
  waistCm: number | null;
  chestCm: number | null;
  shouldersCm: number | null;
  armCm: number | null;
  forearmCm: number | null;
  thighCm: number | null;
  calfCm: number | null;
  hipsCm: number | null;
  bodyFatPct: number | null;
}

export interface ProgressPhoto {
  id: string;
  userId: string;
  storagePath: string;
  takenOn: string;
  pose: "front" | "side" | "back" | "other";
  note: string | null;
}

// ---------------------------------------------------------------------------
// Nutrition
// ---------------------------------------------------------------------------

export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";

export interface Macros {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export type FoodSource = "database" | "label" | "estimate" | "user";

export interface FoodEntry extends Macros {
  id: string;
  userId: string;
  eatenOn: string;
  meal: MealSlot;
  name: string;
  savedMealId: string | null;
  /** True when values are a rough estimate (quick-add), false when measured/labelled. */
  isEstimate: boolean;
  /**
   * Where the numbers came from: "database" = computed from a referenced food
   * database entry and portion, "label" = copied from a food label by the user,
   * "estimate" = a rough guess, "user" = user-entered without a stated source.
   * Null on older entries (fall back to isEstimate).
   */
  source: FoodSource | null;
  /** Food database id when source is "database". */
  foodRef: string | null;
  /** Portion in grams when source is "database". */
  portionGrams: number | null;
  createdAt: string;
}

export interface SavedMeal extends Macros {
  id: string;
  userId: string;
  name: string;
}

export interface NutritionTargets extends Macros {
  waterMl: number;
  /** How the numbers were produced; always shown to the user as an estimate. */
  basis: {
    bmr: number;
    tdee: number;
    method: "mifflin_st_jeor" | "default";
    adjustmentPct: number;
    /** Weight used for protein/fat/water (bodyweight capped at BMI 30). */
    referenceWeightKg?: number;
    /** True when the calorie floor (max(BMR, 1200)) limited a deficit. */
    floorApplied?: boolean;
    notes?: string[];
  };
}

// ---------------------------------------------------------------------------
// Daily log, supplements, recovery
// ---------------------------------------------------------------------------

export type SupplementKind =
  "protein" | "creatine" | "electrolytes" | "caffeine" | "vitamin_mineral" | "other";

export interface UserSupplement {
  id: string;
  userId: string;
  kind: SupplementKind;
  name: string;
  dose: string;
  reminder: boolean;
}

export interface DailyLog {
  userId: string;
  logDate: string;
  waterMl: number;
  /** Ids of UserSupplement taken that day. */
  supplementsTaken: string[];
}

export interface RecoveryCheckin {
  id: string;
  userId: string;
  checkinDate: string;
  sleepHours: number | null;
  /** 1 (poor) – 5 (great) */
  sleepQuality: number;
  /** 1 (drained) – 5 (energetic) */
  energy: number;
  /** 1 (none) – 5 (very sore) */
  soreness: number;
  /** 1 (calm) – 5 (very stressed) */
  stress: number;
  /** User reports pain beyond normal soreness. */
  painFlag: boolean;
  note: string | null;
}

export type ReadinessLevel = "train" | "reduce" | "recover";

export interface Readiness {
  level: ReadinessLevel;
  /** 0–100, an estimate. */
  score: number;
  reasons: string[];
  advice: string;
}

// ---------------------------------------------------------------------------
// Progression
// ---------------------------------------------------------------------------

export type ProgressionAction = "increase_load" | "increase_reps" | "hold" | "reduce_load" | "first_session";

export interface ProgressionSuggestion {
  exerciseId: string;
  action: ProgressionAction;
  suggestedWeightKg: number | null;
  suggestedRepTarget: number;
  reason: string;
}

export interface PersonalRecord {
  exerciseId: string;
  kind: "e1rm" | "weight" | "reps_at_weight";
  value: number;
  weightKg: number | null;
  reps: number | null;
  achievedOn: string;
  sessionId: string;
}

// ---------------------------------------------------------------------------
// Coach
// ---------------------------------------------------------------------------

export type InsightSeverity = "info" | "positive" | "attention";

export interface CoachInsight {
  id: string;
  title: string;
  body: string;
  severity: InsightSeverity;
  /** Where the insight comes from, for transparency. */
  source: "rules";
}

export interface CoachMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  /** "ai" = model reply; "rules" = deterministic fallback; "cache" = cached model reply. */
  origin?: "ai" | "rules" | "cache";
}
