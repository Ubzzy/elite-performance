/**
 * Runs queue flushes one at a time, across this tab (a promise chain) and
 * across tabs (the Web Locks API where the browser has it). Two tabs sending
 * the same entries would be harmless (writes are idempotent, and guarded
 * writes are conditional), but serialising avoids needless conflict checks.
 */
import { flushQueue, type FlushResult, type StorageLike, type SyncTarget } from "./pending-queue";

let chain: Promise<unknown> = Promise.resolve();

type LockManagerLike = { request<T>(name: string, cb: () => Promise<T>): Promise<T> };

/** A flush that hasn't finished by then (weak signal) lets the next one start. */
export const FLUSH_TIMEOUT_MS = 25_000;

/**
 * Sends are idempotent upserts or conditional updates, so a flush that runs
 * on in the background after its time is up can overlap a later one safely.
 */
function capped(run: () => Promise<FlushResult>, ms: number): Promise<FlushResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<FlushResult>((resolve) => {
    timer = setTimeout(
      () =>
        resolve({
          saved: [],
          failed: [],
          conflicts: [],
          refused: [],
          error: "The connection is too slow to sync right now",
        }),
      ms,
    );
  });
  const work = run();
  work.catch(() => undefined);
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

export function flushWithLock(
  storage: StorageLike,
  target: SyncTarget,
  userId: string,
  timeoutMs: number = FLUSH_TIMEOUT_MS,
): Promise<FlushResult> {
  const locks =
    typeof navigator !== "undefined"
      ? (navigator as Navigator & { locks?: LockManagerLike }).locks
      : undefined;
  const run = (): Promise<FlushResult> => capped(() => flushQueue(storage, target, userId), timeoutMs);
  const locked = (): Promise<FlushResult> => (locks ? locks.request<FlushResult>("ep-sync", run) : run());
  const next: Promise<FlushResult> = chain.then(locked, locked);
  chain = next.catch(() => undefined);
  return next;
}
