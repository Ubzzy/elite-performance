/**
 * Coach context: the one bundle of recent user data that the rule-based
 * insights (insights.ts), the dashboard and the AI coach all reason over.
 *
 * The interface is shared across features, so keep field names stable.
 * Everything here is pure except `loadCoachContext`, which only talks to the
 * DataStore interface (never to Supabase directly).
 */
import type { DataStore } from "@/lib/data/store";
import { applyOverrides, calculateTargets } from "@/lib/domain/nutrition";
import type {
  BodyMetric,
  DailyLog,
  FoodEntry,
  NutritionTargets,
  Profile,
  Program,
  RecoveryCheckin,
  SessionWithSets,
} from "@/lib/types";

export interface CoachContextData {
  profile: Profile;
  program: Program | null;
  sessions: SessionWithSets[] /* newest first, ~last 8 weeks */;
  checkins: RecoveryCheckin[] /* oldest first */;
  bodyMetrics: BodyMetric[] /* oldest first */;
  foodEntries: FoodEntry[] /* last 14 days */;
  dailyLogs: DailyLog[];
  targets: NutritionTargets | null;
  today: string /* YYYY-MM-DD */;
}

// ---------------------------------------------------------------------------
// Calendar helpers (local dates, so "today" matches the user's day)
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000;

/** Local calendar date as YYYY-MM-DD. */
export function localIsoDate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** YYYY-MM-DD → local midnight Date. */
export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** Adds whole calendar days to a YYYY-MM-DD date (DST-safe). */
export function addDaysIso(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + days);
  return localIsoDate(d);
}

/** Whole calendar days from `from` to `to` (positive when `to` is later). */
export function daysBetweenIso(from: string, to: string): number {
  return Math.round((parseIsoDate(to).getTime() - parseIsoDate(from).getTime()) / DAY_MS);
}

/** The local calendar date a session was started on. */
export function sessionLocalDate(s: SessionWithSets): string {
  return localIsoDate(new Date(s.session.startedAt));
}

/** Nutrition targets for a profile (calculated, then the user's overrides), or null when nutrition is off. */
export function targetsForProfile(profile: Profile): NutritionTargets | null {
  if (!profile.nutritionEnabled) return null;
  return applyOverrides(calculateTargets(profile), profile.nutritionOverrides);
}

// ---------------------------------------------------------------------------
// Loader
// ---------------------------------------------------------------------------

/** How far back each part of the context reaches. */
export const COACH_CONTEXT_WINDOWS = {
  sessionsDays: 56,
  checkinsDays: 28,
  bodyMetricsDays: 84,
  foodDays: 14,
  dailyLogDays: 14,
} as const;

/**
 * Loads a CoachContextData through the DataStore. Reads run in parallel and
 * only cover the windows above, so the payload stays small.
 */
export async function loadCoachContext(
  store: DataStore,
  profile: Profile,
  now: Date = new Date(),
): Promise<CoachContextData> {
  const today = localIsoDate(now);
  const since = (days: number) => ({ from: addDaysIso(today, -(days - 1)), to: today });
  const W = COACH_CONTEXT_WINDOWS;
  const [program, sessions, checkins, bodyMetrics, foodEntries, dailyLogs] = await Promise.all([
    store.getActiveProgram(),
    store.listSessions({ range: since(W.sessionsDays) }),
    store.listRecoveryCheckins(since(W.checkinsDays)),
    store.listBodyMetrics(since(W.bodyMetricsDays)),
    profile.nutritionEnabled ? store.listFoodEntries(since(W.foodDays)) : Promise.resolve([]),
    store.listDailyLogs(since(W.dailyLogDays)),
  ]);
  return {
    profile,
    program,
    sessions: [...sessions].sort((a, b) => b.session.startedAt.localeCompare(a.session.startedAt)),
    checkins: [...checkins].sort((a, b) => a.checkinDate.localeCompare(b.checkinDate)),
    bodyMetrics: [...bodyMetrics].sort((a, b) => a.measuredOn.localeCompare(b.measuredOn)),
    foodEntries,
    dailyLogs: [...dailyLogs].sort((a, b) => a.logDate.localeCompare(b.logDate)),
    targets: targetsForProfile(profile),
    today,
  };
}
