/**
 * LocalDataStore: the demo-mode DataStore.
 *
 * Everything lives in one JSON document in the visitor's localStorage (key
 * `ep-demo-v1`). Nothing leaves the browser, there is no account and no
 * network. The behaviour mirrors the Supabase adapter (upserts keyed by id or
 * natural key, one active program, cascading session deletes) so UI code can
 * be exercised identically in both modes.
 *
 * The document is re-read on every call. That keeps multiple tabs consistent
 * and the cost is negligible for demo-sized data.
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
import { normalizePlan } from "@/lib/domain/training/measures";

import {
  inRange,
  inTimestampRange,
  newId,
  nowIso,
  type DataStore,
  type DateRange,
  type ExportBundle,
} from "./store";

export const DEMO_STORAGE_KEY = "ep-demo-v1";
/** Stable, obviously synthetic id for the single local demo user. */
export const DEMO_USER_ID = "00000000-0000-4000-8000-000000000001";

export const PHOTOS_NEED_ACCOUNT =
  "Progress photos need an account. Demo mode keeps data in this browser only.";

/** The subset of the Web Storage API the store needs (lets tests inject a fake). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface DemoDocument {
  version: 1;
  profile: Profile | null;
  programs: Program[];
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
  bodyMetrics: BodyMetric[];
  foodEntries: FoodEntry[];
  savedMeals: SavedMeal[];
  supplements: UserSupplement[];
  dailyLogs: DailyLog[];
  recoveryCheckins: RecoveryCheckin[];
}

function emptyDocument(): DemoDocument {
  return {
    version: 1,
    profile: null,
    programs: [],
    sessions: [],
    sets: [],
    bodyMetrics: [],
    foodEntries: [],
    savedMeals: [],
    supplements: [],
    dailyLogs: [],
    recoveryCheckins: [],
  };
}

/**
 * Fill fields added after a document was first written (older demo data in a
 * visitor's browser) with the same defaults the database uses for new columns.
 */
function normalizeDocument(doc: DemoDocument): DemoDocument {
  const list = <T>(v: T[] | undefined | null): T[] => (Array.isArray(v) ? v : []);
  return {
    ...doc,
    profile: doc.profile ? { ...doc.profile, priorityMuscles: list(doc.profile.priorityMuscles) } : null,
    programs: list(doc.programs).map((p) => ({
      ...p,
      pausedAt: p.pausedAt ?? null,
      customized: p.customized ?? false,
    })),
    sessions: list(doc.sessions).map((s) => ({
      ...s,
      exerciseNotes:
        s.exerciseNotes && typeof s.exerciseNotes === "object" && !Array.isArray(s.exerciseNotes)
          ? s.exerciseNotes
          : {},
    })),
    bodyMetrics: list(doc.bodyMetrics).map((m) => ({ ...m, hipsCm: m.hipsCm ?? null })),
    foodEntries: list(doc.foodEntries).map((f) => ({
      ...f,
      source: f.source ?? null,
      foodRef: f.foodRef ?? null,
      portionGrams: f.portionGrams ?? null,
    })),
  };
}

/** In-memory storage used when no browser storage exists (SSR, tests). */
export class MemoryStorage implements KeyValueStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

function defaultStorage(): KeyValueStorage {
  if (typeof window !== "undefined") {
    try {
      // Accessing localStorage can throw (Safari private mode, blocked cookies).
      const ls = window.localStorage;
      if (ls) return ls;
    } catch {
      /* fall through to memory */
    }
  }
  return new MemoryStorage();
}

/** True when a demo document with any content exists in storage. */
export function hasDemoData(storage?: KeyValueStorage): boolean {
  const s = storage ?? defaultStorage();
  try {
    const raw = s.getItem(DEMO_STORAGE_KEY);
    if (!raw) return false;
    const doc = JSON.parse(raw) as Partial<DemoDocument>;
    return Boolean(
      doc.profile ||
      doc.programs?.length ||
      doc.sessions?.length ||
      doc.bodyMetrics?.length ||
      doc.foodEntries?.length ||
      doc.recoveryCheckins?.length,
    );
  } catch {
    return false;
  }
}

/** Newest first by an ISO string field. */
const byDesc =
  <T>(key: (t: T) => string) =>
  (a: T, b: T) =>
    key(b).localeCompare(key(a));
/** Oldest first by an ISO string field. */
const byAsc =
  <T>(key: (t: T) => string) =>
  (a: T, b: T) =>
    key(a).localeCompare(key(b));

function sortSets(sets: WorkoutSet[]): WorkoutSet[] {
  return [...sets].sort((a, b) => a.exerciseOrder - b.exerciseOrder || a.setNumber - b.setNumber);
}

function upsertBy<T>(list: T[], item: T, match: (existing: T) => boolean): T[] {
  const index = list.findIndex(match);
  if (index === -1) return [...list, item];
  const next = [...list];
  next[index] = item;
  return next;
}

export class LocalDataStore implements DataStore {
  readonly mode = "demo" as const;
  readonly userId: string;
  readonly supportsPhotos = false;
  private readonly storage: KeyValueStorage;

  constructor(storage?: KeyValueStorage, userId: string = DEMO_USER_ID) {
    this.storage = storage ?? defaultStorage();
    this.userId = userId;
  }

  // -------------------------------------------------------------------------
  // Document I/O
  // -------------------------------------------------------------------------

  private read(): DemoDocument {
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(DEMO_STORAGE_KEY);
    } catch {
      return emptyDocument();
    }
    if (!raw) return emptyDocument();
    try {
      const parsed = JSON.parse(raw) as Partial<DemoDocument>;
      // Merge over an empty document so older/partial documents stay usable.
      return normalizeDocument({ ...emptyDocument(), ...parsed, version: 1 });
    } catch {
      // Corrupted JSON: start fresh rather than crash the app.
      return emptyDocument();
    }
  }

  private write(doc: DemoDocument): void {
    try {
      this.storage.setItem(DEMO_STORAGE_KEY, JSON.stringify(doc));
    } catch {
      throw new Error(
        "Couldn't save: this browser's storage is full or unavailable. Try resetting the demo.",
      );
    }
  }

  private update<R>(fn: (doc: DemoDocument) => R): R {
    const doc = this.read();
    const result = fn(doc);
    this.write(doc);
    return result;
  }

  private withSets(doc: DemoDocument, session: WorkoutSession): SessionWithSets {
    return { session, sets: sortSets(doc.sets.filter((s) => s.sessionId === session.id)) };
  }

  // -------------------------------------------------------------------------
  // Profile
  // -------------------------------------------------------------------------

  async getProfile(): Promise<Profile | null> {
    return this.read().profile;
  }

  async saveProfile(input: ProfileInput): Promise<Profile> {
    return this.update((doc) => {
      const now = nowIso();
      const profile: Profile = {
        ...input,
        id: this.userId,
        createdAt: doc.profile?.createdAt ?? now,
        updatedAt: now,
      };
      doc.profile = profile;
      return profile;
    });
  }

  // -------------------------------------------------------------------------
  // Programs
  // -------------------------------------------------------------------------

  async getActiveProgram(): Promise<Program | null> {
    const active = this.read().programs.find((p) => p.isActive);
    // Older plans gave held stretches reps; read them as the hold they are.
    return active ? { ...active, plan: normalizePlan(active.plan) } : null;
  }

  /** `createdAt` is for the demo seed only, so its plan starts with its history. */
  async activateProgram(plan: TrainingPlan, createdAt: string = nowIso()): Promise<Program> {
    return this.update((doc) => {
      const program: Program = {
        id: newId(),
        userId: this.userId,
        plan,
        isActive: true,
        pausedAt: null,
        customized: false,
        createdAt,
      };
      doc.programs = [...doc.programs.map((p) => ({ ...p, isActive: false })), program];
      return program;
    });
  }

  async updateProgram(program: Program): Promise<Program> {
    return this.update((doc) => {
      const existing = doc.programs.find((p) => p.id === program.id && p.userId === this.userId);
      if (!existing) throw new Error("That program no longer exists. Reload and try again.");
      // Ownership, identity, creation time and the active flag are not editable here:
      // switching programs goes through activateProgram.
      const saved: Program = {
        ...program,
        id: existing.id,
        userId: this.userId,
        isActive: existing.isActive,
        createdAt: existing.createdAt,
        pausedAt: program.pausedAt ?? null,
        customized: program.customized ?? false,
      };
      doc.programs = doc.programs.map((p) => (p.id === saved.id ? saved : p));
      return saved;
    });
  }

  async saveWeekChanges(programId: string, weekChanges: WeekChange[]): Promise<Program> {
    return this.update((doc) => {
      const existing = doc.programs.find((p) => p.id === programId && p.userId === this.userId);
      if (!existing) throw new Error("That program no longer exists. Reload and try again.");
      const saved: Program = { ...existing, weekChanges };
      doc.programs = doc.programs.map((p) => (p.id === saved.id ? saved : p));
      return saved;
    });
  }

  // -------------------------------------------------------------------------
  // Workouts
  // -------------------------------------------------------------------------

  async listSessions(opts?: { limit?: number; range?: DateRange }): Promise<SessionWithSets[]> {
    const doc = this.read();
    let sessions = doc.sessions
      .filter((s) => inTimestampRange(s.startedAt, opts?.range))
      .sort(byDesc((s: WorkoutSession) => s.startedAt));
    if (opts?.limit !== undefined) sessions = sessions.slice(0, Math.max(0, opts.limit));
    return sessions.map((s) => this.withSets(doc, s));
  }

  async getSession(sessionId: string): Promise<SessionWithSets | null> {
    const doc = this.read();
    const session = doc.sessions.find((s) => s.id === sessionId);
    return session ? this.withSets(doc, session) : null;
  }

  async saveSession(session: WorkoutSession): Promise<WorkoutSession> {
    return this.update((doc) => {
      const saved: WorkoutSession = { ...session, userId: this.userId };
      doc.sessions = upsertBy(doc.sessions, saved, (s) => s.id === saved.id);
      return saved;
    });
  }

  async deleteSession(sessionId: string): Promise<void> {
    this.update((doc) => {
      doc.sessions = doc.sessions.filter((s) => s.id !== sessionId);
      doc.sets = doc.sets.filter((s) => s.sessionId !== sessionId);
    });
  }

  async saveSets(sets: WorkoutSet[]): Promise<void> {
    if (sets.length === 0) return;
    this.update((doc) => {
      const sessionIds = new Set(doc.sessions.map((s) => s.id));
      for (const set of sets) {
        // Mirrors the database foreign key: sets belong to an existing session.
        if (!sessionIds.has(set.sessionId)) {
          throw new Error("Can't save sets for a workout that doesn't exist.");
        }
      }
      const now = nowIso();
      for (const set of sets) {
        const saved: WorkoutSet = { ...set, userId: this.userId, updatedAt: now };
        doc.sets = upsertBy(doc.sets, saved, (s) => s.id === saved.id);
      }
    });
  }

  async deleteSet(setId: string): Promise<void> {
    this.update((doc) => {
      doc.sets = doc.sets.filter((s) => s.id !== setId);
    });
  }

  async listExerciseHistory(exerciseId: string, limitSessions = 10): Promise<SessionWithSets[]> {
    const doc = this.read();
    const working = doc.sets.filter((s) => s.exerciseId === exerciseId && s.completed && !s.isWarmup);
    const bySession = new Map<string, WorkoutSet[]>();
    for (const set of working) {
      const list = bySession.get(set.sessionId) ?? [];
      list.push(set);
      bySession.set(set.sessionId, list);
    }
    return doc.sessions
      .filter((s) => bySession.has(s.id))
      .sort(byDesc((s: WorkoutSession) => s.startedAt))
      .slice(0, Math.max(0, limitSessions))
      .map((session) => ({ session, sets: sortSets(bySession.get(session.id) ?? []) }));
  }

  // -------------------------------------------------------------------------
  // Body metrics
  // -------------------------------------------------------------------------

  /** Oldest first (chart order). */
  async listBodyMetrics(range?: DateRange): Promise<BodyMetric[]> {
    return this.read()
      .bodyMetrics.filter((m) => inRange(m.measuredOn, range))
      .sort(byAsc((m: BodyMetric) => m.measuredOn));
  }

  async saveBodyMetric(metric: BodyMetric): Promise<BodyMetric> {
    return this.update((doc) => {
      const existing = doc.bodyMetrics.find((m) => m.measuredOn === metric.measuredOn);
      // Natural key (user, measuredOn): keep the existing row id on conflict.
      const saved: BodyMetric = { ...metric, userId: this.userId, id: existing?.id ?? metric.id };
      doc.bodyMetrics = upsertBy(doc.bodyMetrics, saved, (m) => m.measuredOn === saved.measuredOn);
      return saved;
    });
  }

  async deleteBodyMetric(id: string): Promise<void> {
    this.update((doc) => {
      doc.bodyMetrics = doc.bodyMetrics.filter((m) => m.id !== id);
    });
  }

  // -------------------------------------------------------------------------
  // Progress photos (account-only)
  // -------------------------------------------------------------------------

  async listPhotos(): Promise<ProgressPhoto[]> {
    return [];
  }

  async uploadPhoto(
    file: Blob,
    meta: Pick<ProgressPhoto, "takenOn" | "pose" | "note">,
  ): Promise<ProgressPhoto> {
    void file;
    void meta;
    throw new Error(PHOTOS_NEED_ACCOUNT);
  }

  async getPhotoUrl(photo: ProgressPhoto): Promise<string> {
    void photo;
    throw new Error(PHOTOS_NEED_ACCOUNT);
  }

  async deletePhoto(photo: ProgressPhoto): Promise<void> {
    void photo;
    throw new Error(PHOTOS_NEED_ACCOUNT);
  }

  // -------------------------------------------------------------------------
  // Nutrition
  // -------------------------------------------------------------------------

  /** Oldest first: by date, then by creation time. */
  async listFoodEntries(range: DateRange): Promise<FoodEntry[]> {
    return this.read()
      .foodEntries.filter((f) => inRange(f.eatenOn, range))
      .sort((a, b) => a.eatenOn.localeCompare(b.eatenOn) || a.createdAt.localeCompare(b.createdAt));
  }

  async saveFoodEntry(entry: FoodEntry): Promise<FoodEntry> {
    return this.update((doc) => {
      const saved: FoodEntry = { ...entry, userId: this.userId };
      doc.foodEntries = upsertBy(doc.foodEntries, saved, (f) => f.id === saved.id);
      return saved;
    });
  }

  async deleteFoodEntry(id: string): Promise<void> {
    this.update((doc) => {
      doc.foodEntries = doc.foodEntries.filter((f) => f.id !== id);
    });
  }

  /** Alphabetical by name. */
  async listSavedMeals(): Promise<SavedMeal[]> {
    return this.read().savedMeals.sort((a, b) => a.name.localeCompare(b.name));
  }

  async saveSavedMeal(meal: SavedMeal): Promise<SavedMeal> {
    return this.update((doc) => {
      const saved: SavedMeal = { ...meal, userId: this.userId };
      doc.savedMeals = upsertBy(doc.savedMeals, saved, (m) => m.id === saved.id);
      return saved;
    });
  }

  async deleteSavedMeal(id: string): Promise<void> {
    this.update((doc) => {
      doc.savedMeals = doc.savedMeals.filter((m) => m.id !== id);
      // Like ON DELETE SET NULL: entries logged from the meal keep their values.
      doc.foodEntries = doc.foodEntries.map((f) => (f.savedMealId === id ? { ...f, savedMealId: null } : f));
    });
  }

  // -------------------------------------------------------------------------
  // Supplements & daily log
  // -------------------------------------------------------------------------

  /** Insertion order (the order the user added them). */
  async listSupplements(): Promise<UserSupplement[]> {
    return this.read().supplements;
  }

  async saveSupplement(s: UserSupplement): Promise<UserSupplement> {
    return this.update((doc) => {
      const saved: UserSupplement = { ...s, userId: this.userId };
      doc.supplements = upsertBy(doc.supplements, saved, (x) => x.id === saved.id);
      return saved;
    });
  }

  async deleteSupplement(id: string): Promise<void> {
    this.update((doc) => {
      doc.supplements = doc.supplements.filter((s) => s.id !== id);
      doc.dailyLogs = doc.dailyLogs.map((l) =>
        l.supplementsTaken.includes(id)
          ? { ...l, supplementsTaken: l.supplementsTaken.filter((x) => x !== id) }
          : l,
      );
    });
  }

  /** Returns an empty log (not persisted) when the day has none yet. */
  async getDailyLog(date: string): Promise<DailyLog> {
    const found = this.read().dailyLogs.find((l) => l.logDate === date);
    return found ?? { userId: this.userId, logDate: date, waterMl: 0, supplementsTaken: [] };
  }

  /** Oldest first. */
  async listDailyLogs(range: DateRange): Promise<DailyLog[]> {
    return this.read()
      .dailyLogs.filter((l) => inRange(l.logDate, range))
      .sort(byAsc((l: DailyLog) => l.logDate));
  }

  async saveDailyLog(log: DailyLog): Promise<DailyLog> {
    return this.update((doc) => {
      const saved: DailyLog = {
        ...log,
        userId: this.userId,
        waterMl: Math.max(0, Math.round(log.waterMl)),
        supplementsTaken: Array.from(new Set(log.supplementsTaken)),
      };
      doc.dailyLogs = upsertBy(doc.dailyLogs, saved, (l) => l.logDate === saved.logDate);
      return saved;
    });
  }

  // -------------------------------------------------------------------------
  // Recovery
  // -------------------------------------------------------------------------

  /** Oldest first. */
  async listRecoveryCheckins(range?: DateRange): Promise<RecoveryCheckin[]> {
    return this.read()
      .recoveryCheckins.filter((c) => inRange(c.checkinDate, range))
      .sort(byAsc((c: RecoveryCheckin) => c.checkinDate));
  }

  async saveRecoveryCheckin(c: RecoveryCheckin): Promise<RecoveryCheckin> {
    return this.update((doc) => {
      const existing = doc.recoveryCheckins.find((x) => x.checkinDate === c.checkinDate);
      const saved: RecoveryCheckin = { ...c, userId: this.userId, id: existing?.id ?? c.id };
      doc.recoveryCheckins = upsertBy(
        doc.recoveryCheckins,
        saved,
        (x) => x.checkinDate === saved.checkinDate,
      );
      return saved;
    });
  }

  // -------------------------------------------------------------------------
  // Privacy
  // -------------------------------------------------------------------------

  async exportAll(): Promise<ExportBundle> {
    const doc = this.read();
    return {
      exportedAt: nowIso(),
      mode: this.mode,
      profile: doc.profile,
      programs: [...doc.programs].sort(byAsc((p: Program) => p.createdAt)),
      sessions: [...doc.sessions]
        .sort(byDesc((s: WorkoutSession) => s.startedAt))
        .map((s) => this.withSets(doc, s)),
      bodyMetrics: [...doc.bodyMetrics].sort(byAsc((m: BodyMetric) => m.measuredOn)),
      foodEntries: [...doc.foodEntries].sort(
        (a, b) => a.eatenOn.localeCompare(b.eatenOn) || a.createdAt.localeCompare(b.createdAt),
      ),
      savedMeals: [...doc.savedMeals],
      supplements: [...doc.supplements],
      dailyLogs: [...doc.dailyLogs].sort(byAsc((l: DailyLog) => l.logDate)),
      recoveryCheckins: [...doc.recoveryCheckins].sort(byAsc((c: RecoveryCheckin) => c.checkinDate)),
      photos: [],
    };
  }

  async deleteAllData(): Promise<void> {
    try {
      this.storage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      /* nothing stored, nothing to delete */
    }
  }
}
