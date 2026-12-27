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
 * Replays after a delay (an entry that already failed once, or that waited
 * longer than REPLAY_AFTER_MS) are guarded when the target supports it: the
 * server copy is read first, and the write only goes through if the row is
 * unchanged since that read (a conditional update on updated_at). If another
 * device changed the row after the local edit, the entry is held as a conflict
 * and nothing is overwritten until the user picks which version to keep.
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
  /** Time of the latest local edit (missing on entries written by older versions). */
  editedAt?: string;
  /** Set when the server copy changed after this edit; the entry is not sent until resolved. */
  conflict?: PendingConflict | null;
  /** After "keep mine": the server version the user chose to replace; the write is conditional on it. */
  baseUpdatedAt?: string | null;
  /**
   * The last version of this record this device sent. If its reply was lost
   * (or the send ran past its time limit) and the record was edited again, a
   * server copy equal to this is this device's own save, not another device's.
   */
  lastSent?: WorkoutSession | WorkoutSet | null;
  /**
   * Set when the server refused this exact record (a value it won't store).
   * It stays on the device but isn't sent again until it's edited.
   */
  refused?: string | null;
}

export interface PendingConflict {
  /** The server's version at the time the conflict was found. */
  server: WorkoutSession | WorkoutSet;
  serverUpdatedAt: string;
  detectedAt: string;
}

/** Entries older than this are replayed with a version check. */
export const REPLAY_AFTER_MS = 30_000;

export interface ServerVersion<T> {
  value: T;
  updatedAt: string;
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
  /** Optional version checks (the Supabase store has them; the demo store doesn't need them). */
  sessionVersions?(ids: string[]): Promise<Map<string, ServerVersion<WorkoutSession>>>;
  setVersions?(ids: string[]): Promise<Map<string, ServerVersion<WorkoutSet>>>;
  /** Writes only if the row's updated_at still equals `expected`. False means it changed. */
  saveSessionIfUnchanged?(session: WorkoutSession, expected: string): Promise<boolean>;
  saveSetIfUnchanged?(set: WorkoutSet, expected: string): Promise<boolean>;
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
      conflict: e.conflict && typeof e.conflict === "object" ? e.conflict : null,
      refused: typeof e.refused === "string" ? e.refused : null,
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
    editedAt: now.toISOString(),
    // A new local edit keeps an open conflict open: the user still has to choose.
    conflict: existing?.conflict ?? null,
    baseUpdatedAt: existing?.baseUpdatedAt ?? null,
    lastSent: existing?.lastSent ?? null,
    // An edit is a new value, so a refused record gets another try.
    refused: null,
  };
  const next = entries.filter((e) => e.key !== key && e.key !== opposite);
  next.push(entry);
  writeQueue(storage, next);
  return entry;
}

/**
 * Removes entries that were sent successfully. An entry edited while its send
 * was in flight stays, now based on the version just saved: its queue time and
 * attempt count restart, so the next send isn't mistaken for a clash with this
 * device's own save.
 */
export function markFlushed(
  storage: StorageLike,
  sent: Pick<PendingEntry, "key" | "rev">[],
  now: Date = new Date(),
): void {
  if (sent.length === 0) return;
  const sentRev = new Map(sent.map((s) => [s.key, s.rev]));
  const entries = readQueue(storage)
    .filter((e) => sentRev.get(e.key) !== e.rev)
    .map((e) =>
      sentRev.has(e.key)
        ? { ...e, queuedAt: now.toISOString(), attempts: 0, lastError: null, baseUpdatedAt: null }
        : e,
    );
  writeQueue(storage, entries);
}

/** Notes what is about to be sent for each entry (see PendingEntry.lastSent). */
function markSending(storage: StorageLike, entries: PendingEntry[]): void {
  if (entries.length === 0) return;
  const byKey = new Map(entries.map((e) => [e.key, e]));
  writeQueue(
    storage,
    readQueue(storage).map((e) => {
      const sent = byKey.get(e.key);
      if (!sent) return e;
      const value =
        sent.op.kind === "session" ? sent.op.session : sent.op.kind === "set" ? sent.op.set : null;
      return { ...e, lastSent: value };
    }),
  );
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

/** Drops every pending write for a user (sign-out with "delete"). */
export function dropUserPending(storage: StorageLike, userId: string): void {
  writeQueue(
    storage,
    readQueue(storage).filter((e) => opUserId(e.op) !== userId),
  );
}

export interface FlushResult {
  /** Keys that were saved (their entry may remain if it changed in flight). */
  saved: string[];
  failed: string[];
  /** Keys held because the server copy changed after the local edit. */
  conflicts: string[];
  /** Keys the server refused for their values; kept on the device, not retried until edited. */
  refused: string[];
  error: string | null;
}

/** What the person sees on a record the server won't store. */
export const REFUSED_MESSAGE = "Not saved: a number here is outside what can be stored. Change it to save.";

/**
 * The server refused the values themselves (a check or type rule), so sending
 * the same record again can never work. Network, sign-in and permission errors
 * are not refusals: those are retried.
 */
export function isRefusal(err: unknown): boolean {
  const codes = new Set(["23514", "22003", "22P02", "23502"]);
  let e: unknown = err;
  for (let i = 0; i < 3 && e && typeof e === "object"; i++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string" && codes.has(code)) return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}

/** Marks records as refused by the server; they stay queued but aren't sent until edited. */
export function markRefused(storage: StorageLike, keys: string[], message: string = REFUSED_MESSAGE): void {
  if (keys.length === 0) return;
  const set = new Set(keys);
  writeQueue(
    storage,
    readQueue(storage).map((e) => (set.has(e.key) ? { ...e, refused: message, lastError: message } : e)),
  );
}

/** Refused records for one user. */
export function refusedFor(storage: StorageLike, userId: string): PendingEntry[] {
  return pendingFor(storage, userId).filter((e) => !!e.refused);
}

/** Records that will still be sent (not held by a conflict or a refusal). */
export function sendableFor(storage: StorageLike, userId: string): PendingEntry[] {
  return pendingFor(storage, userId).filter((e) => !e.conflict && !e.refused);
}

function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return "Couldn't save";
}

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Fields that matter when comparing two versions (timestamps the server sets are ignored). */
function comparable(value: WorkoutSession | WorkoutSet): string {
  const { updatedAt: _ignored, ...rest } = value as WorkoutSet;
  void _ignored;
  // Timestamps come back from Postgres as "…+00:00" with microseconds; compare instants.
  const norm = Object.fromEntries(
    Object.entries(rest).map(([k, v]) => [
      k,
      typeof v === "string" && ISO_RE.test(v) && !Number.isNaN(Date.parse(v)) ? Date.parse(v) : v,
    ]),
  );
  return JSON.stringify(norm, Object.keys(norm).sort());
}

export function sameContent(a: WorkoutSession | WorkoutSet, b: WorkoutSession | WorkoutSet): boolean {
  return comparable(a) === comparable(b);
}

/**
 * An entry is guarded when it has waited: judged by when it was first queued
 * (not by its latest edit, which can be seconds old on a set first changed
 * long ago while offline), by a failed attempt, or after "keep mine".
 */
function needsGuard(entry: PendingEntry, now: Date): boolean {
  return (
    !!entry.baseUpdatedAt ||
    entry.attempts > 0 ||
    now.getTime() - Date.parse(entry.queuedAt) > REPLAY_AFTER_MS
  );
}

function setConflict(
  storage: StorageLike,
  entry: PendingEntry,
  server: ServerVersion<WorkoutSession | WorkoutSet>,
  now: Date,
) {
  const entries = readQueue(storage).map((e) =>
    e.key === entry.key && e.rev === entry.rev
      ? {
          ...e,
          conflict: {
            server: server.value,
            serverUpdatedAt: server.updatedAt,
            detectedAt: now.toISOString(),
          },
          baseUpdatedAt: null,
        }
      : e,
  );
  writeQueue(storage, entries);
}

/**
 * Sends one user's pending writes: sessions first (sets reference them), then
 * set upserts, then deletions. A session that fails to save holds back its
 * sets so they are never sent without their parent. Entries with an open
 * conflict are skipped.
 */
export async function flushQueue(
  storage: StorageLike,
  target: SyncTarget,
  userId: string,
  now: Date = new Date(),
): Promise<FlushResult> {
  const snapshot = sendableFor(storage, userId);
  const result: FlushResult = { saved: [], failed: [], conflicts: [], refused: [], error: null };
  if (snapshot.length === 0) return result;

  const fail = (entries: PendingEntry[], err: unknown) => {
    if (entries.length === 0) return;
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
    // Completion time (not flush start), so an entry edited mid-send is based on a time after its save landed.
    markFlushed(storage, entries, new Date(Math.max(Date.now(), now.getTime())));
  };
  const refuse = (entries: PendingEntry[]) => {
    if (entries.length === 0) return;
    result.refused.push(...entries.map((e) => e.key));
    result.error = REFUSED_MESSAGE;
    markRefused(
      storage,
      entries.map((e) => e.key),
    );
  };
  const conflict = (entry: PendingEntry, server: ServerVersion<WorkoutSession | WorkoutSet>) => {
    result.conflicts.push(entry.key);
    setConflict(storage, entry, server, now);
  };

  /**
   * Guarded write for one record. Returns "plain" when the record should go
   * through the normal upsert (it isn't on the server yet).
   */
  async function guarded<T extends WorkoutSession | WorkoutSet>(
    entry: PendingEntry,
    local: T,
    server: ServerVersion<T> | undefined,
    reread: () => Promise<ServerVersion<T> | undefined>,
    write: (expected: string) => Promise<boolean>,
  ): Promise<"plain" | "done"> {
    if (!server) return "plain";
    if (sameContent(server.value, local)) {
      succeed([entry]);
      return "done";
    }
    const ownSave = !!entry.lastSent && sameContent(server.value, entry.lastSent);
    const changedSince = ownSave
      ? false // the server holds what this device last sent: nobody else changed it
      : entry.baseUpdatedAt
        ? server.updatedAt !== entry.baseUpdatedAt
        : // The local change is based on what the server had when it was first queued.
          Date.parse(server.updatedAt) > Date.parse(entry.queuedAt);
    if (changedSince) {
      conflict(entry, server);
      return "done";
    }
    markSending(storage, [entry]);
    if (await write(server.updatedAt)) {
      succeed([entry]);
      return "done";
    }
    // Zero rows changed: someone wrote between our read and our write.
    const latest = await reread();
    if (latest && sameContent(latest.value, local)) succeed([entry]);
    else if (latest && entry.lastSent && sameContent(latest.value, entry.lastSent)) {
      // The write that got in first was this device's own (another tab, or a
      // send that ran past its time limit): try once more against it.
      if (await write(latest.updatedAt)) succeed([entry]);
      else conflict(entry, (await reread()) ?? latest);
    } else if (latest) conflict(entry, latest);
    else return "plain";
    return "done";
  }

  const canGuardSessions = !!(target.sessionVersions && target.saveSessionIfUnchanged);
  const canGuardSets = !!(target.setVersions && target.saveSetIfUnchanged);

  const sessions = snapshot.filter((e) => e.op.kind === "session");
  const blockedSessions = new Set<string>();
  const guardSessions = canGuardSessions ? sessions.filter((e) => needsGuard(e, now)) : [];
  let sessionServer = new Map<string, ServerVersion<WorkoutSession>>();
  if (guardSessions.length > 0) {
    try {
      sessionServer = await target.sessionVersions!(
        guardSessions.map((e) => (e.op as { session: WorkoutSession }).session.id),
      );
    } catch (err) {
      for (const e of guardSessions) blockedSessions.add((e.op as { session: WorkoutSession }).session.id);
      fail(guardSessions, err);
    }
  }
  for (const entry of sessions) {
    if (entry.op.kind !== "session") continue;
    const session = entry.op.session;
    if (blockedSessions.has(session.id)) continue;
    try {
      if (guardSessions.includes(entry)) {
        const outcome = await guarded(
          entry,
          session,
          sessionServer.get(session.id),
          async () => (await target.sessionVersions!([session.id])).get(session.id),
          (expected) => target.saveSessionIfUnchanged!(session, expected),
        );
        if (outcome === "done") {
          if (result.conflicts.includes(entry.key)) blockedSessions.add(session.id);
          continue;
        }
      }
      markSending(storage, [entry]);
      await target.saveSession(session);
      succeed([entry]);
    } catch (err) {
      blockedSessions.add(session.id);
      if (isRefusal(err)) refuse([entry]);
      else fail([entry], err);
    }
  }

  const sets = snapshot.filter((e) => e.op.kind === "set");
  const blockedSets = sets.filter((e) => e.op.kind === "set" && blockedSessions.has(e.op.set.sessionId));
  if (blockedSets.length > 0) fail(blockedSets, new Error("Waiting for the workout to save"));
  let sendable = sets.filter((e) => !blockedSets.includes(e));

  const guardSets = canGuardSets ? sendable.filter((e) => needsGuard(e, now)) : [];
  if (guardSets.length > 0) {
    try {
      const server = await target.setVersions!(guardSets.map((e) => (e.op as { set: WorkoutSet }).set.id));
      const plain: PendingEntry[] = [];
      for (const entry of guardSets) {
        const set = (entry.op as { set: WorkoutSet }).set;
        const outcome = await guarded(
          entry,
          set,
          server.get(set.id),
          async () => (await target.setVersions!([set.id])).get(set.id),
          (expected) => target.saveSetIfUnchanged!(set, expected),
        );
        if (outcome === "plain") plain.push(entry);
      }
      sendable = sendable.filter((e) => !guardSets.includes(e) || plain.includes(e));
    } catch (err) {
      fail(guardSets, err);
      sendable = sendable.filter((e) => !guardSets.includes(e));
    }
  }
  if (sendable.length > 0) {
    const setOf = (e: PendingEntry) => (e.op.kind === "set" ? [e.op.set] : []);
    try {
      markSending(storage, sendable);
      await target.saveSets(sendable.flatMap(setOf));
      succeed(sendable);
    } catch (err) {
      if (!isRefusal(err)) fail(sendable, err);
      else if (sendable.length === 1) refuse(sendable);
      else {
        // The database turns down the whole batch for one bad row. Send them
        // one at a time so the good sets save and only the bad one is held.
        for (const entry of sendable) {
          try {
            await target.saveSets(setOf(entry));
            succeed([entry]);
          } catch (one) {
            if (isRefusal(one)) refuse([entry]);
            else fail([entry], one);
          }
        }
      }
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

/** Open conflicts for one user. */
export function conflictsFor(storage: StorageLike, userId: string): PendingEntry[] {
  return pendingFor(storage, userId).filter((e) => !!e.conflict);
}

/**
 * Settles a conflict. "mine" sends the local version on the next flush,
 * checked against the server version the user saw; "theirs" drops the local
 * edit (the server copy shows on the next load).
 */
export function resolveConflict(
  storage: StorageLike,
  key: string,
  keep: "mine" | "theirs",
  now: Date = new Date(),
): void {
  const entries = readQueue(storage);
  const next =
    keep === "theirs"
      ? entries.filter((e) => e.key !== key)
      : entries.map((e) =>
          e.key === key
            ? {
                ...e,
                conflict: null,
                baseUpdatedAt: e.conflict?.serverUpdatedAt ?? null,
                editedAt: now.toISOString(),
              }
            : e,
        );
  writeQueue(storage, next);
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
