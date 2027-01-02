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

/**
 * True when history reaches back to the start of the previous equal-length
 * period, so a "vs previous period" comparison isn't made against days
 * before the user started logging. `earliest` is the earliest date of the
 * data being compared (e.g. the first session for training comparisons).
 */
export function previousCovered(range: ResolvedRange, earliest: string | null): boolean {
  return range.previous !== null && earliest !== null && earliest <= range.previous.from;
}

export interface WeekBucket {
  /** First day of the bucket (inclusive). */
  from: string;
  /** Last day of the bucket (inclusive). */
  to: string;
  /** Number of days in the bucket (7 except possibly the first one of an "all" range). */
  days: number;
}

/**
 * Consecutive 7-day buckets that end on `to` and cover [from, to]. Counting
 * back from the end keeps every bucket a full week (only the first one can be
 * shorter), and lets a previous period of equal length line up bucket for
 * bucket: bucket i of the previous period is bucket i shifted by `range.days`.
 */
export function rollingWeeks(from: string, to: string): WeekBucket[] {
  const total = daysBetweenIso(from, to) + 1;
  if (!(total > 0)) return [];
  const count = Math.ceil(total / 7);
  const out: WeekBucket[] = [];
  for (let i = 0; i < count; i++) {
    const end = addDaysIso(to, -7 * (count - 1 - i));
    const start0 = addDaysIso(end, -6);
    const start = start0 < from ? from : start0;
    out.push({ from: start, to: end, days: daysBetweenIso(start, end) + 1 });
  }
  return out;
}

/** The same bucket shifted back by `days` (for previous-period overlays). */
export function shiftBucket(b: WeekBucket, days: number): WeekBucket {
  return { from: addDaysIso(b.from, -days), to: addDaysIso(b.to, -days), days: b.days };
}

/**
 * The part of a range since the user started tracking (first session or
 * program start, whichever is earlier). Averages and "planned, not logged"
 * days use this, so weeks before the user ever trained don't count as missed.
 * `weeks` is never below one week, so a few days of data don't read as a
 * huge weekly rate.
 */
export function trackedSpan(
  range: { from: string; to: string },
  startedOn: string | null,
): { from: string; days: number; weeks: number; partial: boolean } {
  const from =
    startedOn && startedOn > range.from ? (startedOn > range.to ? range.to : startedOn) : range.from;
  const days = daysBetweenIso(from, range.to) + 1;
  return { from, days, weeks: Math.max(days, 7) / 7, partial: from > range.from };
}
