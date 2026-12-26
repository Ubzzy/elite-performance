import { addDaysIso, daysBetweenIso } from "@/lib/domain/coach/context";

export const RANGES = ["4w", "12w", "6m", "all"] as const;
export type RangeKey = (typeof RANGES)[number];

export const RANGE_LABEL: Record<RangeKey, string> = {
  "4w": "4 weeks",
  "12w": "12 weeks",
  "6m": "6 months",
  all: "All time",
};
export const RANGE_SHORT: Record<RangeKey, string> = { "4w": "4W", "12w": "12W", "6m": "6M", all: "All" };

const RANGE_DAYS: Record<Exclude<RangeKey, "all">, number> = { "4w": 28, "12w": 84, "6m": 182 };

export interface ResolvedRange {
  key: RangeKey;
  from: string;
  to: string;
  /** Inclusive length in days. */
  days: number;
  /** The equal-length period just before, for comparisons (null for "all"). */
  previous: { from: string; to: string } | null;
}

/** Resolve a range key against today; "all" starts at the earliest data point. */
export function resolveRange(key: RangeKey, today: string, earliest: string | null): ResolvedRange {
  if (key === "all") {
    const from = earliest && earliest < today ? earliest : addDaysIso(today, -27);
    return { key, from, to: today, days: daysBetweenIso(from, today) + 1, previous: null };
  }
  const days = RANGE_DAYS[key];
  const from = addDaysIso(today, -(days - 1));
  return {
    key,
    from,
    to: today,
    days,
    previous: { from: addDaysIso(from, -days), to: addDaysIso(from, -1) },
  };
}

export function isRangeKey(v: string | null): v is RangeKey {
  return v !== null && (RANGES as readonly string[]).includes(v);
}

/** Monday of the week containing `iso`. */
export function weekStart(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dow = (new Date(y, m - 1, d).getDay() + 6) % 7;
  return addDaysIso(iso, -dow);
}

/** Every Monday from the week of `from` to the week of `to`. */
export function weeksBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let w = weekStart(from); w <= to; w = addDaysIso(w, 7)) out.push(w);
  return out;
}

export const inRange = (date: string, r: { from: string; to: string }) => date >= r.from && date <= r.to;
