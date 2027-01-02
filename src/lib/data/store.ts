/**
 * DataStore: the one persistence contract the UI talks to.
 *
 * Two adapters implement it:
 *  - LocalDataStore (local-store.ts): demo mode. Data lives in the visitor's
 *    browser (localStorage), seeded with clearly labelled sample data. No
 *    account, no network, no cost.
 *  - SupabaseDataStore (supabase-store.ts): real accounts. Every query runs
 *    with the signed-in user's JWT, so PostgreSQL row-level security enforces
 *    that a user can only read and write their own rows.
 *
 * All writes are upserts keyed by client-generated UUIDs, which makes them
 * idempotent: retrying a save after a dropped connection cannot duplicate data.
 */
import type {
  BodyMetric,
  DailyLog,
  FoodEntry,
  Profile,
  ProfileInput,
  Program,
  ProgressPhoto,
  RecoveryCheckin,
  SavedMeal,
  SessionWithSets,
  TrainingPlan,
  UserSupplement,
  WorkoutSession,
  WeekChange,
  WorkoutSet,
} from "@/lib/types";

export type StoreMode = "demo" | "supabase";

/** An inclusive range of the user's local calendar days (not UTC days). */
export interface DateRange {
  /** Inclusive ISO date YYYY-MM-DD */
  from: string;
  /** Inclusive ISO date YYYY-MM-DD */
  to: string;
}

export interface ExportBundle {
  exportedAt: string;
  mode: StoreMode;
  profile: Profile | null;
  programs: Program[];
  sessions: SessionWithSets[];
  bodyMetrics: BodyMetric[];
  foodEntries: FoodEntry[];
  savedMeals: SavedMeal[];
  supplements: UserSupplement[];
  dailyLogs: DailyLog[];
  recoveryCheckins: RecoveryCheckin[];
  photos: Omit<ProgressPhoto, "storagePath">[];
}

export interface DataStore {
  readonly mode: StoreMode;
  readonly userId: string;

  // Profile
  getProfile(): Promise<Profile | null>;
  saveProfile(input: ProfileInput): Promise<Profile>;

  // Programs
  getActiveProgram(): Promise<Program | null>;
  /** Saves a new plan as the active program and deactivates the previous one. */
  activateProgram(plan: TrainingPlan): Promise<Program>;
  /** Updates an existing program in place (plan edits, pause/resume). */
  updateProgram(program: Program): Promise<Program>;
  /**
   * Saves a program's this-week-only schedule changes without touching the
   * plan or its other fields (so a plan edit on another device is kept).
   */
  saveWeekChanges(programId: string, weekChanges: WeekChange[]): Promise<Program>;

  // Workouts
  /** Most recent first. `range` matches sessions by the local day they started on. */
  listSessions(opts?: { limit?: number; range?: DateRange }): Promise<SessionWithSets[]>;
  getSession(sessionId: string): Promise<SessionWithSets | null>;
  saveSession(session: WorkoutSession): Promise<WorkoutSession>;
  deleteSession(sessionId: string): Promise<void>;
  /** Idempotent upsert of one or more sets. */
  saveSets(sets: WorkoutSet[]): Promise<void>;
  deleteSet(setId: string): Promise<void>;
  /** All completed working sets for one exercise, most recent session first. */
  listExerciseHistory(exerciseId: string, limitSessions?: number): Promise<SessionWithSets[]>;

  // Body metrics
  listBodyMetrics(range?: DateRange): Promise<BodyMetric[]>;
  /** Upsert on (user, measuredOn). */
  saveBodyMetric(metric: BodyMetric): Promise<BodyMetric>;
  deleteBodyMetric(id: string): Promise<void>;

  // Progress photos (not available in demo mode)
  readonly supportsPhotos: boolean;
  listPhotos(): Promise<ProgressPhoto[]>;
  uploadPhoto(file: Blob, meta: Pick<ProgressPhoto, "takenOn" | "pose" | "note">): Promise<ProgressPhoto>;
  /** Short-lived signed URL for a private photo. */
  getPhotoUrl(photo: ProgressPhoto): Promise<string>;
  deletePhoto(photo: ProgressPhoto): Promise<void>;

  // Nutrition
  listFoodEntries(range: DateRange): Promise<FoodEntry[]>;
  saveFoodEntry(entry: FoodEntry): Promise<FoodEntry>;
  deleteFoodEntry(id: string): Promise<void>;
  listSavedMeals(): Promise<SavedMeal[]>;
  saveSavedMeal(meal: SavedMeal): Promise<SavedMeal>;
  deleteSavedMeal(id: string): Promise<void>;

  // Supplements & daily log
  listSupplements(): Promise<UserSupplement[]>;
  saveSupplement(s: UserSupplement): Promise<UserSupplement>;
  deleteSupplement(id: string): Promise<void>;
  getDailyLog(date: string): Promise<DailyLog>;
  listDailyLogs(range: DateRange): Promise<DailyLog[]>;
  saveDailyLog(log: DailyLog): Promise<DailyLog>;

  // Recovery
  listRecoveryCheckins(range?: DateRange): Promise<RecoveryCheckin[]>;
  /** Upsert on (user, checkinDate). */
  saveRecoveryCheckin(c: RecoveryCheckin): Promise<RecoveryCheckin>;

  // Privacy
  exportAll(): Promise<ExportBundle>;
  /** Permanently deletes all of the user's data (and, for real accounts, the account). */
  deleteAllData(): Promise<void>;
}

export function newId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Local calendar date as YYYY-MM-DD (not UTC), so "today" matches the user's day. */
export function toIsoDate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Whether a date-only value (YYYY-MM-DD, already the user's local day: check-ins,
 * food, daily logs, body metrics) falls inside an inclusive range of local days.
 */
export function inRange(date: string, range?: DateRange): boolean {
  if (!range) return true;
  const d = date.slice(0, 10);
  return d >= range.from && d <= range.to;
}

/** Local calendar date (YYYY-MM-DD) of an ISO timestamp, so an 8 PM workout stays on its own day. */
export function localDateOf(timestamp: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(timestamp)) return timestamp;
  const d = new Date(timestamp);
  return Number.isNaN(d.getTime()) ? timestamp.slice(0, 10) : toIsoDate(d);
}

/**
 * The instant local midnight starts on a YYYY-MM-DD day (plus `addDays`), as an
 * ISO timestamp. Built from calendar fields, not +24 hours, so days around a
 * daylight-saving change keep their real length (23 or 25 hours).
 */
export function localDayStartIso(date: string, addDays = 0): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, (d ?? 1) + addDays).toISOString();
}

/** Whether a timestamp (e.g. a workout's start) falls on one of the range's local days. */
export function inTimestampRange(timestamp: string, range?: DateRange): boolean {
  return inRange(localDateOf(timestamp), range);
}
