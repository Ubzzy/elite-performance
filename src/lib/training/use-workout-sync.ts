"use client";

import { flushWithLock } from "./sync-runner";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { DataStore } from "@/lib/data/store";
import type { WorkoutSession, WorkoutSet } from "@/lib/types";

import {
  enqueue,
  memoryStorage,
  pendingFor,
  refusedFor,
  sendableFor,
  type PendingOp,
  type StorageLike,
} from "./pending-queue";

export type SaveStatus = "pending" | "saved" | "failed" | "refused";

/** Debounce for edits (steppers); completing a set saves immediately. */
export const EDIT_DEBOUNCE_MS = 800;
/** Background retry while anything is unsynced. */
export const RETRY_INTERVAL_MS = 15_000;

let fallbackStorage: StorageLike | null = null;

/** window.localStorage when usable, otherwise an in-memory stand-in. */
export function browserStorage(): StorageLike {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const probe = "__ep_probe__";
      window.localStorage.setItem(probe, "1");
      window.localStorage.removeItem(probe);
      return window.localStorage;
    }
  } catch {
    // Private mode / blocked storage.
  }
  fallbackStorage ??= memoryStorage();
  return fallbackStorage;
}

/** Queue a write and start sending it, outside any component (e.g. before navigating). */
export function queueAndFlush(store: DataStore, ops: PendingOp[]): Promise<void> {
  const storage = browserStorage();
  for (const op of ops) enqueue(storage, op);
  return flushWithLock(storage, store, store.userId).then(() => undefined);
}

export interface WorkoutSync {
  /** Status of a record by id (session or set). Undefined = never touched here and not pending. */
  statusOf: (id: string) => SaveStatus | undefined;
  saveSet: (set: WorkoutSet, opts?: { immediate?: boolean }) => void;
  saveSets: (sets: WorkoutSet[], opts?: { immediate?: boolean }) => void;
  deleteSet: (set: Pick<WorkoutSet, "id" | "sessionId" | "userId">) => void;
  saveSession: (session: WorkoutSession) => Promise<boolean>;
  /** Try to send everything now; resolves true when nothing is left pending. */
  flush: () => Promise<boolean>;
  online: boolean;
  pendingCount: number;
  failedCount: number;
  /** Sets the server won't store as they are; kept on the device until edited. */
  refusedCount: number;
  /** Reads the queue now (not the last render) for sets the server won't store. */
  refusedNow: () => number;
  lastError: string | null;
}

function idOf(key: string): string {
  return key.slice(key.indexOf(":") + 1);
}

/**
 * Autosave for the workout logger, backed by the `ep-pending-sets` queue.
 * Every write lands in localStorage first, then is sent: edits after a short
 * debounce, completions immediately. Anything that fails stays queued and is
 * retried on the browser's `online` event, on an interval, and when the page
 * is hidden. Writes are idempotent upserts, so retries are safe.
 */
export function useWorkoutSync(store: DataStore): WorkoutSync {
  const storageRef = useRef<StorageLike | null>(null);
  const storeRef = useRef(store);
  const [statuses, setStatuses] = useState<Record<string, SaveStatus>>({});
  const [online, setOnline] = useState(true);
  const [lastError, setLastError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<Promise<boolean> | null>(null);
  const again = useRef(false);

  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  const storage = useCallback((): StorageLike => {
    storageRef.current ??= browserStorage();
    return storageRef.current;
  }, []);

  const runFlush = useCallback(async (): Promise<boolean> => {
    if (inflight.current) {
      again.current = true;
      return inflight.current;
    }
    const run = async (): Promise<boolean> => {
      const s = storage();
      const target = storeRef.current;
      do {
        again.current = false;
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          setOnline(false);
          return pendingFor(s, target.userId).length === 0;
        }
        const result = await flushWithLock(s, target, target.userId);
        const stillPending = new Set(pendingFor(s, target.userId).map((e) => e.key));
        setStatuses((prev) => {
          const next = { ...prev };
          for (const key of result.saved) next[idOf(key)] = stillPending.has(key) ? "pending" : "saved";
          for (const key of result.failed) next[idOf(key)] = "failed";
          for (const key of result.refused) next[idOf(key)] = "refused";
          return next;
        });
        setLastError(result.error);
      } while (again.current);
      return pendingFor(s, storeRef.current.userId).length === 0;
    };
    const p = run().finally(() => {
      inflight.current = null;
    });
    inflight.current = p;
    return p;
  }, [storage]);

  const schedule = useCallback(
    (immediate: boolean) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      if (immediate) {
        void runFlush();
      } else {
        timer.current = setTimeout(() => {
          timer.current = null;
          void runFlush();
        }, EDIT_DEBOUNCE_MS);
      }
    },
    [runFlush],
  );

  const write = useCallback(
    (ops: PendingOp[], immediate: boolean) => {
      const s = storage();
      const ids: string[] = [];
      for (const op of ops) {
        enqueue(s, op);
        ids.push(op.kind === "session" ? op.session.id : op.kind === "set" ? op.set.id : op.id);
      }
      setStatuses((prev) => {
        const next = { ...prev };
        for (const id of ids) next[id] = "pending";
        return next;
      });
      schedule(immediate);
    },
    [storage, schedule],
  );

  const saveSet = useCallback(
    (set: WorkoutSet, opts?: { immediate?: boolean }) => write([{ kind: "set", set }], !!opts?.immediate),
    [write],
  );
  const saveSets = useCallback(
    (sets: WorkoutSet[], opts?: { immediate?: boolean }) => {
      if (sets.length === 0) return;
      write(
        sets.map((set) => ({ kind: "set", set }) as const),
        !!opts?.immediate,
      );
    },
    [write],
  );
  const deleteSet = useCallback(
    (set: Pick<WorkoutSet, "id" | "sessionId" | "userId">) =>
      write([{ kind: "delete_set", id: set.id, sessionId: set.sessionId, userId: set.userId }], true),
    [write],
  );
  const saveSession = useCallback(
    async (session: WorkoutSession) => {
      write([{ kind: "session", session }], false);
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      return runFlush();
    },
    [write, runFlush],
  );

  // Initial state from the queue, first flush, retries and lifecycle hooks.
  useEffect(() => {
    const s = storage();
    const pending = pendingFor(s, store.userId);
    const initial = Object.fromEntries(
      pending.map((e) => [
        idOf(e.key),
        (e.refused ? "refused" : e.attempts > 0 ? "failed" : "pending") as SaveStatus,
      ]),
    );
    const t0 = setTimeout(() => {
      setOnline(typeof navigator === "undefined" ? true : navigator.onLine !== false);
      if (pending.length > 0) setStatuses((prev) => ({ ...initial, ...prev }));
      void runFlush();
    }, 0);

    const onOnline = () => {
      setOnline(true);
      void runFlush();
    };
    const onOffline = () => setOnline(false);
    const onHide = () => {
      if (document.visibilityState === "hidden") void runFlush();
    };
    const onPageHide = () => void runFlush();
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    const interval = setInterval(() => {
      if (sendableFor(storage(), storeRef.current.userId).length > 0) void runFlush();
    }, RETRY_INTERVAL_MS);

    return () => {
      clearTimeout(t0);
      clearInterval(interval);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      // Leaving the logger: send whatever is still waiting on the debounce.
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
        void runFlush();
      }
    };
  }, [store.userId, storage, runFlush]);

  const statusOf = useCallback((id: string) => statuses[id], [statuses]);
  const refusedNow = useCallback(() => refusedFor(storage(), storeRef.current.userId).length, [storage]);

  const counts = useMemo(() => {
    let pending = 0;
    let failed = 0;
    let refused = 0;
    for (const v of Object.values(statuses)) {
      if (v === "pending") pending++;
      else if (v === "failed") failed++;
      else if (v === "refused") refused++;
    }
    return { pending, failed, refused };
  }, [statuses]);

  return {
    statusOf,
    saveSet,
    saveSets,
    deleteSet,
    saveSession,
    flush: runFlush,
    online,
    pendingCount: counts.pending,
    failedCount: counts.failed,
    refusedCount: counts.refused,
    refusedNow,
    lastError,
  };
}
