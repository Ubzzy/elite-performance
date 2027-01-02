/**
 * Read cache for the signed-in store, so the app opens and a workout can start
 * with no signal.
 *
 * The last good answer to the reads the training screens need is kept in
 * localStorage under a key that includes the user id ("ep-cache:<userId>").
 * When a read fails (offline, timeout, server error) and a saved answer
 * exists, the saved answer is returned instead of the error. Writes are not
 * cached here: workout writes go through the pending queue, and other writes
 * fail visibly as before.
 *
 * Accounts: one account's cache is never read for another (the key carries
 * the id), and signing out removes it (provider.tsx).
 */
import { pendingFor, type StorageLike } from "@/lib/training/pending-queue";
import type { Program, SessionWithSets, WeekChange } from "@/lib/types";

import type { DataStore } from "./store";

export const CACHE_PREFIX = "ep-cache:";
const MAX_ENTRY_CHARS = 250_000;
const MAX_ENTRIES = 80;

/** Reads served from the cache when the network fails. */
const CACHED_READS = new Set([
  "getProfile",
  "getActiveProgram",
  "listPrograms",
  "listSessions",
  "getSession",
  "listExerciseHistory",
  "listBodyMetrics",
  "listRecoveryCheckins",
  "listFoodEntries",
  "listSavedMeals",
  "listSupplements",
  "getDailyLog",
  "listDailyLogs",
]);

interface CacheDoc {
  version: 1;
  entries: Record<string, { at: string; value: unknown }>;
}

/** Every key in a storage area (localStorage, or the in-memory stand-in used in tests). */
function storageKeys(storage: StorageLike): string[] {
  const all = storage as StorageLike & {
    length?: number;
    key?: (i: number) => string | null;
    dump?: () => Record<string, string>;
  };
  if (typeof all.length === "number" && all.key) {
    const out: string[] = [];
    for (let i = 0; i < all.length; i++) {
      const k = all.key(i);
      if (k) out.push(k);
    }
    return out;
  }
  return all.dump ? Object.keys(all.dump()) : [];
}

export function cacheKey(userId: string): string {
  return CACHE_PREFIX + userId;
}

function readDoc(storage: StorageLike, userId: string): CacheDoc {
  try {
    const raw = storage.getItem(cacheKey(userId));
    if (raw) {
      const doc = JSON.parse(raw) as CacheDoc;
      if (doc && doc.version === 1 && doc.entries && typeof doc.entries === "object") return doc;
    }
  } catch {
    /* unreadable: start empty */
  }
  return { version: 1, entries: {} };
}

function writeDoc(storage: StorageLike, userId: string, doc: CacheDoc): void {
  const keys = Object.keys(doc.entries);
  if (keys.length > MAX_ENTRIES) {
    keys
      .sort((a, b) => doc.entries[a]!.at.localeCompare(doc.entries[b]!.at))
      .slice(0, keys.length - MAX_ENTRIES)
      .forEach((k) => delete doc.entries[k]);
  }
  try {
    storage.setItem(cacheKey(userId), JSON.stringify(doc));
  } catch {
    // Storage full: drop the oldest half and try once more, else give up quietly.
    const sorted = Object.keys(doc.entries).sort((a, b) =>
      doc.entries[a]!.at.localeCompare(doc.entries[b]!.at),
    );
    sorted.slice(0, Math.ceil(sorted.length / 2)).forEach((k) => delete doc.entries[k]);
    try {
      storage.setItem(cacheKey(userId), JSON.stringify(doc));
    } catch {
      /* no room: reads simply aren't cached */
    }
  }
}

/** Removes every saved read for a user (on sign-out). */
export function clearReadCache(storage: StorageLike, userId?: string | null): void {
  try {
    if (userId) {
      storage.removeItem(cacheKey(userId));
      storage.removeItem(WARM_KEY + userId);
      return;
    }
    storageKeys(storage)
      .filter((k) => k.startsWith(CACHE_PREFIX) || k.startsWith(WARM_KEY))
      .forEach((k) => storage.removeItem(k));
  } catch {
    /* storage blocked */
  }
}

/** Removes saved reads of any account other than `keepUserId` (another account signed in here). */
export function clearOtherReadCaches(storage: StorageLike, keepUserId: string): void {
  try {
    storageKeys(storage)
      .filter((k) => (k.startsWith(CACHE_PREFIX) || k.startsWith(WARM_KEY)) && !k.endsWith(":" + keepUserId))
      .forEach((k) => storage.removeItem(k));
  } catch {
    /* storage blocked */
  }
}

/** Adds workouts that so far exist only in the pending queue (started offline). */
export function overlayPendingSessions(
  list: SessionWithSets[],
  storage: StorageLike,
  userId: string,
): SessionWithSets[] {
  const pending = pendingFor(storage, userId);
  if (pending.length === 0) return list;
  const byId = new Map(list.map((s) => [s.session.id, { session: s.session, sets: [...s.sets] }]));
  for (const e of pending) {
    const op = e.op;
    if (op.kind === "session") {
      const cur = byId.get(op.session.id);
      byId.set(op.session.id, { session: op.session, sets: cur?.sets ?? [] });
    }
  }
  for (const e of pending) {
    const op = e.op;
    if (op.kind === "set") {
      const cur = byId.get(op.set.sessionId);
      if (!cur) continue;
      const i = cur.sets.findIndex((s) => s.id === op.set.id);
      if (i >= 0) cur.sets[i] = op.set;
      else cur.sets.push(op.set);
    } else if (op.kind === "delete_set") {
      const cur = byId.get(op.sessionId);
      if (cur) cur.sets = cur.sets.filter((s) => s.id !== op.id);
    }
  }
  return [...byId.values()].sort((a, b) => b.session.startedAt.localeCompare(a.session.startedAt));
}

// ---------------------------------------------------------------------------
// This week's schedule changes saved while offline
// ---------------------------------------------------------------------------

export const PENDING_WEEK_KEY = "ep-pending-week:";

interface PendingWeek {
  programId: string;
  weekChanges: WeekChange[];
  at: string;
}

/** True for an error that means the request never reached the server. */
function isNetworkFailure(err: unknown): boolean {
  const text = (e: unknown) =>
    (e instanceof Error ? e.message : String((e as { message?: unknown })?.message ?? "")).toLowerCase();
  const cause = err instanceof Error ? err.cause : undefined;
  return [err, cause].some((e) => {
    const m = text(e);
    return (
      e instanceof TypeError ||
      m.includes("failed to fetch") ||
      m.includes("fetch failed") ||
      m.includes("network")
    );
  });
}

export function readPendingWeek(storage: StorageLike, userId: string): PendingWeek | null {
  try {
    const raw = storage.getItem(PENDING_WEEK_KEY + userId);
    if (!raw) return null;
    const v = JSON.parse(raw) as PendingWeek;
    return v && typeof v.programId === "string" && Array.isArray(v.weekChanges) ? v : null;
  } catch {
    return null;
  }
}

function writePendingWeek(storage: StorageLike, userId: string, pending: PendingWeek | null): void {
  try {
    if (pending) storage.setItem(PENDING_WEEK_KEY + userId, JSON.stringify(pending));
    else storage.removeItem(PENDING_WEEK_KEY + userId);
  } catch {
    /* storage full or blocked: the change stays on screen until reload */
  }
}

/** A program with this week's changes that haven't reached the server yet laid over it. */
export function overlayPendingWeek<T extends Program | null>(
  program: T,
  storage: StorageLike,
  userId: string,
): T {
  const pending = readPendingWeek(storage, userId);
  if (!program || !pending || pending.programId !== program.id) return program;
  return { ...program, weekChanges: pending.weekChanges };
}

export interface OfflineCacheEvents {
  /** Called when a read was answered from the cache because the network failed. */
  onStale?: (method: string) => void;
}

export interface OfflineCacheOptions extends OfflineCacheEvents {
  /** How long a read may take before a saved answer is used instead. */
  timeoutMs?: number;
  /** Whether the browser says it's online (navigator.onLine). */
  isOnline?: () => boolean;
}

/** On a weak signal, answer from the saved copy after this long. */
export const READ_TIMEOUT_MS = 4000;

const defaultOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;

/**
 * Wraps a store so the listed reads fall back to their last good answer.
 * Every other property passes straight through, including the optional
 * version-check methods the pending queue uses.
 *
 * - Offline: a saved answer is returned at once, without touching the network
 *   (a Supabase request would first wait on a token refresh).
 * - Online: the request runs; if it fails, or takes longer than `timeoutMs`
 *   while a saved answer exists, the saved answer is used.
 * - A reply that arrives late still updates the cache, unless a newer reply
 *   has been saved meanwhile. Saved answers are server data only: unsynced
 *   workout changes are laid over them when read, so a late reply can never
 *   hide a newer local edit.
 */
export function withReadCache(
  store: DataStore,
  storage: StorageLike,
  options: OfflineCacheOptions = {},
): DataStore {
  const userId = store.userId;
  const timeoutMs = options.timeoutMs ?? READ_TIMEOUT_MS;
  const isOnline = options.isOnline ?? defaultOnline;
  const finish = (prop: string, value: unknown) => {
    if (prop === "listSessions") return overlayPendingSessions(value as SessionWithSets[], storage, userId);
    if (prop === "getActiveProgram") return overlayPendingWeek(value as Program | null, storage, userId);
    if (prop === "listPrograms")
      return (value as Program[]).map((p) => overlayPendingWeek(p, storage, userId));
    return value;
  };

  /** Sends a week change saved offline once a fresh program read shows the network is back. */
  let flushing = false;
  const flushPendingWeek = () => {
    const pending = readPendingWeek(storage, userId);
    if (!pending || flushing || !isOnline()) return;
    flushing = true;
    store
      .saveWeekChanges(pending.programId, pending.weekChanges)
      .then(() => {
        // Only clear it when nothing newer was saved while this one was out.
        if (readPendingWeek(storage, userId)?.at === pending.at) writePendingWeek(storage, userId, null);
      })
      .catch(() => undefined)
      .finally(() => {
        flushing = false;
      });
  };

  return new Proxy(store, {
    get(target, prop) {
      const value: unknown = Reflect.get(target, prop, target);
      if (typeof value !== "function") return value;
      const fn = (value as (...a: unknown[]) => unknown).bind(target);
      if (prop === "saveWeekChanges") {
        return async (programId: string, weekChanges: WeekChange[]) => {
          // Kept on this device and sent on a later program read; shown from the saved plan meanwhile.
          const keepOffline = (err?: unknown) => {
            writePendingWeek(storage, userId, { programId, weekChanges, at: new Date().toISOString() });
            options.onStale?.(prop);
            const program = readDoc(storage, userId).entries["getActiveProgram:[]"]?.value as Program | null;
            if (program?.id === programId) return { ...program, weekChanges };
            throw (
              err ?? new Error("You're offline. This change is saved on this device and will sync later.")
            );
          };
          if (!isOnline()) return keepOffline();
          try {
            const saved = (await fn(programId, weekChanges)) as Program;
            if (readPendingWeek(storage, userId)?.programId === programId)
              writePendingWeek(storage, userId, null);
            return saved;
          } catch (err) {
            // A dropped connection keeps the change on this device; a real refusal is shown.
            if (isOnline() && !isNetworkFailure(err)) throw err;
            return keepOffline(err);
          }
        };
      }
      if (typeof prop !== "string" || !CACHED_READS.has(prop)) return fn;
      return async (...args: unknown[]) => {
        const key = `${prop}:${JSON.stringify(args)}`;
        const saved = readDoc(storage, userId).entries[key];
        const fallback = () => {
          options.onStale?.(prop);
          return finish(prop, saved!.value);
        };
        if (saved && !isOnline()) return fallback();

        const startedAt = new Date().toISOString();
        const request = (fn(...args) as Promise<unknown>).then((result) => {
          const json = JSON.stringify(result ?? null);
          if (json.length <= MAX_ENTRY_CHARS) {
            const doc = readDoc(storage, userId);
            const current = doc.entries[key];
            // Keep a newer answer that another request saved while this one was out.
            if (!current || current.at <= startedAt) {
              doc.entries[key] = { at: startedAt, value: result ?? null };
              writeDoc(storage, userId, doc);
            }
          }
          if (prop === "getActiveProgram") {
            // This reply may predate the change being sent, so show the change on it, then send it.
            const shown = overlayPendingWeek(result as Program | null, storage, userId);
            flushPendingWeek();
            return shown;
          }
          return result;
        });

        if (!saved) {
          try {
            return finish(prop, await request);
          } catch (err) {
            if (prop === "listSessions" && pendingFor(storage, userId).length > 0) {
              options.onStale?.(prop);
              return overlayPendingSessions([], storage, userId);
            }
            throw err;
          }
        }

        let timer: ReturnType<typeof setTimeout> | undefined;
        const late = Symbol("late");
        const timeout = new Promise<typeof late>((resolve) => {
          timer = setTimeout(() => resolve(late), timeoutMs);
        });
        try {
          const result = await Promise.race([request, timeout]);
          if (result === late) {
            request.catch(() => undefined); // finishes in the background
            return fallback();
          }
          return finish(prop, result);
        } catch {
          return fallback();
        } finally {
          clearTimeout(timer);
        }
      };
    },
  });
}

const WARM_KEY = "ep-cache-warmed:";
const WARM_EVERY_MS = 6 * 60 * 60 * 1000;

/**
 * Loads, while online, what starting any planned workout needs offline: the
 * plan, recent sessions and the history the set suggestions use. Runs in the
 * background at most every six hours per account.
 */
export async function warmReadCache(
  store: DataStore,
  storage: StorageLike,
  now: Date = new Date(),
): Promise<void> {
  if (store.mode !== "supabase") return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  try {
    const last = Number(storage.getItem(WARM_KEY + store.userId) ?? 0);
    if (now.getTime() - last < WARM_EVERY_MS) return;
  } catch {
    return;
  }
  try {
    const [program] = await Promise.all([store.getActiveProgram(), store.listSessions({ limit: 10 })]);
    const ids = [...new Set((program?.plan.days ?? []).flatMap((d) => d.exercises.map((e) => e.exerciseId)))];
    // Same arguments as createSessionFromDay, so these exact reads are cached.
    for (const id of ids) await store.listExerciseHistory(id, 20).catch(() => undefined);
    storage.setItem(WARM_KEY + store.userId, String(now.getTime()));
  } catch {
    /* try again next time */
  }
}
