/**
 * Pure mappers between database rows (snake_case, as returned by PostgREST /
 * supabase-js) and the domain types in src/lib/types.ts (camelCase).
 *
 * Read mappers are defensive about representation: Postgres `numeric` may
 * arrive as a string (node-postgres) or a number (PostgREST), and `date`
 * columns may arrive as "YYYY-MM-DD" strings or full timestamps.
 *
 * Write mappers always take the owner id explicitly so callers cannot write a
 * row on behalf of another user by accident (RLS would reject it anyway).
 * Server-managed columns (created_at defaults, updated_at) are omitted from
 * write payloads unless the domain type owns them.
 */
import type {
  WeekChange,
  ActivityLevel,
  Allergen,
  BodyMetric,
  DailyLog,
  DashboardModule,
  DietPreference,
  Equipment,
  Experience,
  FoodEntry,
  FoodSource,
  Goal,
  Limitation,
  MealSlot,
  MuscleGroup,
  NutritionOverrides,
  Profile,
  ProfileInput,
  Program,
  ProgressPhoto,
  RecoveryCheckin,
  SavedMeal,
  SessionWithSets,
  Sex,
  SupplementKind,
  TrainingPlan,
  UnitSystem,
  UserSupplement,
  Weekday,
  WorkoutSession,
  WorkoutSet,
} from "@/lib/types";
import { normalizePlan } from "@/lib/domain/training/measures";

// ---------------------------------------------------------------------------
// Row shapes (one per table)
// ---------------------------------------------------------------------------

type Numeric = number | string;
type Timestamp = string | Date;

export interface ProfileRow {
  id: string;
  display_name: string | null;
  age: number | null;
  sex: string;
  height_cm: Numeric | null;
  weight_kg: Numeric | null;
  body_fat_pct: Numeric | null;
  experience: string;
  goal: string;
  training_days: number[];
  session_minutes: number;
  equipment: string[];
  limitations: string[];
  limitation_notes: string | null;
  diet_preferences: string[];
  allergies: string[];
  activity_level: string;
  typical_sleep_hours: Numeric | null;
  units: string;
  nutrition_enabled: boolean;
  nutrition_overrides: NutritionOverrides | null;
  /** Added in migration 4; optional so rows from older selects still map. */
  priority_muscles?: string[] | null;
  hidden_modules: string[];
  dashboard_order: string[];
  ai_consent: boolean;
  onboarding_complete: boolean;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface ProgramRow {
  id: string;
  user_id: string;
  plan: TrainingPlan;
  is_active: boolean;
  paused_at?: Timestamp | null;
  customized?: boolean | null;
  created_at: Timestamp;
  updated_at?: Timestamp;
}

export interface WorkoutSessionRow {
  id: string;
  user_id: string;
  program_id: string | null;
  day_key: string | null;
  title: string;
  started_at: Timestamp;
  completed_at: Timestamp | null;
  notes: string | null;
  exercise_notes?: Record<string, string> | null;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

export interface WorkoutSetRow {
  id: string;
  session_id: string;
  user_id: string;
  exercise_id: string;
  exercise_order: number;
  set_number: number;
  weight_kg: Numeric | null;
  reps: number | null;
  rir: Numeric | null;
  completed: boolean;
  is_warmup: boolean;
  substituted_from: string | null;
  created_at?: Timestamp;
  updated_at: Timestamp;
}

/** Session row with embedded sets, as returned by `select('*, workout_sets(*)')`. */
export interface WorkoutSessionWithSetsRow extends WorkoutSessionRow {
  workout_sets?: WorkoutSetRow[] | null;
}

export interface BodyMetricRow {
  id: string;
  user_id: string;
  measured_on: string | Date;
  weight_kg: Numeric | null;
  waist_cm: Numeric | null;
  chest_cm: Numeric | null;
  shoulders_cm: Numeric | null;
  arm_cm: Numeric | null;
  forearm_cm: Numeric | null;
  thigh_cm: Numeric | null;
  calf_cm: Numeric | null;
  hips_cm?: Numeric | null;
  body_fat_pct: Numeric | null;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

export interface ProgressPhotoRow {
  id: string;
  user_id: string;
  storage_path: string;
  taken_on: string | Date;
  pose: string;
  note: string | null;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

interface MacroColumns {
  calories: Numeric;
  protein_g: Numeric;
  carbs_g: Numeric;
  fat_g: Numeric;
  fiber_g: Numeric;
}

export interface FoodEntryRow extends MacroColumns {
  id: string;
  user_id: string;
  eaten_on: string | Date;
  meal: string;
  name: string;
  saved_meal_id: string | null;
  is_estimate: boolean;
  source?: string | null;
  food_ref?: string | null;
  portion_grams?: Numeric | null;
  created_at: Timestamp;
  updated_at?: Timestamp;
}

export interface SavedMealRow extends MacroColumns {
  id: string;
  user_id: string;
  name: string;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

export interface UserSupplementRow {
  id: string;
  user_id: string;
  kind: string;
  name: string;
  dose: string;
  reminder: boolean;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

export interface DailyLogRow {
  user_id: string;
  log_date: string | Date;
  water_ml: number;
  supplements_taken: string[] | null;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

export interface RecoveryCheckinRow {
  id: string;
  user_id: string;
  checkin_date: string | Date;
  sleep_hours: Numeric | null;
  sleep_quality: number;
  energy: number;
  soreness: number;
  stress: number;
  pain_flag: boolean;
  note: string | null;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

// ---------------------------------------------------------------------------
// Scalar helpers
// ---------------------------------------------------------------------------

/** numeric | string | null → number | null (NaN becomes null). */
export function toNum(v: Numeric | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Like toNum but for NOT NULL numeric columns. */
function toNum0(v: Numeric | null | undefined): number {
  return toNum(v) ?? 0;
}

/** timestamptz → ISO string. */
export function toIso(v: Timestamp): string {
  return v instanceof Date ? v.toISOString() : v;
}

/** jsonb object of string values; anything else (null, arrays, non-strings) is dropped. */
function toStringRecord(v: unknown): Record<string, string> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (typeof val === "string") out[k] = val;
  }
  return out;
}

const FOOD_SOURCES: readonly FoodSource[] = ["database", "label", "estimate", "user"];

function toFoodSource(v: string | null | undefined): FoodSource | null {
  return v && (FOOD_SOURCES as readonly string[]).includes(v) ? (v as FoodSource) : null;
}

function toIsoOrNull(v: Timestamp | null | undefined): string | null {
  return v === null || v === undefined ? null : toIso(v);
}

/**
 * date → "YYYY-MM-DD". A JS Date (node-postgres parses `date` at local
 * midnight) is formatted with local fields so the calendar day is preserved.
 */
export function toDateString(v: string | Date): string {
  if (v instanceof Date) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, "0");
    const d = String(v.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return v.slice(0, 10);
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export function profileFromRow(r: ProfileRow): Profile {
  return {
    id: r.id,
    displayName: r.display_name,
    age: r.age,
    sex: r.sex as Sex,
    heightCm: toNum(r.height_cm),
    weightKg: toNum(r.weight_kg),
    bodyFatPct: toNum(r.body_fat_pct),
    experience: r.experience as Experience,
    goal: r.goal as Goal,
    trainingDays: [...(r.training_days ?? [])].map(Number).sort((a, b) => a - b) as Weekday[],
    sessionMinutes: r.session_minutes,
    equipment: (r.equipment ?? []) as Equipment[],
    limitations: (r.limitations ?? []) as Limitation[],
    limitationNotes: r.limitation_notes,
    dietPreferences: (r.diet_preferences ?? []) as DietPreference[],
    allergies: (r.allergies ?? []) as Allergen[],
    activityLevel: r.activity_level as ActivityLevel,
    typicalSleepHours: toNum(r.typical_sleep_hours),
    units: r.units as UnitSystem,
    nutritionEnabled: r.nutrition_enabled,
    nutritionOverrides: r.nutrition_overrides ?? {},
    priorityMuscles: (r.priority_muscles ?? []) as MuscleGroup[],
    hiddenModules: (r.hidden_modules ?? []) as DashboardModule[],
    dashboardOrder: (r.dashboard_order ?? []) as DashboardModule[],
    aiConsent: r.ai_consent,
    onboardingComplete: r.onboarding_complete,
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

export type ProfileWrite = Omit<ProfileRow, "created_at" | "updated_at">;

export function profileToRow(input: ProfileInput, id: string): ProfileWrite {
  return {
    id,
    display_name: input.displayName,
    age: input.age,
    sex: input.sex,
    height_cm: input.heightCm,
    weight_kg: input.weightKg,
    body_fat_pct: input.bodyFatPct,
    experience: input.experience,
    goal: input.goal,
    training_days: [...new Set(input.trainingDays)].sort((a, b) => a - b),
    session_minutes: input.sessionMinutes,
    equipment: [...new Set(input.equipment)],
    limitations: [...new Set(input.limitations)],
    limitation_notes: input.limitationNotes,
    diet_preferences: [...new Set(input.dietPreferences)],
    allergies: [...new Set(input.allergies)],
    activity_level: input.activityLevel,
    typical_sleep_hours: input.typicalSleepHours,
    units: input.units,
    nutrition_enabled: input.nutritionEnabled,
    nutrition_overrides: input.nutritionOverrides ?? {},
    priority_muscles: [...new Set(input.priorityMuscles ?? [])],
    hidden_modules: [...new Set(input.hiddenModules)],
    dashboard_order: [...new Set(input.dashboardOrder ?? [])],
    ai_consent: input.aiConsent,
    onboarding_complete: input.onboardingComplete,
  };
}

// ---------------------------------------------------------------------------
// Programs
// ---------------------------------------------------------------------------

/**
 * This-week-only schedule changes are kept in the program row's plan JSON
 * under this key (no column of their own), and lifted out of the plan when
 * read, so the plan itself never carries them.
 */
export const WEEK_CHANGES_KEY = "weekChanges";

function isWeekChange(v: unknown): v is WeekChange {
  if (!v || typeof v !== "object") return false;
  const c = v as Partial<WeekChange>;
  return (
    typeof c.week === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(c.week) &&
    !!c.moved &&
    typeof c.moved === "object" &&
    Object.values(c.moved).every((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) &&
    Array.isArray(c.skipped) &&
    c.skipped.every((k) => typeof k === "string")
  );
}

/** Splits stored plan JSON into the plan and its week changes (malformed entries are dropped). */
export function splitPlanJson(raw: TrainingPlan): { plan: TrainingPlan; weekChanges: WeekChange[] } {
  if (!raw || typeof raw !== "object" || !(WEEK_CHANGES_KEY in raw)) return { plan: raw, weekChanges: [] };
  const { [WEEK_CHANGES_KEY]: stored, ...plan } = raw as TrainingPlan & { [WEEK_CHANGES_KEY]?: unknown };
  const weekChanges = Array.isArray(stored) ? stored.filter(isWeekChange) : [];
  return { plan: plan as TrainingPlan, weekChanges };
}

/** The plan JSON to store: the plan plus its week changes, when there are any. */
export function joinPlanJson(
  plan: TrainingPlan,
  weekChanges: readonly WeekChange[] | undefined,
): TrainingPlan {
  const { plan: clean } = splitPlanJson(plan);
  if (!weekChanges?.length) return clean;
  return { ...clean, [WEEK_CHANGES_KEY]: weekChanges } as TrainingPlan;
}

export function programFromRow(r: ProgramRow): Program {
  const { plan, weekChanges } = splitPlanJson(r.plan);
  return {
    id: r.id,
    userId: r.user_id,
    // Older plans gave held stretches reps; read them as the hold they are.
    plan: normalizePlan(plan),
    ...(weekChanges.length > 0 ? { weekChanges } : {}),
    isActive: r.is_active,
    pausedAt: toIsoOrNull(r.paused_at),
    customized: r.customized ?? false,
    createdAt: toIso(r.created_at),
  };
}

export function programToRow(p: Program, userId: string): Omit<ProgramRow, "updated_at"> {
  return {
    id: p.id,
    user_id: userId,
    plan: joinPlanJson(p.plan, p.weekChanges),
    is_active: p.isActive,
    paused_at: p.pausedAt ?? null,
    customized: p.customized ?? false,
    created_at: p.createdAt,
  };
}

// ---------------------------------------------------------------------------
// Workouts
// ---------------------------------------------------------------------------

export function sessionFromRow(r: WorkoutSessionRow): WorkoutSession {
  return {
    id: r.id,
    userId: r.user_id,
    programId: r.program_id,
    dayKey: r.day_key,
    title: r.title,
    startedAt: toIso(r.started_at),
    completedAt: toIsoOrNull(r.completed_at),
    notes: r.notes,
    exerciseNotes: toStringRecord(r.exercise_notes),
  };
}

export function sessionToRow(s: WorkoutSession, userId: string): WorkoutSessionRow {
  return {
    id: s.id,
    user_id: userId,
    program_id: s.programId,
    day_key: s.dayKey,
    title: s.title,
    started_at: s.startedAt,
    completed_at: s.completedAt,
    notes: s.notes,
    exercise_notes: s.exerciseNotes ?? {},
  };
}

export function setFromRow(r: WorkoutSetRow): WorkoutSet {
  return {
    id: r.id,
    sessionId: r.session_id,
    userId: r.user_id,
    exerciseId: r.exercise_id,
    exerciseOrder: r.exercise_order,
    setNumber: r.set_number,
    weightKg: toNum(r.weight_kg),
    reps: r.reps,
    rir: toNum(r.rir),
    completed: r.completed,
    isWarmup: r.is_warmup,
    substitutedFrom: r.substituted_from,
    updatedAt: toIso(r.updated_at),
  };
}

export function setToRow(s: WorkoutSet, userId: string): WorkoutSetRow {
  return {
    id: s.id,
    session_id: s.sessionId,
    user_id: userId,
    exercise_id: s.exerciseId,
    exercise_order: s.exerciseOrder,
    set_number: s.setNumber,
    weight_kg: s.weightKg,
    reps: s.reps,
    rir: s.rir,
    completed: s.completed,
    is_warmup: s.isWarmup,
    substituted_from: s.substitutedFrom,
    updated_at: s.updatedAt,
  };
}

/** Sort sets the way a session is displayed: exercise order, then set number. */
export function compareSets(a: WorkoutSet, b: WorkoutSet): number {
  return a.exerciseOrder - b.exerciseOrder || a.setNumber - b.setNumber;
}

export function sessionWithSetsFromRow(r: WorkoutSessionWithSetsRow): SessionWithSets {
  return {
    session: sessionFromRow(r),
    sets: (r.workout_sets ?? []).map(setFromRow).sort(compareSets),
  };
}

// ---------------------------------------------------------------------------
// Body metrics & photos
// ---------------------------------------------------------------------------

export function bodyMetricFromRow(r: BodyMetricRow): BodyMetric {
  return {
    id: r.id,
    userId: r.user_id,
    measuredOn: toDateString(r.measured_on),
    weightKg: toNum(r.weight_kg),
    waistCm: toNum(r.waist_cm),
    chestCm: toNum(r.chest_cm),
    shouldersCm: toNum(r.shoulders_cm),
    armCm: toNum(r.arm_cm),
    forearmCm: toNum(r.forearm_cm),
    thighCm: toNum(r.thigh_cm),
    calfCm: toNum(r.calf_cm),
    hipsCm: toNum(r.hips_cm),
    bodyFatPct: toNum(r.body_fat_pct),
  };
}

export function bodyMetricToRow(m: BodyMetric, userId: string): BodyMetricRow {
  return {
    id: m.id,
    user_id: userId,
    measured_on: m.measuredOn,
    weight_kg: m.weightKg,
    waist_cm: m.waistCm,
    chest_cm: m.chestCm,
    shoulders_cm: m.shouldersCm,
    arm_cm: m.armCm,
    forearm_cm: m.forearmCm,
    thigh_cm: m.thighCm,
    calf_cm: m.calfCm,
    hips_cm: m.hipsCm ?? null,
    body_fat_pct: m.bodyFatPct,
  };
}

export function photoFromRow(r: ProgressPhotoRow): ProgressPhoto {
  return {
    id: r.id,
    userId: r.user_id,
    storagePath: r.storage_path,
    takenOn: toDateString(r.taken_on),
    pose: r.pose as ProgressPhoto["pose"],
    note: r.note,
  };
}

export function photoToRow(p: ProgressPhoto, userId: string): ProgressPhotoRow {
  return {
    id: p.id,
    user_id: userId,
    storage_path: p.storagePath,
    taken_on: p.takenOn,
    pose: p.pose,
    note: p.note,
  };
}

// ---------------------------------------------------------------------------
// Nutrition
// ---------------------------------------------------------------------------

export function foodEntryFromRow(r: FoodEntryRow): FoodEntry {
  return {
    id: r.id,
    userId: r.user_id,
    eatenOn: toDateString(r.eaten_on),
    meal: r.meal as MealSlot,
    name: r.name,
    savedMealId: r.saved_meal_id,
    isEstimate: r.is_estimate,
    source: toFoodSource(r.source),
    foodRef: r.food_ref ?? null,
    portionGrams: toNum(r.portion_grams),
    createdAt: toIso(r.created_at),
    calories: toNum0(r.calories),
    proteinG: toNum0(r.protein_g),
    carbsG: toNum0(r.carbs_g),
    fatG: toNum0(r.fat_g),
    fiberG: toNum0(r.fiber_g),
  };
}

export function foodEntryToRow(e: FoodEntry, userId: string): FoodEntryRow {
  return {
    id: e.id,
    user_id: userId,
    eaten_on: e.eatenOn,
    meal: e.meal,
    name: e.name,
    saved_meal_id: e.savedMealId,
    is_estimate: e.isEstimate,
    source: e.source ?? null,
    food_ref: e.foodRef ?? null,
    portion_grams: e.portionGrams ?? null,
    created_at: e.createdAt,
    calories: e.calories,
    protein_g: e.proteinG,
    carbs_g: e.carbsG,
    fat_g: e.fatG,
    fiber_g: e.fiberG,
  };
}

export function savedMealFromRow(r: SavedMealRow): SavedMeal {
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    calories: toNum0(r.calories),
    proteinG: toNum0(r.protein_g),
    carbsG: toNum0(r.carbs_g),
    fatG: toNum0(r.fat_g),
    fiberG: toNum0(r.fiber_g),
  };
}

export function savedMealToRow(m: SavedMeal, userId: string): SavedMealRow {
  return {
    id: m.id,
    user_id: userId,
    name: m.name,
    calories: m.calories,
    protein_g: m.proteinG,
    carbs_g: m.carbsG,
    fat_g: m.fatG,
    fiber_g: m.fiberG,
  };
}

// ---------------------------------------------------------------------------
// Supplements, daily log, recovery
// ---------------------------------------------------------------------------

export function supplementFromRow(r: UserSupplementRow): UserSupplement {
  return {
    id: r.id,
    userId: r.user_id,
    kind: r.kind as SupplementKind,
    name: r.name,
    dose: r.dose,
    reminder: r.reminder,
  };
}

export function supplementToRow(s: UserSupplement, userId: string): UserSupplementRow {
  return {
    id: s.id,
    user_id: userId,
    kind: s.kind,
    name: s.name,
    dose: s.dose,
    reminder: s.reminder,
  };
}

export function dailyLogFromRow(r: DailyLogRow): DailyLog {
  return {
    userId: r.user_id,
    logDate: toDateString(r.log_date),
    waterMl: r.water_ml,
    supplementsTaken: r.supplements_taken ?? [],
  };
}

export function dailyLogToRow(l: DailyLog, userId: string): DailyLogRow {
  return {
    user_id: userId,
    log_date: l.logDate,
    water_ml: Math.round(l.waterMl),
    supplements_taken: [...new Set(l.supplementsTaken)],
  };
}

export function emptyDailyLog(userId: string, logDate: string): DailyLog {
  return { userId, logDate, waterMl: 0, supplementsTaken: [] };
}

export function checkinFromRow(r: RecoveryCheckinRow): RecoveryCheckin {
  return {
    id: r.id,
    userId: r.user_id,
    checkinDate: toDateString(r.checkin_date),
    sleepHours: toNum(r.sleep_hours),
    sleepQuality: r.sleep_quality,
    energy: r.energy,
    soreness: r.soreness,
    stress: r.stress,
    painFlag: r.pain_flag,
    note: r.note,
  };
}

export function checkinToRow(c: RecoveryCheckin, userId: string): RecoveryCheckinRow {
  return {
    id: c.id,
    user_id: userId,
    checkin_date: c.checkinDate,
    sleep_hours: c.sleepHours,
    sleep_quality: c.sleepQuality,
    energy: c.energy,
    soreness: c.soreness,
    stress: c.stress,
    pain_flag: c.painFlag,
    note: c.note,
  };
}
