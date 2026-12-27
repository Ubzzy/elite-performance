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
import type { SessionWithSets } from "@/lib/types";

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
  const finish = (prop: string, value: unknown) =>
    prop === "listSessions" ? overlayPendingSessions(value as SessionWithSets[], storage, userId) : value;

  return new Proxy(store, {
    get(target, prop) {
      const value: unknown = Reflect.get(target, prop, target);
      if (typeof value !== "function") return value;
      const fn = (value as (...a: unknown[]) => unknown).bind(target);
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
