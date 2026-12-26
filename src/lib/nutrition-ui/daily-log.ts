/**
 * Daily logs hold both water and ticked-off supplements, and more than one
 * screen writes them. To avoid one write clobbering another (two quick taps
 * on "+250 ml", or water saved while supplements are ticked), every update
 * re-reads the latest log and applies a change function, and updates for the
 * same store run one after another.
 */
import type { DataStore } from "@/lib/data/store";
import type { DailyLog } from "@/lib/types";

type LogStore = Pick<DataStore, "getDailyLog" | "saveDailyLog">;

const queues = new WeakMap<object, Promise<unknown>>();

export function updateDailyLog(
  store: LogStore,
  date: string,
  change: (log: DailyLog) => DailyLog,
): Promise<DailyLog> {
  const prev = queues.get(store) ?? Promise.resolve();
  const next = prev
    .catch(() => undefined)
    .then(async () => {
      const current = await store.getDailyLog(date);
      return store.saveDailyLog(change({ ...current, logDate: date }));
    });
  queues.set(store, next);
  return next;
}

export function addWater(log: DailyLog, ml: number): DailyLog {
  return { ...log, waterMl: Math.max(0, Math.round(log.waterMl + ml)) };
}

export function toggleTaken(log: DailyLog, supplementId: string, taken: boolean): DailyLog {
  const set = new Set(log.supplementsTaken);
  if (taken) set.add(supplementId);
  else set.delete(supplementId);
  return { ...log, supplementsTaken: [...set] };
}
