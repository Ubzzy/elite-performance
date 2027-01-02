/**
 * SupabaseDataStore: DataStore backed by Supabase (PostgreSQL + Storage).
 *
 * Every request carries the signed-in user's JWT, so PostgreSQL row-level
 * security (supabase/migrations) is the real authorization boundary. The
 * explicit `user_id` filters below are for query plans and defence in depth;
 * they do not replace RLS.
 *
 * Writes are upserts keyed by client-generated UUIDs or natural keys, so a
 * retried save cannot create duplicates.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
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
import {
  bodyMetricFromRow,
  bodyMetricToRow,
  checkinFromRow,
  checkinToRow,
  dailyLogFromRow,
  dailyLogToRow,
  emptyDailyLog,
  foodEntryFromRow,
  foodEntryToRow,
  photoFromRow,
  photoToRow,
  profileFromRow,
  profileToRow,
  joinPlanJson,
  programFromRow,
  savedMealFromRow,
  savedMealToRow,
  sessionFromRow,
  sessionToRow,
  setFromRow,
  sessionWithSetsFromRow,
  setToRow,
  supplementFromRow,
  supplementToRow,
  type BodyMetricRow,
  type DailyLogRow,
  type FoodEntryRow,
  type ProfileRow,
  type ProgramRow,
  type ProgressPhotoRow,
  type RecoveryCheckinRow,
  type SavedMealRow,
  type UserSupplementRow,
  type WorkoutSessionRow,
  type WorkoutSessionWithSetsRow,
  type WorkoutSetRow,
} from "./mappers";
import { localDayStartIso, newId, nowIso, type DataStore, type DateRange, type ExportBundle } from "./store";

export const PHOTO_BUCKET = "progress-photos";
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_URL_TTL_SECONDS = 600;
const PHOTO_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
/** PostgREST's default max rows per response on Supabase. */
const PAGE_SIZE = 1000;

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

interface BackendError {
  message?: string;
  code?: string;
  status?: number;
  statusCode?: string | number;
}

function hintFor(err: BackendError): string {
  const msg = (err.message ?? "").toLowerCase();
  const status = Number(err.status ?? err.statusCode);
  if (err.code === "23514" || msg.includes("check constraint"))
    return "Some values are outside the allowed range.";
  if (err.code === "23505" || msg.includes("duplicate key")) return "That entry already exists.";
  if (err.code === "23503" || msg.includes("foreign key"))
    return "It refers to something that no longer exists.";
  if (err.code === "PGRST301" || msg.includes("jwt") || status === 401)
    return "Your session has expired. Please sign in again.";
  if (
    err.code === "42501" ||
    msg.includes("row-level security") ||
    msg.includes("permission denied") ||
    status === 403
  )
    return "You don't have permission to do that. Try signing in again.";
  if (msg.includes("failed to fetch") || msg.includes("network") || msg.includes("fetch failed"))
    return "Check your internet connection and try again.";
  return "Please try again.";
}

/** Wraps a Supabase error in an Error with a user-facing message; the original is kept as `cause`. */
export function friendlyError(action: string, err: unknown): Error {
  const e = (err ?? {}) as BackendError;
  return new Error(`Couldn't ${action}. ${hintFor(e)}`, { cause: err });
}

/** Throws a friendly error when `error` is set. */
function check(action: string, error: unknown): void {
  if (error) throw friendlyError(action, error);
}

type PageResult<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

export class SupabaseDataStore implements DataStore {
  readonly mode = "supabase" as const;
  readonly supportsPhotos = true;

  constructor(
    private readonly client: SupabaseClient,
    readonly userId: string,
  ) {
    if (!userId) throw new Error("SupabaseDataStore needs a signed-in user id.");
  }

  /** Reads every page of a query (each call to `page` must build a fresh query with .range). */
  private async fetchAll<T>(action: string, page: (from: number, to: number) => PageResult<T>): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await page(from, from + PAGE_SIZE - 1);
      check(action, error);
      const rows = data ?? [];
      out.push(...rows);
      if (rows.length < PAGE_SIZE) return out;
    }
  }

  // -------------------------------------------------------------------------
  // Profile
  // -------------------------------------------------------------------------

  async getProfile(): Promise<Profile | null> {
    const { data, error } = await this.client
      .from("profiles")
      .select("*")
      .eq("id", this.userId)
      .maybeSingle();
    check("load your profile", error);
    return data ? profileFromRow(data as ProfileRow) : null;
  }

  async saveProfile(input: ProfileInput): Promise<Profile> {
    const { data, error } = await this.client
      .from("profiles")
      .upsert(profileToRow(input, this.userId), { onConflict: "id" })
      .select("*")
      .single();
    check("save your profile", error);
    return profileFromRow(data as ProfileRow);
  }

  // -------------------------------------------------------------------------
  // Programs
  // -------------------------------------------------------------------------

  async getActiveProgram(): Promise<Program | null> {
    const { data, error } = await this.client
      .from("programs")
      .select("*")
      .eq("user_id", this.userId)
      .eq("is_active", true)
      .maybeSingle();
    check("load your program", error);
    return data ? programFromRow(data as ProgramRow) : null;
  }

  /**
   * Calls the activate_program RPC, which deactivates the current program and
   * inserts the new one in a single transaction (SECURITY INVOKER, so RLS
   * applies; a partial unique index guarantees one active program per user).
   */
  async activateProgram(plan: TrainingPlan): Promise<Program> {
    const { data, error } = await this.client.rpc("activate_program", { p_plan: plan });
    check("save your program", error);
    const row = (Array.isArray(data) ? data[0] : data) as ProgramRow | null;
    if (!row) throw new Error("Couldn't save your program. Please try again.");
    return programFromRow(row);
  }

  /**
   * Updates the plan and pause/customization flags of one of the user's
   * programs. `is_active` is deliberately not written: switching programs goes
   * through activate_program so the one-active-program invariant holds.
   */
  async updateProgram(program: Program): Promise<Program> {
    const { data, error } = await this.client
      .from("programs")
      .update({
        plan: joinPlanJson(program.plan, program.weekChanges),
        paused_at: program.pausedAt ?? null,
        customized: program.customized ?? false,
      })
      .eq("id", program.id)
      .eq("user_id", this.userId)
      .select("*")
      .maybeSingle();
    check("update your program", error);
    // No row back means the id is unknown or belongs to someone else (RLS hides it).
    if (!data) throw new Error("Couldn't update your program. It no longer exists; reload and try again.");
    return programFromRow(data as ProgramRow);
  }

  /**
   * Writes only the week changes: reads the row's current plan JSON first, so
   * a plan edited meanwhile (on another device) is not overwritten.
   */
  async saveWeekChanges(programId: string, weekChanges: WeekChange[]): Promise<Program> {
    const { data: row, error: readError } = await this.client
      .from("programs")
      .select("plan")
      .eq("id", programId)
      .eq("user_id", this.userId)
      .maybeSingle();
    check("save this week's changes", readError);
    if (!row)
      throw new Error(
        "Couldn't save this week's changes. Your program no longer exists; reload and try again.",
      );
    const { data, error } = await this.client
      .from("programs")
      .update({ plan: joinPlanJson((row as Pick<ProgramRow, "plan">).plan, weekChanges) })
      .eq("id", programId)
      .eq("user_id", this.userId)
      .select("*")
      .maybeSingle();
    check("save this week's changes", error);
    if (!data)
      throw new Error(
        "Couldn't save this week's changes. Your program no longer exists; reload and try again.",
      );
    return programFromRow(data as ProgramRow);
  }

  // -------------------------------------------------------------------------
  // Workouts
  // -------------------------------------------------------------------------

  async listSessions(opts: { limit?: number; range?: DateRange } = {}): Promise<SessionWithSets[]> {
    let query = this.client.from("workout_sessions").select("*, workout_sets(*)").eq("user_id", this.userId);
    if (opts.range) {
      query = query
        // The range is in the user's local days (see inTimestampRange in store.ts),
        // so the bounds are local midnights, not UTC ones.
        .gte("started_at", localDayStartIso(opts.range.from))
        .lt("started_at", localDayStartIso(opts.range.to, 1));
    }
    query = query.order("started_at", { ascending: false });
    if (opts.limit !== undefined) query = query.limit(Math.max(0, opts.limit));
    const { data, error } = await query;
    check("load your workouts", error);
    return ((data ?? []) as WorkoutSessionWithSetsRow[]).map(sessionWithSetsFromRow);
  }

  async getSession(sessionId: string): Promise<SessionWithSets | null> {
    const { data, error } = await this.client
      .from("workout_sessions")
      .select("*, workout_sets(*)")
      .eq("user_id", this.userId)
      .eq("id", sessionId)
      .maybeSingle();
    check("load that workout", error);
    return data ? sessionWithSetsFromRow(data as WorkoutSessionWithSetsRow) : null;
  }

  async saveSession(session: WorkoutSession): Promise<WorkoutSession> {
    const { data, error } = await this.client
      .from("workout_sessions")
      .upsert(sessionToRow(session, this.userId), { onConflict: "id" })
      .select("*")
      .single();
    check("save your workout", error);
    return sessionFromRow(data as WorkoutSessionRow);
  }

  async deleteSession(sessionId: string): Promise<void> {
    // Sets are removed by ON DELETE CASCADE.
    const { error } = await this.client
      .from("workout_sessions")
      .delete()
      .eq("user_id", this.userId)
      .eq("id", sessionId);
    check("delete that workout", error);
  }

  async saveSets(sets: WorkoutSet[]): Promise<void> {
    if (sets.length === 0) return;
    const rows = sets.map((s) => {
      const row: Partial<WorkoutSetRow> = setToRow(s, this.userId);
      delete row.updated_at; // maintained by the database trigger
      return row;
    });
    const { error } = await this.client.from("workout_sets").upsert(rows, { onConflict: "id" });
    check("save your sets", error);
  }

  // Version checks used when replaying writes queued offline (see pending-queue.ts).

  async sessionVersions(ids: string[]): Promise<Map<string, { value: WorkoutSession; updatedAt: string }>> {
    const out = new Map<string, { value: WorkoutSession; updatedAt: string }>();
    if (ids.length === 0) return out;
    const { data, error } = await this.client
      .from("workout_sessions")
      .select("*")
      .eq("user_id", this.userId)
      .in("id", ids);
    check("check your workout for changes", error);
    for (const row of (data ?? []) as WorkoutSessionRow[]) {
      out.set(row.id, { value: sessionFromRow(row), updatedAt: String(row.updated_at) });
    }
    return out;
  }

  async setVersions(ids: string[]): Promise<Map<string, { value: WorkoutSet; updatedAt: string }>> {
    const out = new Map<string, { value: WorkoutSet; updatedAt: string }>();
    if (ids.length === 0) return out;
    const { data, error } = await this.client
      .from("workout_sets")
      .select("*")
      .eq("user_id", this.userId)
      .in("id", ids);
    check("check your sets for changes", error);
    for (const row of (data ?? []) as WorkoutSetRow[]) {
      out.set(row.id, { value: setFromRow(row), updatedAt: String(row.updated_at) });
    }
    return out;
  }

  /** Updates only if updated_at still equals `expected`; false when another write got there first. */
  async saveSessionIfUnchanged(session: WorkoutSession, expected: string): Promise<boolean> {
    const row: Partial<WorkoutSessionRow> = sessionToRow(session, this.userId);
    delete row.updated_at;
    const { data, error } = await this.client
      .from("workout_sessions")
      .update(row)
      .eq("user_id", this.userId)
      .eq("id", session.id)
      .eq("updated_at", expected)
      .select("id");
    check("save your workout", error);
    return (data ?? []).length > 0;
  }

  async saveSetIfUnchanged(set: WorkoutSet, expected: string): Promise<boolean> {
    const row: Partial<WorkoutSetRow> = setToRow(set, this.userId);
    delete row.updated_at;
    const { data, error } = await this.client
      .from("workout_sets")
      .update(row)
      .eq("user_id", this.userId)
      .eq("id", set.id)
      .eq("updated_at", expected)
      .select("id");
    check("save your sets", error);
    return (data ?? []).length > 0;
  }

  async deleteSet(setId: string): Promise<void> {
    const { error } = await this.client
      .from("workout_sets")
      .delete()
      .eq("user_id", this.userId)
      .eq("id", setId);
    check("delete that set", error);
  }

  async listExerciseHistory(exerciseId: string, limitSessions = 10): Promise<SessionWithSets[]> {
    // !inner keeps only sessions that have a matching set, and embeds only those sets.
    const { data, error } = await this.client
      .from("workout_sessions")
      .select("*, workout_sets!inner(*)")
      .eq("user_id", this.userId)
      .eq("workout_sets.exercise_id", exerciseId)
      .eq("workout_sets.completed", true)
      .eq("workout_sets.is_warmup", false)
      .order("started_at", { ascending: false })
      .limit(Math.max(0, limitSessions));
    check("load exercise history", error);
    return ((data ?? []) as WorkoutSessionWithSetsRow[]).map(sessionWithSetsFromRow);
  }

  // -------------------------------------------------------------------------
  // Body metrics
  // -------------------------------------------------------------------------

  /** Oldest first (chart order). */
  async listBodyMetrics(range?: DateRange): Promise<BodyMetric[]> {
    let query = this.client.from("body_metrics").select("*").eq("user_id", this.userId);
    if (range) query = query.gte("measured_on", range.from).lte("measured_on", range.to);
    const { data, error } = await query.order("measured_on", { ascending: true });
    check("load your measurements", error);
    return ((data ?? []) as BodyMetricRow[]).map(bodyMetricFromRow);
  }

  async saveBodyMetric(metric: BodyMetric): Promise<BodyMetric> {
    const { data, error } = await this.client
      .from("body_metrics")
      .upsert(bodyMetricToRow(metric, this.userId), { onConflict: "user_id,measured_on" })
      .select("*")
      .single();
    check("save your measurements", error);
    return bodyMetricFromRow(data as BodyMetricRow);
  }

  async deleteBodyMetric(id: string): Promise<void> {
    const { error } = await this.client.from("body_metrics").delete().eq("user_id", this.userId).eq("id", id);
    check("delete that measurement", error);
  }

  // -------------------------------------------------------------------------
  // Progress photos (private bucket, folder per user)
  // -------------------------------------------------------------------------

  /** Newest first. */
  async listPhotos(): Promise<ProgressPhoto[]> {
    const { data, error } = await this.client
      .from("progress_photos")
      .select("*")
      .eq("user_id", this.userId)
      .order("taken_on", { ascending: false })
      .order("created_at", { ascending: false });
    check("load your photos", error);
    return ((data ?? []) as ProgressPhotoRow[]).map(photoFromRow);
  }

  async uploadPhoto(
    file: Blob,
    meta: Pick<ProgressPhoto, "takenOn" | "pose" | "note">,
  ): Promise<ProgressPhoto> {
    const ext = PHOTO_EXTENSIONS[file.type];
    if (!ext) throw new Error("Couldn't upload that photo. Use a JPEG, PNG or WebP image.");
    if (file.size > PHOTO_MAX_BYTES)
      throw new Error("Couldn't upload that photo. It must be 5 MB or smaller.");

    const id = newId();
    const photo: ProgressPhoto = {
      id,
      userId: this.userId,
      storagePath: `${this.userId}/${id}.${ext}`,
      takenOn: meta.takenOn,
      pose: meta.pose,
      note: meta.note,
    };
    const bucket = this.client.storage.from(PHOTO_BUCKET);
    const { error: uploadError } = await bucket.upload(photo.storagePath, file, {
      contentType: file.type,
      upsert: false,
      cacheControl: "3600",
    });
    check("upload that photo", uploadError);

    const { data, error } = await this.client
      .from("progress_photos")
      .insert(photoToRow(photo, this.userId))
      .select("*")
      .single();
    if (error) {
      // Don't leave an orphaned object behind.
      await bucket.remove([photo.storagePath]).catch(() => undefined);
      throw friendlyError("save that photo", error);
    }
    return photoFromRow(data as ProgressPhotoRow);
  }

  async getPhotoUrl(photo: ProgressPhoto): Promise<string> {
    this.assertOwnPath(photo.storagePath);
    const { data, error } = await this.client.storage
      .from(PHOTO_BUCKET)
      .createSignedUrl(photo.storagePath, PHOTO_URL_TTL_SECONDS);
    check("load that photo", error);
    if (!data?.signedUrl) throw new Error("Couldn't load that photo. Please try again.");
    return data.signedUrl;
  }

  async deletePhoto(photo: ProgressPhoto): Promise<void> {
    this.assertOwnPath(photo.storagePath);
    const { error: removeError } = await this.client.storage.from(PHOTO_BUCKET).remove([photo.storagePath]);
    check("delete that photo", removeError);
    const { error } = await this.client
      .from("progress_photos")
      .delete()
      .eq("user_id", this.userId)
      .eq("id", photo.id);
    check("delete that photo", error);
  }

  private assertOwnPath(path: string): void {
    if (!path.startsWith(`${this.userId}/`) || path.includes("..")) {
      throw new Error("Couldn't access that photo. It doesn't belong to this account.");
    }
  }

  // -------------------------------------------------------------------------
  // Nutrition
  // -------------------------------------------------------------------------

  async listFoodEntries(range: DateRange): Promise<FoodEntry[]> {
    const { data, error } = await this.client
      .from("food_entries")
      .select("*")
      .eq("user_id", this.userId)
      .gte("eaten_on", range.from)
      .lte("eaten_on", range.to)
      .order("eaten_on", { ascending: true })
      .order("created_at", { ascending: true });
    check("load your food log", error);
    return ((data ?? []) as FoodEntryRow[]).map(foodEntryFromRow);
  }

  async saveFoodEntry(entry: FoodEntry): Promise<FoodEntry> {
    const { data, error } = await this.client
      .from("food_entries")
      .upsert(foodEntryToRow(entry, this.userId), { onConflict: "id" })
      .select("*")
      .single();
    check("save that food entry", error);
    return foodEntryFromRow(data as FoodEntryRow);
  }

  async deleteFoodEntry(id: string): Promise<void> {
    const { error } = await this.client.from("food_entries").delete().eq("user_id", this.userId).eq("id", id);
    check("delete that food entry", error);
  }

  async listSavedMeals(): Promise<SavedMeal[]> {
    const { data, error } = await this.client
      .from("saved_meals")
      .select("*")
      .eq("user_id", this.userId)
      .order("name", { ascending: true });
    check("load your saved meals", error);
    return ((data ?? []) as SavedMealRow[]).map(savedMealFromRow);
  }

  async saveSavedMeal(meal: SavedMeal): Promise<SavedMeal> {
    const { data, error } = await this.client
      .from("saved_meals")
      .upsert(savedMealToRow(meal, this.userId), { onConflict: "id" })
      .select("*")
      .single();
    check("save that meal", error);
    return savedMealFromRow(data as SavedMealRow);
  }

  async deleteSavedMeal(id: string): Promise<void> {
    // Food entries that used it keep their values; the link is cleared (ON DELETE SET NULL).
    const { error } = await this.client.from("saved_meals").delete().eq("user_id", this.userId).eq("id", id);
    check("delete that meal", error);
  }

  // -------------------------------------------------------------------------
  // Supplements & daily log
  // -------------------------------------------------------------------------

  async listSupplements(): Promise<UserSupplement[]> {
    const { data, error } = await this.client
      .from("user_supplements")
      .select("*")
      .eq("user_id", this.userId)
      .order("created_at", { ascending: true });
    check("load your supplements", error);
    return ((data ?? []) as UserSupplementRow[]).map(supplementFromRow);
  }

  async saveSupplement(s: UserSupplement): Promise<UserSupplement> {
    const { data, error } = await this.client
      .from("user_supplements")
      .upsert(supplementToRow(s, this.userId), { onConflict: "id" })
      .select("*")
      .single();
    check("save that supplement", error);
    return supplementFromRow(data as UserSupplementRow);
  }

  async deleteSupplement(id: string): Promise<void> {
    const { error } = await this.client
      .from("user_supplements")
      .delete()
      .eq("user_id", this.userId)
      .eq("id", id);
    check("delete that supplement", error);
  }

  /** Returns an empty (unsaved) log when nothing was recorded that day. */
  async getDailyLog(date: string): Promise<DailyLog> {
    const { data, error } = await this.client
      .from("daily_logs")
      .select("*")
      .eq("user_id", this.userId)
      .eq("log_date", date)
      .maybeSingle();
    check("load today's log", error);
    return data ? dailyLogFromRow(data as DailyLogRow) : emptyDailyLog(this.userId, date);
  }

  async listDailyLogs(range: DateRange): Promise<DailyLog[]> {
    const { data, error } = await this.client
      .from("daily_logs")
      .select("*")
      .eq("user_id", this.userId)
      .gte("log_date", range.from)
      .lte("log_date", range.to)
      .order("log_date", { ascending: true });
    check("load your daily logs", error);
    return ((data ?? []) as DailyLogRow[]).map(dailyLogFromRow);
  }

  async saveDailyLog(log: DailyLog): Promise<DailyLog> {
    const { data, error } = await this.client
      .from("daily_logs")
      .upsert(dailyLogToRow(log, this.userId), { onConflict: "user_id,log_date" })
      .select("*")
      .single();
    check("save today's log", error);
    return dailyLogFromRow(data as DailyLogRow);
  }

  // -------------------------------------------------------------------------
  // Recovery
  // -------------------------------------------------------------------------

  /** Oldest first. */
  async listRecoveryCheckins(range?: DateRange): Promise<RecoveryCheckin[]> {
    let query = this.client.from("recovery_checkins").select("*").eq("user_id", this.userId);
    if (range) query = query.gte("checkin_date", range.from).lte("checkin_date", range.to);
    const { data, error } = await query.order("checkin_date", { ascending: true });
    check("load your check-ins", error);
    return ((data ?? []) as RecoveryCheckinRow[]).map(checkinFromRow);
  }

  async saveRecoveryCheckin(c: RecoveryCheckin): Promise<RecoveryCheckin> {
    const { data, error } = await this.client
      .from("recovery_checkins")
      .upsert(checkinToRow(c, this.userId), { onConflict: "user_id,checkin_date" })
      .select("*")
      .single();
    check("save your check-in", error);
    return checkinFromRow(data as RecoveryCheckinRow);
  }

  // -------------------------------------------------------------------------
  // Privacy
  // -------------------------------------------------------------------------

  async exportAll(): Promise<ExportBundle> {
    const action = "export your data";
    const uid = this.userId;
    const all = <T>(table: string, order: string, select = "*") =>
      this.fetchAll<T>(
        action,
        (from, to) =>
          this.client
            .from(table)
            .select(select)
            .eq("user_id", uid)
            .order(order, { ascending: true })
            .range(from, to) as unknown as PageResult<T>,
      );

    const [
      profile,
      programs,
      sessions,
      bodyMetrics,
      foodEntries,
      savedMeals,
      supplements,
      dailyLogs,
      checkins,
      photos,
    ] = await Promise.all([
      this.getProfile(),
      all<ProgramRow>("programs", "created_at"),
      this.fetchAll<WorkoutSessionWithSetsRow>(
        action,
        (from, to) =>
          this.client
            .from("workout_sessions")
            .select("*, workout_sets(*)")
            .eq("user_id", uid)
            .order("started_at", { ascending: false })
            .range(from, to) as unknown as PageResult<WorkoutSessionWithSetsRow>,
      ),
      all<BodyMetricRow>("body_metrics", "measured_on"),
      all<FoodEntryRow>("food_entries", "eaten_on"),
      all<SavedMealRow>("saved_meals", "name"),
      all<UserSupplementRow>("user_supplements", "created_at"),
      all<DailyLogRow>("daily_logs", "log_date"),
      all<RecoveryCheckinRow>("recovery_checkins", "checkin_date"),
      all<ProgressPhotoRow>("progress_photos", "taken_on"),
    ]);

    return {
      exportedAt: nowIso(),
      mode: this.mode,
      profile,
      programs: programs.map(programFromRow),
      sessions: sessions.map(sessionWithSetsFromRow),
      bodyMetrics: bodyMetrics.map(bodyMetricFromRow),
      foodEntries: foodEntries.map(foodEntryFromRow),
      savedMeals: savedMeals.map(savedMealFromRow),
      supplements: supplements.map(supplementFromRow),
      dailyLogs: dailyLogs.map(dailyLogFromRow),
      recoveryCheckins: checkins.map(checkinFromRow),
      // Storage paths are internal; the export carries metadata only.
      photos: photos.map((r) => {
        const photo: Partial<ProgressPhoto> = photoFromRow(r);
        delete photo.storagePath;
        return photo as Omit<ProgressPhoto, "storagePath">;
      }),
    };
  }

  /**
   * Permanently deletes the account: photo objects first (Supabase blocks SQL
   * deletes on storage.objects, so they must go through the Storage API), then
   * the auth user via delete_my_account(), which cascades to every table.
   */
  async deleteAllData(): Promise<void> {
    const action = "delete your account";
    const bucket = this.client.storage.from(PHOTO_BUCKET);
    const paths = new Set<string>();

    const photoRows = await this.fetchAll<{ storage_path: string }>(
      action,
      (from, to) =>
        this.client
          .from("progress_photos")
          .select("storage_path")
          .eq("user_id", this.userId)
          .range(from, to) as unknown as PageResult<{ storage_path: string }>,
    );
    for (const r of photoRows) paths.add(r.storage_path);

    // Also sweep the user's folder for objects without a row (e.g. an interrupted upload).
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await bucket.list(this.userId, { limit: PAGE_SIZE, offset });
      check(action, error);
      const files = data ?? [];
      for (const f of files) if (f.id) paths.add(`${this.userId}/${f.name}`);
      if (files.length < PAGE_SIZE) break;
    }

    const all = [...paths].filter((p) => p.startsWith(`${this.userId}/`));
    for (let i = 0; i < all.length; i += 100) {
      const { error } = await bucket.remove(all.slice(i, i + 100));
      check(action, error);
    }

    const { error } = await this.client.rpc("delete_my_account");
    check(action, error);

    try {
      await this.client.auth.signOut({ scope: "local" });
    } catch {
      // The user no longer exists; clearing the local session is best-effort.
    }
  }
}
