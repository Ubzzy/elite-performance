/**
 * Runs queue flushes one at a time, across this tab (a promise chain) and
 * across tabs (the Web Locks API where the browser has it). Two tabs sending
 * the same entries would be harmless (writes are idempotent, and guarded
 * writes are conditional), but serialising avoids needless conflict checks.
 */
import { flushQueue, type FlushResult, type StorageLike, type SyncTarget } from "./pending-queue";

let chain: Promise<unknown> = Promise.resolve();

type LockManagerLike = { request<T>(name: string, cb: () => Promise<T>): Promise<T> };

export function flushWithLock(
  storage: StorageLike,
  target: SyncTarget,
  userId: string,
): Promise<FlushResult> {
  const locks =
    typeof navigator !== "undefined"
      ? (navigator as Navigator & { locks?: LockManagerLike }).locks
      : undefined;
  const run = (): Promise<FlushResult> => flushQueue(storage, target, userId);
  const locked = (): Promise<FlushResult> => (locks ? locks.request<FlushResult>("ep-sync", run) : run());
  const next: Promise<FlushResult> = chain.then(locked, locked);
  chain = next.catch(() => undefined);
  return next;
}
