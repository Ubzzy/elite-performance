/**
 * Muscle activity: what the muscle map shows.
 *
 * Turns logged sessions into per-muscle numbers for a date range: weighted
 * working sets (primary muscle 1 set, secondary 0.5, matching the plan
 * volume convention in ./volume), direct sets, how many sessions hit the
 * muscle, when it was last trained and which exercises did the work.
 *
 * Rules that keep the numbers honest:
 *  - Only finished sessions (completedAt set) and completed, non-warm-up sets
 *    count. Nothing is estimated or filled in: no data means zero.
 *  - Conditioning and mobility work is not hypertrophy volume.
 *  - Dates are the user's local calendar dates of the session start.
 *
 * The volume landmarks are coaching heuristics (see ./volume), so copy built
 * from them talks about "typical" ranges, never requirements.
 */
import { MUSCLE_GROUPS } from "@/lib/types";
import type { Equipment, Exercise, Experience, Limitation, MuscleGroup, SessionWithSets } from "@/lib/types";

import { EXERCISES, getExercise } from "./exercises";
import { isExerciseAllowed } from "./substitutions";
import { countsAsVolume, MAJOR_MUSCLES, SMALL_MUSCLES, volumeTargetFor } from "./volume";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ExerciseRole = "primary" | "secondary";

export interface MuscleExerciseContribution {
  exerciseId: string;
  /** Completed working sets of this exercise in the period (unweighted). */
  sets: number;
  /** How the exercise trains this muscle. */
  role: ExerciseRole;
}

export interface MuscleActivity {
  /** Weighted working sets: primary 1, secondary 0.5. */
  sets: number;
  /** Working sets where this muscle was a primary target. */
  directSets: number;
  /** Distinct sessions that trained the muscle (primary or secondary). */
  sessions: number;
  /** Local date (YYYY-MM-DD) of the most recent session that trained it. */
  lastTrained: string | null;
  /** Exercises that trained it, most sets first. */
  exercises: MuscleExerciseContribution[];
}

export type MuscleActivityMap = Record<MuscleGroup, MuscleActivity>;

export interface DateRangeIso {
  /** Inclusive local date YYYY-MM-DD. */
  from: string;
  /** Inclusive local date YYYY-MM-DD. */
  to: string;
}

export type ActivityRangeKind = "this_week" | "last_7" | "last_30";

export const ACTIVITY_RANGES: readonly ActivityRangeKind[] = ["this_week", "last_7", "last_30"];

export const ACTIVITY_RANGE_LABELS: Record<ActivityRangeKind, string> = {
  this_week: "This week",
  last_7: "Last 7 days",
  last_30: "Last 30 days",
};

export type ActivityLevel = 0 | 1 | 2 | 3 | 4;

/** Legend labels, indexed by ActivityLevel. */
export const ACTIVITY_LEVEL_LABELS: readonly [string, string, string, string, string] = [
  "Not trained",
  "Light",
  "Moderate",
  "Productive",
  "High",
];

/** Fill intensity per level (0 = untrained). */
export const LEVEL_INTENSITY: readonly [number, number, number, number, number] = [0, 0.25, 0.5, 0.8, 1];

/** Display names, sentence case. */
export const MUSCLE_NAMES: Record<MuscleGroup, string> = {
  chest: "Chest",
  upper_chest: "Upper chest",
  front_delts: "Front delts",
  side_delts: "Side delts",
  rear_delts: "Rear delts",
  lats: "Lats",
  upper_back: "Upper back",
  traps: "Traps",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Forearms",
  abs: "Abs",
  obliques: "Obliques",
  lower_back: "Lower back",
  quads: "Quads",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
  calves: "Calves",
  abductors: "Abductors",
  adductors: "Adductors",
};

export function muscleName(m: MuscleGroup): string {
  return MUSCLE_NAMES[m];
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Local calendar date (YYYY-MM-DD) of a Date. */
export function localIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local calendar date of a session's start. */
export function sessionDate(s: SessionWithSets): string {
  const d = new Date(s.session.startedAt);
  return Number.isNaN(d.getTime()) ? s.session.startedAt.slice(0, 10) : localIsoDate(d);
}

function addDays(d: Date, days: number): Date {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  out.setDate(out.getDate() + days);
  return out;
}

/**
 * Date range for a range kind, in local dates. `weeks` is days / 7 and is used
 * for weekly averages. "This week" runs Monday through today.
 */
export function rangeFor(
  kind: ActivityRangeKind,
  now: Date = new Date(),
): { from: string; to: string; weeks: number; days: number } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let days: number;
  if (kind === "this_week") {
    // getDay(): 0 = Sunday. Monday-based offset: Mon 0 ... Sun 6.
    days = ((today.getDay() + 6) % 7) + 1;
  } else {
    days = kind === "last_7" ? 7 : 30;
  }
  return {
    from: localIsoDate(addDays(today, -(days - 1))),
    to: localIsoDate(today),
    weeks: days / 7,
    days,
  };
}

/**
 * Weekly average used for comparisons with weekly targets. A partial week
 * (this week, before Sunday) is compared with the full weekly range as
 * progress so far, rather than projected, so a Monday session can't look
 * like over-training.
 */
export function weeklySets(sets: number, weeks: number): number {
  return sets / Math.max(1, weeks);
}

// ---------------------------------------------------------------------------
// Activity
// ---------------------------------------------------------------------------

function emptyActivity(): MuscleActivity {
  return { sets: 0, directSets: 0, sessions: 0, lastTrained: null, exercises: [] };
}

export function emptyActivityMap(): MuscleActivityMap {
  return Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, emptyActivity()])) as MuscleActivityMap;
}

function inRange(date: string, range: DateRangeIso): boolean {
  return date >= range.from && date <= range.to;
}

/** Finished sessions inside the range (by local start date), newest first. */
export function sessionsInRange(sessions: SessionWithSets[], range: DateRangeIso): SessionWithSets[] {
  return sessions
    .filter((s) => s.session.completedAt && inRange(sessionDate(s), range))
    .sort((a, b) => b.session.startedAt.localeCompare(a.session.startedAt));
}

/** Completed working sets per counted exercise in one session. */
function workingSetsByExercise(s: SessionWithSets): Map<Exercise, number> {
  const out = new Map<Exercise, number>();
  for (const set of s.sets) {
    if (!set.completed || set.isWarmup) continue;
    const exercise = getExercise(set.exerciseId);
    if (!exercise || !countsAsVolume(exercise)) continue;
    out.set(exercise, (out.get(exercise) ?? 0) + 1);
  }
  return out;
}

/**
 * Per-muscle activity for finished sessions whose local start date falls in
 * the inclusive range.
 */
export function computeMuscleActivity(sessions: SessionWithSets[], range: DateRangeIso): MuscleActivityMap {
  const map = emptyActivityMap();
  const byExercise = new Map<MuscleGroup, Map<string, MuscleExerciseContribution>>();

  for (const s of sessionsInRange(sessions, range)) {
    const date = sessionDate(s);
    const hit = new Set<MuscleGroup>();
    for (const [exercise, count] of workingSetsByExercise(s)) {
      const roles: [MuscleGroup, ExerciseRole][] = [
        ...exercise.primaryMuscles.map((m): [MuscleGroup, ExerciseRole] => [m, "primary"]),
        ...exercise.secondaryMuscles.map((m): [MuscleGroup, ExerciseRole] => [m, "secondary"]),
      ];
      for (const [m, role] of roles) {
        const a = map[m];
        a.sets += role === "primary" ? count : count * 0.5;
        if (role === "primary") a.directSets += count;
        hit.add(m);
        let perMuscle = byExercise.get(m);
        if (!perMuscle) {
          perMuscle = new Map();
          byExercise.set(m, perMuscle);
        }
        const existing = perMuscle.get(exercise.id);
        if (existing) existing.sets += count;
        else perMuscle.set(exercise.id, { exerciseId: exercise.id, sets: count, role });
      }
    }
    for (const m of hit) {
      const a = map[m];
      a.sessions += 1;
      if (!a.lastTrained || date > a.lastTrained) a.lastTrained = date;
    }
  }

  for (const [m, perMuscle] of byExercise) {
    map[m].exercises = [...perMuscle.values()].sort(
      (a, b) =>
        b.sets - a.sets ||
        (a.role === b.role ? 0 : a.role === "primary" ? -1 : 1) ||
        a.exerciseId.localeCompare(b.exerciseId),
    );
  }
  return map;
}

export interface MuscleSessionEntry {
  sessionId: string;
  date: string;
  title: string;
  /** Weighted sets for this muscle in that session. */
  sets: number;
}

/** The most recent finished sessions that trained a muscle, newest first. */
export function muscleHistory(
  sessions: SessionWithSets[],
  muscle: MuscleGroup,
  limit = 5,
): MuscleSessionEntry[] {
  const out: MuscleSessionEntry[] = [];
  const finished = sessions
    .filter((s) => s.session.completedAt)
    .sort((a, b) => b.session.startedAt.localeCompare(a.session.startedAt));
  for (const s of finished) {
    let sets = 0;
    for (const [exercise, count] of workingSetsByExercise(s)) {
      if (exercise.primaryMuscles.includes(muscle)) sets += count;
      else if (exercise.secondaryMuscles.includes(muscle)) sets += count * 0.5;
    }
    if (sets > 0) out.push({ sessionId: s.session.id, date: sessionDate(s), title: s.session.title, sets });
    if (out.length >= limit) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Levels
// ---------------------------------------------------------------------------

/**
 * Activity level for a weekly set count against the experience-based range:
 * 0 none, 1 below half the typical minimum, 2 below the minimum, 3 within the
 * range, 4 above the typical maximum.
 */
export function activityLevel(weekly: number, muscle: MuscleGroup, experience: Experience): ActivityLevel {
  if (!(weekly > 0)) return 0;
  const { min, max } = volumeTargetFor(muscle, experience);
  if (weekly < min / 2) return 1;
  if (weekly < min) return 2;
  if (weekly <= max) return 3;
  return 4;
}

export function levelsFor(
  activity: MuscleActivityMap,
  weeks: number,
  experience: Experience,
): Record<MuscleGroup, ActivityLevel> {
  return Object.fromEntries(
    MUSCLE_GROUPS.map((m) => [m, activityLevel(weeklySets(activity[m].sets, weeks), m, experience)]),
  ) as Record<MuscleGroup, ActivityLevel>;
}

/** 0..1 fill intensity per muscle for the map (every muscle present; 0 = untrained). */
export function toIntensities(
  activity: MuscleActivityMap,
  weeks: number,
  experience: Experience,
): Partial<Record<MuscleGroup, number>> {
  const levels = levelsFor(activity, weeks, experience);
  return Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, LEVEL_INTENSITY[levels[m]]]));
}

/** Level for a 0..1 intensity (inverse of LEVEL_INTENSITY, nearest step). */
export function intensityToLevel(intensity: number | undefined): ActivityLevel {
  if (!intensity || intensity <= 0) return 0;
  if (intensity < 0.375) return 1;
  if (intensity < 0.65) return 2;
  if (intensity < 0.9) return 3;
  return 4;
}

// ---------------------------------------------------------------------------
// Under-trained muscles
// ---------------------------------------------------------------------------

/** Share of the plan's weekly sets below which a muscle counts as under-trained. */
export const PLAN_SHARE_THRESHOLD = 0.75;

export interface UndertrainedRow {
  muscle: MuscleGroup;
  /** Weekly sets in the period (see weeklySets). */
  weekly: number;
  /** The weekly target it was compared with. */
  target: number;
  /** Where the target came from. */
  basis: "plan" | "typical";
}

/**
 * Muscles below target, biggest shortfall first. With a plan, each muscle is
 * compared with the plan's weekly sets (muscles the plan doesn't train are
 * skipped); otherwise major muscles are compared with the typical minimum for
 * the user's experience.
 */
export function undertrained(
  activity: MuscleActivityMap,
  weeks: number,
  experience: Experience,
  plannedVolume?: Partial<Record<MuscleGroup, number>>,
): UndertrainedRow[] {
  const rows: UndertrainedRow[] = [];
  if (plannedVolume) {
    for (const m of MUSCLE_GROUPS) {
      const planned = plannedVolume[m] ?? 0;
      if (planned <= 0) continue;
      const weekly = weeklySets(activity[m].sets, weeks);
      if (weekly < planned * PLAN_SHARE_THRESHOLD)
        rows.push({ muscle: m, weekly, target: planned, basis: "plan" });
    }
  } else {
    for (const m of MAJOR_MUSCLES) {
      const weekly = weeklySets(activity[m].sets, weeks);
      const { min } = volumeTargetFor(m, experience);
      if (weekly < min) rows.push({ muscle: m, weekly, target: min, basis: "typical" });
    }
  }
  return rows.sort(
    (a, b) =>
      a.weekly / a.target - b.weekly / b.target || b.target - a.target || a.muscle.localeCompare(b.muscle),
  );
}

// ---------------------------------------------------------------------------
// Exercise suggestions and recommendation copy
// ---------------------------------------------------------------------------

export interface ExerciseFilter {
  equipment: Equipment[];
  limitations: Limitation[];
}

/**
 * Library exercises that train a muscle directly and fit the user's equipment
 * and limitations: exercises led by the muscle first, then other direct work.
 */
export function exercisesForMuscle(muscle: MuscleGroup, opts: ExerciseFilter, limit = 6): Exercise[] {
  const direct = EXERCISES.filter(
    (e) => countsAsVolume(e) && e.primaryMuscles.includes(muscle) && isExerciseAllowed(e, opts),
  );
  const lead = direct.filter((e) => e.primaryMuscles[0] === muscle);
  const rest = direct.filter((e) => e.primaryMuscles[0] !== muscle);
  return [...lead, ...rest].slice(0, Math.max(0, limit));
}

/** "12", "7.5" — at most one decimal, no trailing zero. */
export function formatSets(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

function setsWord(n: number): string {
  return n === 1 ? "set" : "sets";
}

/**
 * One or two sentences for a muscle, grounded in the period's numbers and the
 * typical weekly range. Exercise picks respect equipment and limitations, and
 * prefer exercises the user already did for that muscle. Coaching guidance
 * only; never medical advice.
 */
export function muscleRecommendation(
  muscle: MuscleGroup,
  activity: MuscleActivityMap,
  weeks: number,
  experience: Experience,
  opts: ExerciseFilter,
): string {
  const a = activity[muscle];
  const weekly = weeklySets(a.sets, weeks);
  const { min, max } = volumeTargetFor(muscle, experience);
  const range = `${min}–${max}`;
  const name = MUSCLE_NAMES[muscle].toLowerCase();
  const level = activityLevel(weekly, muscle, experience);
  const partial = weeks < 1;
  const averaged = weeks > 1;

  // Prefer a familiar direct exercise the user can still do, then the library.
  const familiar = a.exercises
    .filter((c) => c.role === "primary")
    .map((c) => getExercise(c.exerciseId))
    .find((e): e is Exercise => !!e && isExerciseAllowed(e, opts));
  const pick = familiar ?? exercisesForMuscle(muscle, opts, 1)[0];
  const pickName = pick ? pick.name.toLowerCase() : null;
  const small = SMALL_MUSCLES.includes(muscle);

  const avg = weekly >= 1 ? Math.round(weekly) : Math.round(weekly * 10) / 10;
  const amount = partial
    ? `${formatSets(a.sets)} ${setsWord(a.sets)} so far this week`
    : averaged
      ? `About ${formatSets(avg)} ${setsWord(avg)} a week`
      : `${formatSets(weekly)} ${setsWord(weekly)} this period`;

  if (level === 0) {
    const lead = `No working sets for your ${name} in this period; a typical week is ${range}.`;
    if (small) {
      return pickName
        ? `${lead} Compound lifts often cover some of this, but 2 sets of ${pickName} would make sure it gets direct work.`
        : `${lead} Compound lifts often cover some of this, so it isn't urgent.`;
    }
    return pickName
      ? `${lead} Start with 2–3 sets of ${pickName} in your next session.`
      : `${lead} Add 2–3 direct sets in your next session.`;
  }

  if (level === 1 || level === 2) {
    const gap = Math.max(2, Math.min(4, Math.ceil(min - weekly)));
    const lead = `${amount}, against a typical ${range}.`;
    if (partial) {
      return pickName
        ? `${lead} There's time left: ${gap} sets of ${pickName} before Sunday would get you into the range.`
        : `${lead} There's time left: ${gap} more direct sets before Sunday would get you into the range.`;
    }
    return pickName
      ? `${lead} Add ${gap} sets of ${pickName} across your week to close the gap.`
      : `${lead} Add ${gap} direct sets across your week to close the gap.`;
  }

  if (level === 3) {
    return `${amount}, inside the typical ${range} range. Keep the volume steady and progress load or reps when the top of your rep range feels easy.`;
  }

  return `${amount}, above the typical ${range}. That can be fine if you're recovering well; if it feels worn down from one session to the next, trim 2–4 sets.`;
}
