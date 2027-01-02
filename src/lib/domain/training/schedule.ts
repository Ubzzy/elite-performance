import type { PlanDay, SessionWithSets, TrainingPlan, WeekChange, Weekday } from "@/lib/types";

/** The plan day scheduled for a given calendar date (by weekday), ignoring this week's changes. */
export function planDayFor(plan: TrainingPlan, date: Date = new Date()): PlanDay | null {
  const weekday = date.getDay() as Weekday;
  return plan.days.find((d) => d.weekday === weekday) ?? null;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Local calendar date (YYYY-MM-DD) of a Date. */
function isoOf(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** YYYY-MM-DD → local midnight. */
function dateOf(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** Monday of the week containing a local date. */
export function weekOf(date: string): string {
  const d = dateOf(date);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return isoOf(d);
}

/** This week's changes, if the week containing `date` has any. */
export function weekChangeFor(changes: readonly WeekChange[] | undefined, date: string): WeekChange | null {
  if (!changes?.length) return null;
  const week = weekOf(date);
  return changes.find((c) => c.week === week) ?? null;
}

/** The date a plan day falls on in the week that starts on `week` (a Monday), before any change. */
export function plannedDateInWeek(week: string, day: Pick<PlanDay, "weekday">): string {
  const d = dateOf(week);
  d.setDate(d.getDate() + ((day.weekday + 6) % 7));
  return isoOf(d);
}

/**
 * What a date holds once this week's changes apply: a workout moved onto it,
 * nothing if its own workout moved away or was skipped, otherwise the plan's
 * day for that weekday (training, active recovery or rest).
 */
export function scheduledDayFor(
  plan: TrainingPlan,
  date: Date | string = new Date(),
  changes?: readonly WeekChange[],
): PlanDay | null {
  const iso = typeof date === "string" ? date : isoOf(date);
  const base = planDayFor(plan, dateOf(iso));
  const change = weekChangeFor(changes, iso);
  if (!change) return base;
  const movedIn = Object.entries(change.moved).find(([, to]) => to === iso)?.[0];
  if (movedIn) {
    const day = plan.days.find((d) => d.key === movedIn);
    if (day) return day;
  }
  if (base && (change.moved[base.key] !== undefined || change.skipped.includes(base.key))) return null;
  return base;
}

/** The next training day on or after `date` (looks at most 7 days ahead), after this week's changes. */
export function nextTrainingDay(
  plan: TrainingPlan,
  date: Date = new Date(),
  changes?: readonly WeekChange[],
): { day: PlanDay; date: Date; daysAway: number } | null {
  for (let i = 0; i < 7; i++) {
    const d = new Date(date);
    d.setDate(d.getDate() + i);
    const day = scheduledDayFor(plan, d, changes);
    if (day && day.kind === "training") return { day, date: d, daysAway: i };
  }
  return null;
}

/** An unfinished session started within the last 12 hours, if any. */
export function findInProgressSession(
  sessions: SessionWithSets[],
  now: Date = new Date(),
): SessionWithSets | null {
  const cutoff = now.getTime() - 12 * 60 * 60 * 1000;
  return (
    sessions.find((s) => !s.session.completedAt && new Date(s.session.startedAt).getTime() >= cutoff) ??
    null
  );
}

/** Sessions completed in the 7 days ending on `now`. */
export function sessionsThisWeek(sessions: SessionWithSets[], now: Date = new Date()): SessionWithSets[] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);
  return sessions.filter((s) => s.session.completedAt && new Date(s.session.startedAt) >= start);
}
