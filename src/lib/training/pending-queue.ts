/**
 * Unsynced-writes queue for the workout logger.
 *
 * Every edit is written here (localStorage key `ep-pending-sets`) before it is
 * sent to the DataStore, so a dropped connection, a closed tab or a crash never
 * loses a logged set. Entries are keyed by record id and carry a revision
 * number: a flush only removes an entry if it still has the revision that was
 * sent, so edits made while a save is in flight are kept and sent next time.
 *
 * Because session and set ids are client-generated UUIDs and the DataStore
 * writes are upserts, sending the same entry twice is harmless; retries are
 * idempotent.
 *
 * This module is pure apart from the injected storage and store, which keeps
 * it easy to unit test.
 */
import type { WorkoutSession, WorkoutSet } from "@/lib/types";

export const PENDING_KEY = "ep-pending-sets";

/** Minimal Storage surface (window.localStorage satisfies it). */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type PendingOp =
  | { kind: "session"; session: WorkoutSession }
  | { kind: "set"; set: WorkoutSet }
  | { kind: "delete_set"; id: string; sessionId: string; userId: string };

export interface PendingEntry {
  /** `session:<id>`, `set:<id>` or `delete_set:<id>`. */
  key: string;
  op: PendingOp;
  /** Bumped on every enqueue of the same key. */
  rev: number;
  /** Failed send attempts since the last successful one. */
  attempts: number;
  lastError: string | null;
  queuedAt: string;
}

interface QueueDoc {
  version: 1;
  entries: PendingEntry[];
}

/** The subset of DataStore the queue needs. */
export interface SyncTarget {
  saveSession(session: WorkoutSession): Promise<unknown>;
  saveSets(sets: WorkoutSet[]): Promise<void>;
  deleteSet(setId: string): Promise<void>;
}

export function entryKey(op: PendingOp): string {
  switch (op.kind) {
    case "session":
      return `session:${op.session.id}`;
    case "set":
      return `set:${op.set.id}`;
    case "delete_set":
      return `delete_set:${op.id}`;
  }
}

function opUserId(op: PendingOp): string {
  switch (op.kind) {
    case "session":
      return op.session.userId;
    case "set":
      return op.set.userId;
    case "delete_set":
      return op.userId;
  }
}

function opSessionId(op: PendingOp): string {
  switch (op.kind) {
    case "session":
      return op.session.id;
    case "set":
      return op.set.sessionId;
    case "delete_set":
      return op.sessionId;
  }
}

function isEntry(value: unknown): value is PendingEntry {
  if (!value || typeof value !== "object") return false;
  const e = value as Partial<PendingEntry>;
  return (
    typeof e.key === "string" &&
    typeof e.rev === "number" &&
    !!e.op &&
    typeof e.op === "object" &&
    (e.op.kind === "session" || e.op.kind === "set" || e.op.kind === "delete_set")
  );
}

/** Reads the queue. Corrupt or unreadable storage yields an empty queue. */
export function readQueue(storage: StorageLike): PendingEntry[] {
  let raw: string | null;
  try {
    raw = storage.getItem(PENDING_KEY);
  } catch {
    return [];
  }
  if (!raw) return [];
  try {
    const doc = JSON.parse(raw) as Partial<QueueDoc>;
    if (!doc || !Array.isArray(doc.entries)) return [];
    return doc.entries.filter(isEntry).map((e) => ({
      ...e,
      attempts: typeof e.attempts === "number" ? e.attempts : 0,
      lastError: typeof e.lastError === "string" ? e.lastError : null,
    }));
  } catch {
    return [];
  }
}

function writeQueue(storage: StorageLike, entries: PendingEntry[]): void {
  try {
    if (entries.length === 0) storage.removeItem(PENDING_KEY);
    else storage.setItem(PENDING_KEY, JSON.stringify({ version: 1, entries } satisfies QueueDoc));
  } catch {
    // Storage full or blocked: the in-memory state still holds the edit and the
    // direct save still runs; we simply lose the crash-safety net.
  }
}

/**
 * Adds or replaces the pending write for a record. A set deletion cancels a
 * pending upsert of the same set (and vice versa), so the latest intent wins.
 */
export function enqueue(storage: StorageLike, op: PendingOp, now: Date = new Date()): PendingEntry {
  const entries = readQueue(storage);
  const key = entryKey(op);
  const opposite =
    op.kind === "set" ? `delete_set:${op.set.id}` : op.kind === "delete_set" ? `set:${op.id}` : null;
  const existing = entries.find((e) => e.key === key);
  const entry: PendingEntry = {
    key,
    op,
    rev: (existing?.rev ?? 0) + 1,
    attempts: existing?.attempts ?? 0,
    lastError: existing?.lastError ?? null,
    queuedAt: existing?.queuedAt ?? now.toISOString(),
  };
  const next = entries.filter((e) => e.key !== key && e.key !== opposite);
  next.push(entry);
  writeQueue(storage, next);
  return entry;
}

/** Removes entries that were sent successfully, unless they changed since. */
export function markFlushed(storage: StorageLike, sent: Pick<PendingEntry, "key" | "rev">[]): void {
  if (sent.length === 0) return;
  const sentRev = new Map(sent.map((s) => [s.key, s.rev]));
  const entries = readQueue(storage).filter((e) => sentRev.get(e.key) !== e.rev);
  writeQueue(storage, entries);
}

/** Records a failed attempt for the given keys (entries stay queued). */
export function markFailed(storage: StorageLike, keys: string[], error: string): void {
  if (keys.length === 0) return;
  const set = new Set(keys);
  const entries = readQueue(storage).map((e) =>
    set.has(e.key) ? { ...e, attempts: e.attempts + 1, lastError: error } : e,
  );
  writeQueue(storage, entries);
}

/** Pending entries for one user, optionally narrowed to one session. */
export function pendingFor(storage: StorageLike, userId: string, sessionId?: string): PendingEntry[] {
  return readQueue(storage).filter(
    (e) => opUserId(e.op) === userId && (sessionId === undefined || opSessionId(e.op) === sessionId),
  );
}

/** Drops every pending write for a session (used after the session is deleted). */
export function dropSession(storage: StorageLike, userId: string, sessionId: string): void {
  const entries = readQueue(storage).filter(
    (e) => !(opUserId(e.op) === userId && opSessionId(e.op) === sessionId),
  );
  writeQueue(storage, entries);
}

export interface FlushResult {
  /** Keys that were saved (their entry may remain if it changed in flight). */
  saved: string[];
  failed: string[];
  error: string | null;
}

function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return "Couldn't save";
}

/**
 * Sends one user's pending writes: sessions first (sets reference them), then
 * set upserts in one batch, then deletions. A session that fails to save holds
 * back its sets so they are never sent without their parent.
 */
export async function flushQueue(
  storage: StorageLike,
  target: SyncTarget,
  userId: string,
): Promise<FlushResult> {
  const snapshot = pendingFor(storage, userId);
  const result: FlushResult = { saved: [], failed: [], error: null };
  if (snapshot.length === 0) return result;

  const fail = (entries: PendingEntry[], err: unknown) => {
    const message = errorMessage(err);
    result.error = message;
    result.failed.push(...entries.map((e) => e.key));
    markFailed(
      storage,
      entries.map((e) => e.key),
      message,
    );
  };
  const succeed = (entries: PendingEntry[]) => {
    result.saved.push(...entries.map((e) => e.key));
    markFlushed(storage, entries);
  };

  const sessions = snapshot.filter((e) => e.op.kind === "session");
  const blockedSessions = new Set<string>();
  for (const entry of sessions) {
    if (entry.op.kind !== "session") continue;
    try {
      await target.saveSession(entry.op.session);
      succeed([entry]);
    } catch (err) {
      blockedSessions.add(entry.op.session.id);
      fail([entry], err);
    }
  }

  const sets = snapshot.filter((e) => e.op.kind === "set");
  const blockedSets = sets.filter((e) => e.op.kind === "set" && blockedSessions.has(e.op.set.sessionId));
  if (blockedSets.length > 0) fail(blockedSets, new Error("Waiting for the workout to save"));
  const sendable = sets.filter((e) => !blockedSets.includes(e));
  if (sendable.length > 0) {
    try {
      await target.saveSets(sendable.flatMap((e) => (e.op.kind === "set" ? [e.op.set] : [])));
      succeed(sendable);
    } catch (err) {
      fail(sendable, err);
    }
  }

  for (const entry of snapshot.filter((e) => e.op.kind === "delete_set")) {
    if (entry.op.kind !== "delete_set") continue;
    try {
      await target.deleteSet(entry.op.id);
      succeed([entry]);
    } catch (err) {
      fail([entry], err);
    }
  }

  return result;
}

/**
 * Overlays pending writes on a server copy of a session so offline edits show
 * after a reload. Returns null when neither the server nor the queue knows it.
 */
export function mergePending(
  server: { session: WorkoutSession; sets: WorkoutSet[] } | null,
  pending: PendingEntry[],
): { session: WorkoutSession; sets: WorkoutSet[] } | null {
  let session = server?.session ?? null;
  const sets = new Map((server?.sets ?? []).map((s) => [s.id, s]));
  for (const entry of pending) {
    const op = entry.op;
    if (op.kind === "session") session = op.session;
    else if (op.kind === "set") sets.set(op.set.id, op.set);
    else sets.delete(op.id);
  }
  if (!session) return null;
  const sessionId = session.id;
  return {
    session,
    sets: [...sets.values()]
      .filter((s) => s.sessionId === sessionId)
      .sort((a, b) => a.exerciseOrder - b.exerciseOrder || a.setNumber - b.setNumber),
  };
}

/** In-memory StorageLike, for tests and environments without localStorage. */
export function memoryStorage(initial: Record<string, string> = {}): StorageLike & {
  dump(): Record<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    dump: () => Object.fromEntries(data),
  };
}
