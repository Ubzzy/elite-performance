/**
 * The training week, defined once for every screen.
 *
 * A week runs Monday to Sunday in the user's local time. "This week" is the
 * current Monday through today; comparisons with the week before use the same
 * days of that week (Monday through the same weekday), so a half-finished
 * week is never measured against a whole one.
 */
import { readinessTrend } from "@/lib/domain/recovery";
import {
  estimate1RM,
  getExercise,
  plannedDateInWeek,
  scheduledDayFor,
  sessionVolumeKg,
  VOLUME_LANDMARKS,
  weekChangeFor,
  workingSets,
} from "@/lib/domain/training";
import {
  addExerciseGroupVolume,
  emptyGroupVolume,
  TARGET_GROUP_KEYS,
  TARGET_GROUPS as GROUP_MEMBERS,
  type GroupVolume,
  type TargetGroup,
} from "@/lib/domain/training/volume";
import { localDateOf } from "@/lib/data/store";
import type { PlanDay, SessionWithSets, TrainingPlan, WeekChange, Weekday } from "@/lib/types";

import { addDaysIso, daysBetweenIso, parseIsoDate, sessionLocalDate, type CoachContextData } from "./context";
import { notableRecords, plannedSessionsPerWeek, type RecentRecord } from "./insights";

// ---------------------------------------------------------------------------
// Week window
// ---------------------------------------------------------------------------

export interface WeekWindow {
  /** Monday, YYYY-MM-DD. */
  start: string;
  /** Sunday, YYYY-MM-DD. */
  end: string;
  today: string;
  /** Last date the week has data for: the earlier of `end` and `today`. */
  through: string;
  /** True when today falls inside this week. */
  isCurrent: boolean;
  /** Days from Monday to `through`, inclusive (1–7). */
  daysElapsed: number;
}

/** Monday of the week containing `date`. */
export function mondayOf(date: string): string {
  const weekday = parseIsoDate(date).getDay();
  return addDaysIso(date, -((weekday + 6) % 7));
}

/** The week containing `today`, or `weeksBack` weeks before it. */
export function weekWindow(today: string, weeksBack = 0): WeekWindow {
  const start = addDaysIso(mondayOf(today), -7 * weeksBack);
  const end = addDaysIso(start, 6);
  const through = end < today ? end : today;
  return {
    start,
    end,
    today,
    through,
    isCurrent: start <= today && today <= end,
    daysElapsed: Math.max(0, daysBetweenIso(start, through) + 1),
  };
}

// ---------------------------------------------------------------------------
// Days
// ---------------------------------------------------------------------------

export type DayStatus =
  /** A planned training day with a completed session. */
  | "done"
  /** A completed session on a day the plan has no training. */
  | "extra"
  /** A planned training day in the past with nothing logged. */
  | "missed"
  /** Its workout was moved to another day this week (see movedTo). */
  | "moved"
  /** Its workout was skipped this week on purpose. */
  | "skipped"
  /** Its workout was done on another day this week (see doneOn). */
  | "made_up"
  /** A workout was started that day but never finished. */
  | "unfinished"
  /** Today's planned session, not logged yet. */
  | "today"
  /** A planned training day still to come. */
  | "upcoming"
  /** No training planned or logged. */
  | "rest";

export interface WeekDay {
  date: string;
  weekday: Weekday;
  isToday: boolean;
  status: DayStatus;
  plannedTitle: string | null;
  plannedDayKey: string | null;
  /** The date this workout was planned for, when it was moved here this week. */
  movedFrom: string | null;
  /** Where this day's workout was moved to this week (status "moved"). */
  movedTo: string | null;
  /** When this day's workout was done instead (status "made_up"). */
  doneOn: string | null;
  /** The day comes before the plan started (its local creation day), so nothing was due. */
  beforePlan: boolean;
  sessions: { id: string; title: string; sets: number; volumeKg: number }[];
  /** Workouts started that day but not finished (not counted as sessions). */
  unfinished: { id: string; title: string }[];
  sets: number;
  volumeKg: number;
}

function completedSessions(sessions: readonly SessionWithSets[]): SessionWithSets[] {
  return sessions.filter((s) => s.session.completedAt);
}

/** The plan's own training day for a date's weekday, before this week's changes. */
function baseTrainingDay(plan: TrainingPlan | null | undefined, date: string): PlanDay | null {
  if (!plan) return null;
  const weekday = parseIsoDate(date).getDay();
  return plan.days.find((d) => d.weekday === weekday && d.kind === "training") ?? null;
}

/** The training day a date holds once this week's changes apply. */
function scheduledTrainingDay(
  plan: TrainingPlan | null | undefined,
  date: string,
  changes: readonly WeekChange[] | undefined,
): PlanDay | null {
  if (!plan) return null;
  const day = scheduledDayFor(plan, date, changes);
  return day?.kind === "training" ? day : null;
}

/**
 * Which plan day each completed session in the week counts for, and on which
 * date: the day it was started from when that is a training day of the plan,
 * otherwise the training day scheduled on the date it was done. Each session
 * counts for one day only.
 */
function doneDays(
  plan: TrainingPlan | null,
  sessions: readonly SessionWithSets[],
  week: WeekWindow,
  changes: readonly WeekChange[] | undefined,
): Map<string, string> {
  const out = new Map<string, string>();
  if (!plan) return out;
  const training = new Set(plan.days.filter((d) => d.kind === "training").map((d) => d.key));
  for (const s of completedSessions(sessions)) {
    const date = sessionLocalDate(s);
    if (date < week.start || date > week.end) continue;
    const key =
      s.session.dayKey && training.has(s.session.dayKey)
        ? s.session.dayKey
        : scheduledTrainingDay(plan, date, changes)?.key;
    if (key && !out.has(key)) out.set(key, date);
  }
  return out;
}

/** The seven days of a week with what was planned and done on each, after this week's changes. */
export function weekDays(ctx: Pick<CoachContextData, "sessions" | "program">, week: WeekWindow): WeekDay[] {
  const plan = ctx.program?.plan ?? null;
  const changes = ctx.program?.weekChanges;
  const done = completedSessions(ctx.sessions);
  const doneOn = doneDays(plan, ctx.sessions, week, changes);
  // The plan's first day, in local time: nothing before it was due.
  const planStart = ctx.program ? localDateOf(ctx.program.createdAt) : null;
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDaysIso(week.start, i);
    const change = weekChangeFor(changes, date);
    const planned = scheduledTrainingDay(plan, date, changes);
    const base = baseTrainingDay(plan, date);
    const sessions = done
      .filter((s) => sessionLocalDate(s) === date)
      .sort((a, b) => a.session.startedAt.localeCompare(b.session.startedAt))
      .map((s) => ({
        id: s.session.id,
        title: s.session.title,
        sets: workingSets(s.sets).length,
        volumeKg: sessionVolumeKg(s.sets),
      }));
    const open = ctx.sessions.filter((s) => !s.session.completedAt && sessionLocalDate(s) === date);
    const unfinished = open.map((s) => ({ id: s.session.id, title: s.session.title }));
    // Sets ticked off in an unfinished workout were still done.
    const openSets = open.reduce((n, s) => n + workingSets(s.sets).length, 0);
    const openVolume = open.reduce((v, s) => v + sessionVolumeKg(s.sets), 0);
    // This date's own workout when it was moved away or skipped this week.
    const movedTo = !planned && base && change ? (change.moved[base.key] ?? null) : null;
    const skipped = !planned && !!base && !!change?.skipped.includes(base.key);
    const beforePlan = !!planStart && date < planStart;
    const shown =
      beforePlan && sessions.length === 0 ? null : (planned ?? (movedTo || skipped ? base : null));
    let status: DayStatus;
    if (sessions.length > 0) status = planned || (base && doneOn.get(base.key) === date) ? "done" : "extra";
    // Before the plan existed there was nothing to do, so it reads as rest, never missed.
    else if (beforePlan) status = unfinished.length > 0 ? "unfinished" : "rest";
    // Started but not finished (trained past midnight, or forgot Finish):
    // never "missed", and today's still counts as today's.
    else if (unfinished.length > 0 && date !== week.today) status = "unfinished";
    else if (skipped) status = "skipped";
    else if (movedTo) status = "moved";
    else if (!planned) status = "rest";
    else if (doneOn.has(planned.key)) status = "made_up";
    else if (date < week.today) status = "missed";
    else if (date === week.today) status = "today";
    else status = "upcoming";
    const from =
      planned && change?.moved[planned.key] === date ? plannedDateInWeek(week.start, planned) : null;
    return {
      date,
      weekday: parseIsoDate(date).getDay() as Weekday,
      isToday: date === week.today,
      status,
      plannedTitle: shown?.title ?? null,
      plannedDayKey: shown?.key ?? null,
      movedFrom: from,
      movedTo,
      doneOn: status === "made_up" && planned ? (doneOn.get(planned.key) ?? null) : null,
      beforePlan,
      sessions,
      unfinished,
      sets: sessions.reduce((n, s) => n + s.sets, 0) + openSets,
      volumeKg: sessions.reduce((n, s) => n + s.volumeKg, 0) + openVolume,
    };
  });
}

// ---------------------------------------------------------------------------
// Missed workouts: do them later this week, or skip them
// ---------------------------------------------------------------------------

/** How many weeks of changes a program keeps (the weekly review looks back four). */
const WEEKS_KEPT = 6;

export interface MissedWorkout {
  key: string;
  title: string;
  date: string;
  weekday: Weekday;
}

/** Training days earlier this week that were neither done, moved nor skipped. */
export function missedThisWeek(
  ctx: Pick<CoachContextData, "sessions" | "program">,
  today: string,
): MissedWorkout[] {
  return weekDays(ctx, weekWindow(today))
    .filter((d) => d.status === "missed" && d.plannedDayKey && d.plannedTitle)
    .map((d) => ({ key: d.plannedDayKey!, title: d.plannedTitle!, date: d.date, weekday: d.weekday }));
}

function emptyChange(week: string, now: Date): WeekChange {
  return { week, moved: {}, skipped: [], updatedAt: now.toISOString() };
}

/** `changes` with this week's entry replaced (or removed when empty), keeping recent weeks only. */
export function withWeekChange(changes: readonly WeekChange[] | undefined, change: WeekChange): WeekChange[] {
  const oldest = addDaysIso(change.week, -7 * (WEEKS_KEPT - 1));
  const rest = (changes ?? []).filter((c) => c.week !== change.week && c.week >= oldest);
  const empty = Object.keys(change.moved).length === 0 && change.skipped.length === 0;
  return (empty ? rest : [...rest, change]).sort((a, b) => a.week.localeCompare(b.week));
}

/** `changes` without any change to the week containing `today` (the week back as planned). */
export function withoutWeekChange(changes: readonly WeekChange[] | undefined, today: string): WeekChange[] {
  const week = weekWindow(today).start;
  return (changes ?? []).filter((c) => c.week !== week);
}

export interface CatchUp {
  change: WeekChange;
  /** Where each workout landed, in order: day key → date. */
  placed: { key: string; date: string }[];
  /** Workouts that no longer fit before Sunday and were skipped instead. */
  overflow: string[];
}

/**
 * Fits missed workouts back into the rest of this week, one a day from today,
 * never two on one day. Each later workout moves back only as far as it has
 * to, so the first free day absorbs the shift; whatever no longer fits by
 * Sunday is skipped. A day already trained on is left alone.
 */
export function planCatchUp(
  ctx: Pick<CoachContextData, "sessions" | "program">,
  today: string,
  keys: readonly string[],
  now: Date = new Date(),
): CatchUp | null {
  const plan = ctx.program?.plan;
  if (!plan || keys.length === 0) return null;
  const week = weekWindow(today);
  const days = weekDays(ctx, week);
  const current = weekChangeFor(ctx.program?.weekChanges, today) ?? emptyChange(week.start, now);
  const moved = { ...current.moved };
  const skipped = current.skipped.filter((k) => !keys.includes(k));
  const carry = [...keys];
  const placed: { key: string; date: string }[] = [];
  for (const d of days) {
    if (d.date < today) continue;
    // A day with a workout already done or started keeps it.
    if (d.sessions.length > 0 || d.unfinished.length > 0) continue;
    const own = d.status === "today" || d.status === "upcoming" ? d.plannedDayKey : null;
    if (own && !carry.includes(own)) carry.push(own);
    const next = carry.shift();
    if (next) placed.push({ key: next, date: d.date });
  }
  for (const { key, date } of placed) {
    const day = plan.days.find((x) => x.key === key);
    if (!day) continue;
    if (plannedDateInWeek(week.start, day) === date) delete moved[key];
    else moved[key] = date;
  }
  for (const key of carry) {
    delete moved[key];
    if (!skipped.includes(key)) skipped.push(key);
  }
  return {
    change: { week: week.start, moved, skipped, updatedAt: now.toISOString() },
    placed,
    overflow: carry,
  };
}

/** Skips workouts for this week only; the rest of the week stays where it is. */
export function planSkip(
  ctx: Pick<CoachContextData, "program">,
  today: string,
  keys: readonly string[],
  now: Date = new Date(),
): WeekChange {
  const week = weekWindow(today).start;
  const current = weekChangeFor(ctx.program?.weekChanges, today) ?? emptyChange(week, now);
  const moved = { ...current.moved };
  for (const k of keys) delete moved[k];
  return {
    week,
    moved,
    skipped: [...new Set([...current.skipped, ...keys])],
    updatedAt: now.toISOString(),
  };
}

export interface WeekTally {
  completed: number;
  /** Days with a started but unfinished workout. */
  unfinished: number;
  /** Training days the plan has in a whole week. */
  planned: number;
  missed: number;
  /** Planned workouts skipped this week on purpose. */
  skipped: number;
  extra: number;
  /** Planned days still ahead, today's unlogged session included. */
  remaining: number;
  sets: number;
  volumeKg: number;
}

export function tallyWeek(days: readonly WeekDay[], plannedPerWeek: number): WeekTally {
  return {
    completed: days.reduce((n, d) => n + d.sessions.length, 0),
    unfinished: days.filter((d) => d.status === "unfinished").length,
    planned: plannedPerWeek,
    missed: days.filter((d) => d.status === "missed").length,
    skipped: days.filter((d) => d.status === "skipped").length,
    extra: days.filter((d) => d.status === "extra").length,
    remaining: days.filter((d) => d.status === "today" || d.status === "upcoming").length,
    sets: days.reduce((n, d) => n + d.sets, 0),
    volumeKg: days.reduce((n, d) => n + d.volumeKg, 0),
  };
}

/** True once nothing planned is left in the week (past weeks, or today with no session still to do). */
export function weekIsComplete(week: WeekWindow, days: readonly WeekDay[]): boolean {
  if (week.end < week.today) return true;
  return week.through === week.end && !days.some((d) => d.status === "today" || d.status === "upcoming");
}

/** Sets and volume over the same weekdays of the week before (Monday to the same weekday). */
export function sameDaysLastWeek(
  ctx: Pick<CoachContextData, "sessions">,
  week: WeekWindow,
): { sets: number; volumeKg: number; sessions: number; hasData: boolean } {
  const from = addDaysIso(week.start, -7);
  const to = addDaysIso(week.through, -7);
  const done = completedSessions(ctx.sessions);
  const inRange = done.filter((s) => {
    const d = sessionLocalDate(s);
    return d >= from && d <= to;
  });
  return {
    sets: inRange.reduce((n, s) => n + workingSets(s.sets).length, 0),
    volumeKg: inRange.reduce((v, s) => v + sessionVolumeKg(s.sets), 0),
    sessions: inRange.length,
    // Only compare when the history reaches back that far.
    hasData: done.some((s) => sessionLocalDate(s) <= to),
  };
}

/** One compact summary of a week, shared by the dashboard and the weekly review. */
export interface WeekSnapshot {
  week: WeekWindow;
  days: WeekDay[];
  tally: WeekTally;
  complete: boolean;
  previous: ReturnType<typeof sameDaysLastWeek>;
}

/**
 * Training days the plan has in this week, leaving out those before the plan
 * started (a plan made on Thursday has Thursday to Sunday in its first week),
 * unless a workout was done that day anyway (a plan regenerated midweek).
 */
function plannedInWeek(program: CoachContextData["program"], week: WeekWindow, days: WeekDay[]): number {
  const all = plannedSessionsPerWeek(program?.plan);
  if (!program) return all;
  const start = localDateOf(program.createdAt);
  if (start <= week.start) return all;
  const trainingBefore = program.plan.days.filter(
    (d) => d.kind === "training" && plannedDateInWeek(week.start, d) < start,
  ).length;
  const doneBefore = days.filter((d) => d.beforePlan && d.status === "done").length;
  return all - trainingBefore + doneBefore;
}

export function weekSnapshot(
  ctx: Pick<CoachContextData, "sessions" | "program" | "today">,
  weeksBack = 0,
): WeekSnapshot {
  const week = weekWindow(ctx.today, weeksBack);
  const days = weekDays(ctx, week);
  return {
    week,
    days,
    tally: tallyWeek(days, plannedInWeek(ctx.program, week, days)),
    complete: weekIsComplete(week, days),
    previous: sameDaysLastWeek(ctx, week),
  };
}

// ---------------------------------------------------------------------------
// Weekly review
// ---------------------------------------------------------------------------

export const GROUP_LABELS: Record<TargetGroup, string> = {
  chest: "Chest",
  back: "Back",
  side_delts: "Side delts",
  biceps: "Biceps",
  triceps: "Triceps",
  quads: "Quads",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
};

/** Thresholds for the weekly review (coaching rules of thumb, kept in one place). */
export const REVIEW_RULES = {
  /** Food logged on at least this many days before nutrition averages are shown as a weekly read. */
  minNutritionDays: 3,
  /** Check-ins needed before readiness and sleep are summarised. */
  minCheckins: 3,
  /** Protein below this share of target is flagged. */
  proteinShortfall: 0.85,
  /** Average readiness below this (an estimate, 0–100) is flagged. */
  lowReadiness: 60,
  /** A drop in average readiness of this many points from the week before is flagged. */
  readinessDrop: 10,
  /** Estimated 1RM change counted as "up" or "down" against the 4 weeks before. */
  strengthUp: 0.025,
  strengthDown: -0.05,
  /** Earlier sessions needed with a lift before its trend is shown. */
  strengthMinEarlierSessions: 2,
  /** Partial week: a muscle group within this many sets of its planned-so-far count is on track. */
  partialTolerance: 1,
  /** Most sets a single suggestion adds to one muscle group. */
  maxAddedSetsPerGroup: 2,
  /** Completed share of planned sessions needed before a gap is blamed on the plan rather than missed days. */
  adherenceForPlanChange: 0.75,
  /** Most suggestions shown. */
  maxRecommendations: 3,
} as const;

export type CoverageStatus = "below" | "in_range" | "above" | "on_track" | "behind" | "not_due";

export interface CoverageRow {
  group: TargetGroup;
  label: string;
  /** Counted working sets done (secondary muscles count half). */
  sets: number;
  /** Sets the plan schedules for the whole week. */
  plannedWeek: number;
  /** Sets the plan scheduled on days already due. */
  plannedDue: number;
  range: { min: number; max: number };
  status: CoverageStatus;
}

export interface StrengthTrend {
  exerciseId: string;
  name: string;
  /** Best estimated 1RM this week, kg. */
  current: number;
  /** Best estimated 1RM in the 4 weeks before, kg. */
  earlier: number;
  changePct: number;
  direction: "up" | "steady" | "down";
}

export interface ConsistencyWeek {
  start: string;
  completed: number;
  planned: number;
}

export interface NutritionReview {
  enabled: boolean;
  daysLogged: number;
  avgCalories: number | null;
  avgProtein: number | null;
  targetCalories: number | null;
  targetProtein: number | null;
  /** Days on which protein reached at least 90% of target. */
  proteinDaysMet: number;
  sufficient: boolean;
  weighIns: number;
  /** Change between the first and last weigh-in of the week, kg. */
  weightChangeKg: number | null;
}

export interface RecoveryReview {
  checkins: number;
  avgReadiness: number | null;
  avgSleep: number | null;
  previousAvgReadiness: number | null;
  sufficient: boolean;
}

export type Basis = "measured" | "calculated" | "estimate";

export interface Finding {
  id: string;
  text: string;
  basis: Basis;
}

export interface PlanChange {
  dayKey: string;
  dayTitle: string;
  exerciseIndex: number;
  exerciseId: string;
  exerciseName: string;
  from: number;
  to: number;
}

export interface Recommendation {
  id: string;
  title: string;
  /** Why, in one or two sentences, naming the numbers it rests on. */
  reason: string;
  /** Proposed plan edits; empty when the suggestion is a habit, not a plan change. */
  changes: PlanChange[];
}

export interface WeeklyReview {
  snapshot: WeekSnapshot;
  coverage: CoverageRow[];
  records: RecentRecord[];
  strength: StrengthTrend[];
  consistency: ConsistencyWeek[] | null;
  nutrition: NutritionReview;
  recovery: RecoveryReview;
  achievements: Finding[];
  attention: Finding[];
  /** Rule-based reading of the week, two or three sentences. */
  summary: string[];
  recommendations: Recommendation[];
  /** Why plan changes aren't offered, when they aren't. */
  planChangeNote: string | null;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const round1 = (n: number) => Math.round(n * 10) / 10;

function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`;
}

function exerciseName(id: string): string {
  return getExercise(id)?.name ?? id;
}

const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Counted sets per muscle group from completed working sets in [from, to]. */
function doneGroupVolume(sessions: readonly SessionWithSets[], from: string, to: string): GroupVolume {
  const v = emptyGroupVolume();
  // Every ticked-off working set counts, including those in an unfinished workout.
  for (const s of sessions) {
    const d = sessionLocalDate(s);
    if (d < from || d > to) continue;
    for (const set of workingSets(s.sets)) {
      const ex = getExercise(set.exerciseId);
      if (ex) addExerciseGroupVolume(v, ex, 1);
    }
  }
  return v;
}

function plannedGroupVolume(plan: TrainingPlan | null, days: readonly WeekDay[]): GroupVolume {
  const v = emptyGroupVolume();
  if (!plan) return v;
  for (const d of days) {
    const day = plan.days.find((p) => p.key === d.plannedDayKey);
    if (!day) continue;
    for (const pe of day.exercises) {
      const ex = getExercise(pe.exerciseId);
      if (ex) addExerciseGroupVolume(v, ex, pe.sets);
    }
  }
  return v;
}

function coverage(ctx: CoachContextData, snap: WeekSnapshot): CoverageRow[] {
  const plan = ctx.program?.plan ?? null;
  const range = VOLUME_LANDMARKS[ctx.profile.experience];
  const done = doneGroupVolume(ctx.sessions, snap.week.start, snap.week.through);
  const plannedDays = snap.days.filter((d) => d.plannedDayKey);
  // Days already due: past planned days, plus today's once it's trained.
  const dueDays = plannedDays.filter((d) => d.date < snap.week.today || d.status === "done");
  const week = plannedGroupVolume(plan, plannedDays);
  const due = plannedGroupVolume(plan, dueDays);
  return TARGET_GROUP_KEYS.map((group) => {
    const sets = round1(done[group]);
    const plannedWeek = round1(week[group]);
    const plannedDue = round1(due[group]);
    let status: CoverageStatus;
    if (snap.complete) status = sets < range.min ? "below" : sets > range.max ? "above" : "in_range";
    else if (plannedDue === 0) status = "not_due";
    else status = sets >= plannedDue - REVIEW_RULES.partialTolerance ? "on_track" : "behind";
    return { group, label: GROUP_LABELS[group], sets, plannedWeek, plannedDue, range, status };
  });
}

function bestE1rmByExercise(sessions: readonly SessionWithSets[], from: string, to: string) {
  const best = new Map<string, { value: number; sessions: Set<string> }>();
  for (const s of completedSessions(sessions)) {
    const d = sessionLocalDate(s);
    if (d < from || d > to) continue;
    for (const set of workingSets(s.sets)) {
      const e = estimate1RM(set.weightKg ?? 0, set.reps ?? 0);
      if (e <= 0) continue;
      const cur = best.get(set.exerciseId) ?? { value: 0, sessions: new Set<string>() };
      cur.value = Math.max(cur.value, e);
      cur.sessions.add(s.session.id);
      best.set(set.exerciseId, cur);
    }
  }
  return best;
}

function strengthTrends(ctx: CoachContextData, week: WeekWindow): StrengthTrend[] {
  const now = bestE1rmByExercise(ctx.sessions, week.start, week.through);
  const before = bestE1rmByExercise(ctx.sessions, addDaysIso(week.start, -28), addDaysIso(week.start, -1));
  const out: StrengthTrend[] = [];
  for (const [id, cur] of now) {
    const ex = getExercise(id);
    const prev = before.get(id);
    if (!ex || ex.kind !== "compound" || !prev) continue;
    if (prev.sessions.size < REVIEW_RULES.strengthMinEarlierSessions) continue;
    const changePct = (cur.value - prev.value) / prev.value;
    out.push({
      exerciseId: id,
      name: ex.name,
      current: cur.value,
      earlier: prev.value,
      changePct,
      direction:
        changePct >= REVIEW_RULES.strengthUp
          ? "up"
          : changePct <= REVIEW_RULES.strengthDown
            ? "down"
            : "steady",
    });
  }
  return out.sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct)).slice(0, 3);
}

function consistency(ctx: CoachContextData, snap: WeekSnapshot): ConsistencyWeek[] | null {
  const planned = snap.tally.planned;
  if (planned === 0) return null;
  const done = completedSessions(ctx.sessions);
  const firstDates = [
    ...done.map((s) => sessionLocalDate(s)),
    ...(ctx.program ? [localDateOf(ctx.program.createdAt)] : []),
  ].sort();
  const first = firstDates[0];
  if (!first) return null;
  const weeks: ConsistencyWeek[] = [];
  // The four most recent whole weeks up to and including this one when it is complete.
  const startBack = snap.complete ? 0 : 1;
  for (let back = startBack; back < startBack + 4; back++) {
    const w = weekWindow(snap.week.start, back);
    if (w.end < mondayOf(first)) break;
    const completed = done.filter((s) => {
      const d = sessionLocalDate(s);
      return d >= w.start && d <= w.end;
    }).length;
    weeks.unshift({ start: w.start, completed, planned: plannedInWeek(ctx.program, w, weekDays(ctx, w)) });
  }
  return weeks.length >= 2 ? weeks : null;
}

function nutrition(ctx: CoachContextData, week: WeekWindow): NutritionReview {
  const enabled = ctx.profile.nutritionEnabled;
  const entries = enabled
    ? ctx.foodEntries.filter((e) => e.eatenOn >= week.start && e.eatenOn <= week.through)
    : [];
  const byDay = new Map<string, { kcal: number; protein: number }>();
  for (const e of entries) {
    const cur = byDay.get(e.eatenOn) ?? { kcal: 0, protein: 0 };
    cur.kcal += Number.isFinite(e.calories) ? e.calories : 0;
    cur.protein += Number.isFinite(e.proteinG) ? e.proteinG : 0;
    byDay.set(e.eatenOn, cur);
  }
  const days = [...byDay.values()];
  const targetProtein = ctx.targets?.proteinG ?? null;
  const weights = ctx.bodyMetrics
    .filter((m) => m.weightKg !== null && m.measuredOn >= week.start && m.measuredOn <= week.through)
    .sort((a, b) => a.measuredOn.localeCompare(b.measuredOn));
  const avgC = mean(days.map((d) => d.kcal));
  const avgP = mean(days.map((d) => d.protein));
  return {
    enabled,
    daysLogged: days.length,
    avgCalories: avgC === null ? null : Math.round(avgC),
    avgProtein: avgP === null ? null : Math.round(avgP),
    targetCalories: ctx.targets ? Math.round(ctx.targets.calories) : null,
    targetProtein: targetProtein === null ? null : Math.round(targetProtein),
    proteinDaysMet: targetProtein ? days.filter((d) => d.protein >= targetProtein * 0.9).length : 0,
    sufficient: enabled && days.length >= REVIEW_RULES.minNutritionDays,
    weighIns: weights.length,
    weightChangeKg:
      weights.length >= 2
        ? round1((weights[weights.length - 1].weightKg as number) - (weights[0].weightKg as number))
        : null,
  };
}

function recovery(ctx: CoachContextData, week: WeekWindow): RecoveryReview {
  const scores = readinessTrend(ctx.checkins);
  const inWeek = (d: string, from: string, to: string) => d >= from && d <= to;
  const now = scores.filter((s) => inWeek(s.date, week.start, week.through));
  const prev = scores.filter((s) => inWeek(s.date, addDaysIso(week.start, -7), addDaysIso(week.through, -7)));
  const sleep = ctx.checkins
    .filter((c) => inWeek(c.checkinDate, week.start, week.through) && c.sleepHours !== null)
    .map((c) => c.sleepHours as number);
  const avg = mean(now.map((s) => s.score));
  const avgPrev = mean(prev.map((s) => s.score));
  const avgSleep = mean(sleep);
  return {
    checkins: now.length,
    avgReadiness: avg === null ? null : Math.round(avg),
    avgSleep: avgSleep === null ? null : round1(avgSleep),
    previousAvgReadiness:
      prev.length >= REVIEW_RULES.minCheckins && avgPrev !== null ? Math.round(avgPrev) : null,
    sufficient: now.length >= REVIEW_RULES.minCheckins,
  };
}

/**
 * Plan edits that add sets for an under-covered group: +1 set to the planned
 * exercises that train it most directly, fewest sets first, up to `needed`.
 */
export function addSetsChanges(plan: TrainingPlan, group: TargetGroup, needed: number): PlanChange[] {
  const candidates: { day: PlanDay; index: number; sets: number; exerciseId: string }[] = [];
  for (const day of plan.days) {
    if (day.kind !== "training") continue;
    day.exercises.forEach((pe, index) => {
      const ex = getExercise(pe.exerciseId);
      if (!ex || ex.kind === "conditioning" || ex.kind === "mobility") return;
      const direct = ex.primaryMuscles.some((m) => (GROUP_MEMBERS[group] as readonly string[]).includes(m));
      if (direct && pe.sets < 5) candidates.push({ day, index, sets: pe.sets, exerciseId: pe.exerciseId });
    });
  }
  candidates.sort((a, b) => a.sets - b.sets || a.day.weekday - b.day.weekday || a.index - b.index);
  return candidates.slice(0, Math.max(0, needed)).map((c) => ({
    dayKey: c.day.key,
    dayTitle: c.day.title,
    exerciseIndex: c.index,
    exerciseId: c.exerciseId,
    exerciseName: exerciseName(c.exerciseId),
    from: c.sets,
    to: c.sets + 1,
  }));
}

/** Applies plan changes (sets only). Changes that no longer match the plan are skipped. */
export function applyPlanChanges(plan: TrainingPlan, changes: readonly PlanChange[]): TrainingPlan {
  return {
    ...plan,
    days: plan.days.map((day) => {
      const mine = changes.filter((c) => c.dayKey === day.key);
      if (mine.length === 0) return day;
      return {
        ...day,
        exercises: day.exercises.map((pe, i) => {
          const c = mine.find(
            (m) => m.exerciseIndex === i && m.exerciseId === pe.exerciseId && m.from === pe.sets,
          );
          return c ? { ...pe, sets: c.to } : pe;
        }),
      };
    }),
  };
}

/** Builds the weekly review for the week `weeksBack` weeks before the current one. */
export function weeklyReview(ctx: CoachContextData, weeksBack = 0): WeeklyReview {
  const snap = weekSnapshot(ctx, weeksBack);
  const { week, tally, days, complete } = snap;
  const plan = ctx.program?.plan ?? null;
  const cov = coverage(ctx, snap);
  const records = notableRecords(ctx.sessions, week.start, week.through);
  const strength = strengthTrends(ctx, week);
  const cons = consistency(ctx, snap);
  const food = nutrition(ctx, week);
  const rec = recovery(ctx, week);
  const missed = days.filter((d) => d.status === "missed");
  const achievements: Finding[] = [];
  const attention: Finding[] = [];

  // --- Training adherence
  if (tally.planned > 0) {
    // A moved workout is due on its new day; a skipped one isn't due at all.
    const due = days.filter(
      (d) =>
        d.plannedDayKey &&
        d.status !== "moved" &&
        d.status !== "skipped" &&
        (d.date < week.today || d.status === "done"),
    ).length;
    const doneOnPlan = Math.min(
      tally.planned,
      days.filter((d) => d.status === "done" || d.status === "made_up").length,
    );
    if (complete && doneOnPlan >= tally.planned) {
      achievements.push({
        id: "all-sessions",
        text: `Every planned session done (${tally.planned} of ${tally.planned}).`,
        basis: "measured",
      });
    } else if (!complete && due > 0 && doneOnPlan >= due) {
      achievements.push({
        id: "on-track",
        text: `On track: ${doneOnPlan} of ${due} sessions due so far are done.`,
        basis: "measured",
      });
    }
  }
  if (missed.length > 0) {
    attention.push({
      id: "missed",
      text: `Missed ${listJoin(missed.map((d) => `${d.plannedTitle} (${WEEKDAY_LONG[d.weekday]})`))}.`,
      basis: "measured",
    });
  }

  const unfinishedDays = days.filter((d) => d.status === "unfinished");
  if (unfinishedDays.length > 0) {
    attention.push({
      id: "unfinished",
      text: `Started but not finished: ${listJoin(unfinishedDays.map((d) => `${d.unfinished[0]?.title ?? "a workout"} (${WEEKDAY_LONG[d.weekday]})`))}. Finish or discard it in Training so the week counts it correctly.`,
      basis: "measured",
    });
  }

  // --- Records and strength
  if (records.length > 0) {
    achievements.push({
      id: "records",
      text: `${plural(records.length, "notable record")}${records.length > 3 ? ", including" : ":"} ${listJoin(records.slice(0, 3).map((r) => exerciseName(r.record.exerciseId)))}.`,
      basis: "calculated",
    });
  }
  const recordIds = new Set(records.map((r) => r.record.exerciseId));
  const up = strength.filter((s) => s.direction === "up" && !recordIds.has(s.exerciseId));
  if (up.length > 0) {
    achievements.push({
      id: "strength-up",
      text: `Estimated strength up on ${listJoin(up.map((s) => s.name))} against the previous 4 weeks.`,
      basis: "calculated",
    });
  }
  const down = strength.filter((s) => s.direction === "down");
  if (down.length > 0) {
    attention.push({
      id: "strength-down",
      text: `Estimated strength down on ${listJoin(down.map((s) => `${s.name} (${Math.round(s.changePct * 100)}%)`))} against the previous 4 weeks.`,
      basis: "calculated",
    });
  }

  // --- Consistency
  if (cons) {
    const met = cons.filter((w) => w.completed >= w.planned).length;
    if (met >= 3) {
      achievements.push({
        id: "consistency",
        text: `Hit your plan in ${met} of the last ${cons.length} weeks.`,
        basis: "measured",
      });
    }
  }

  // --- Coverage
  const below = cov.filter((c) => c.status === "below");
  const behind = cov.filter((c) => c.status === "behind");
  if (below.length > 0) {
    attention.push({
      id: "coverage-below",
      text: `Below the typical weekly range: ${listJoin(below.map((c) => `${c.label} (${c.sets} of ${c.range.min}–${c.range.max} sets)`))}.`,
      basis: "calculated",
    });
  }
  if (behind.length > 0) {
    attention.push({
      id: "coverage-behind",
      text: `Behind what was planned so far: ${listJoin(behind.map((c) => `${c.label} (${c.sets} of ${c.plannedDue} sets)`))}.`,
      basis: "calculated",
    });
  }
  if (complete && below.length === 0 && tally.completed > 0 && cov.every((c) => c.status === "in_range")) {
    achievements.push({
      id: "coverage-ok",
      text: "Every major muscle group landed in its typical weekly range.",
      basis: "calculated",
    });
  }

  // --- Nutrition
  if (food.sufficient && food.avgProtein !== null && food.targetProtein) {
    if (food.avgProtein < food.targetProtein * REVIEW_RULES.proteinShortfall) {
      attention.push({
        id: "protein-low",
        text: `Protein averaged ${food.avgProtein} g against a ${food.targetProtein} g target (on ${plural(food.daysLogged, "logged day")}).`,
        basis: "measured",
      });
    } else if (food.proteinDaysMet >= Math.max(3, food.daysLogged - 1)) {
      achievements.push({
        id: "protein-ok",
        text: `Protein reached your target on ${food.proteinDaysMet} of ${plural(food.daysLogged, "logged day")}.`,
        basis: "measured",
      });
    }
  }

  // --- Recovery
  if (rec.sufficient && rec.avgReadiness !== null) {
    const dropped =
      rec.previousAvgReadiness !== null &&
      rec.previousAvgReadiness - rec.avgReadiness >= REVIEW_RULES.readinessDrop;
    if (rec.avgReadiness < REVIEW_RULES.lowReadiness || dropped) {
      attention.push({
        id: "readiness-low",
        text: dropped
          ? `Readiness averaged ${rec.avgReadiness}, down from ${rec.previousAvgReadiness} the week before (estimate).`
          : `Readiness averaged ${rec.avgReadiness} of 100 (estimate).`,
        basis: "estimate",
      });
    }
  }

  // --- Recommendations
  const recommendations: Recommendation[] = [];
  let planChangeNote: string | null = null;
  const adherence = tally.planned > 0 ? days.filter((d) => d.status === "done").length / tally.planned : 0;
  if (!plan) {
    planChangeNote = "Plan suggestions need a training plan.";
  } else if (!complete) {
    planChangeNote =
      "Plan suggestions appear once nothing planned is left this week, so a half-done week never changes your plan.";
  } else if (tally.completed === 0) {
    planChangeNote = "No workouts were logged this week, so there's nothing to base plan changes on.";
  } else {
    const missedCause: CoverageRow[] = [];
    for (const c of below) {
      const planShort = c.plannedWeek < c.range.min;
      if (planShort && adherence >= REVIEW_RULES.adherenceForPlanChange) {
        const needed = Math.min(REVIEW_RULES.maxAddedSetsPerGroup, Math.ceil(c.range.min - c.plannedWeek));
        const changes = addSetsChanges(plan, c.group, needed);
        if (changes.length === 0) continue;
        const added = changes.length;
        recommendations.push({
          id: `add-sets-${c.group}`,
          title: `Add ${plural(added, "set")} for ${c.label.toLowerCase()}`,
          reason: `${c.label} got ${c.sets} counted sets, under the typical ${c.range.min}–${c.range.max} for your experience, and your plan only schedules ${c.plannedWeek}. Adding ${plural(added, "set")} is a small step; you can add more later if it feels easy.`,
          changes,
        });
      } else if (!planShort && missed.length > 0) {
        missedCause.push(c);
      }
    }
    if (missedCause.length > 0) {
      const names = listJoin(missedCause.map((c) => c.label.toLowerCase()));
      recommendations.push({
        id: "coverage-missed",
        title: "Keep the plan and fit in every session",
        reason: `${names.charAt(0).toUpperCase()}${names.slice(1)} came up short because of the missed ${missed.length === 1 ? "session" : `${missed.length} sessions`}. Your plan already schedules enough for ${missedCause.length === 1 ? "it" : "them"}, so the plan doesn't need to change.`,
        changes: [],
      });
    }
  }

  if (complete && missed.length > 0) {
    // A weekday missed in at least 2 of the last 3 weeks.
    const repeat = missed.find((d) => {
      let count = 1;
      for (const back of [1, 2]) {
        // Missed there too: not done, moved, skipped or before the plan started.
        const other = weekDays(ctx, weekWindow(week.start, back));
        if (other[(d.weekday + 6) % 7].status === "missed") count++;
      }
      return count >= 2;
    });
    if (repeat) {
      recommendations.push({
        id: `move-${repeat.weekday}`,
        title: `Rethink ${WEEKDAY_LONG[repeat.weekday]}`,
        reason: `${repeat.plannedTitle} on ${WEEKDAY_LONG[repeat.weekday]} was missed in at least 2 of the last 3 weeks. If that day is usually busy, moving the session in the plan editor may make it easier to keep.`,
        changes: [],
      });
    }
  }

  if (rec.sufficient && attention.some((a) => a.id === "readiness-low")) {
    recommendations.push({
      id: "recovery",
      title: "Go by readiness next week",
      reason: `Readiness averaged ${rec.avgReadiness} (an estimate from your check-ins)${rec.avgSleep !== null ? ` and sleep ${rec.avgSleep} h` : ""}. Keep the plan, but on low days do one set fewer per exercise or leave an extra rep in reserve.`,
      changes: [],
    });
  }

  if (attention.some((a) => a.id === "protein-low")) {
    recommendations.push({
      id: "protein",
      title: "Close the protein gap",
      reason: `You averaged ${food.avgProtein} g against ${food.targetProtein} g on the days you logged. One extra protein-rich meal or snack a day covers most of the difference.`,
      changes: [],
    });
  } else if (food.enabled && !food.sufficient && complete) {
    recommendations.push({
      id: "log-food",
      title: "Log food on a few more days",
      reason: `Food was logged on ${plural(food.daysLogged, "day")}. At least ${REVIEW_RULES.minNutritionDays} days give a useful weekly read; saved meals make it quick.`,
      changes: [],
    });
  }

  if (complete && recommendations.length === 0 && tally.completed > 0 && missed.length === 0) {
    recommendations.push({
      id: "keep",
      title: "Keep the plan as it is",
      reason:
        records.length > 0 || up.length > 0
          ? "You did every planned session and strength is moving up. Changing a plan that works would only add noise."
          : "You did every planned session and nothing in the numbers asks for a change. Progress comes from repeating good weeks.",
      changes: [],
    });
  }

  // --- Summary (rule-based, from the findings above)
  const summary: string[] = [];
  if (tally.planned > 0) {
    if (complete) {
      summary.push(
        `You completed ${tally.completed} of ${tally.planned} planned sessions${missed.length ? `, missing ${listJoin(missed.map((d) => WEEKDAY_LONG[d.weekday]))}` : ""}.`,
      );
    } else {
      summary.push(
        `${week.daysElapsed} ${week.daysElapsed === 1 ? "day" : "days"} in, you've done ${plural(tally.completed, "session")}${tally.remaining ? `, with ${tally.remaining} more planned` : ""}.`,
      );
    }
  } else if (tally.completed > 0) {
    summary.push(`You logged ${plural(tally.completed, "session")} without a plan.`);
  } else {
    summary.push("No workouts were logged this week.");
  }
  const best = achievements.find((a) => a.id !== "all-sessions" && a.id !== "on-track");
  if (best) summary.push(best.text);
  const worst = attention.find((a) => a.id !== "missed");
  if (worst) summary.push(worst.text);

  return {
    snapshot: snap,
    coverage: cov,
    records,
    strength,
    consistency: cons,
    nutrition: food,
    recovery: rec,
    achievements,
    attention,
    summary,
    recommendations: recommendations.slice(0, REVIEW_RULES.maxRecommendations),
    planChangeNote,
  };
}
