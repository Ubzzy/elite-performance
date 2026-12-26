import type { PlanDay, SessionWithSets, TrainingPlan, Weekday } from "@/lib/types";

/** The plan day scheduled for a given calendar date (by weekday). */
export function planDayFor(plan: TrainingPlan, date: Date = new Date()): PlanDay | null {
  const weekday = date.getDay() as Weekday;
  return plan.days.find((d) => d.weekday === weekday) ?? null;
}

/** The next training day on or after `date` (looks at most 7 days ahead). */
export function nextTrainingDay(
  plan: TrainingPlan,
  date: Date = new Date(),
): { day: PlanDay; date: Date; daysAway: number } | null {
  for (let i = 0; i < 7; i++) {
    const d = new Date(date);
    d.setDate(d.getDate() + i);
    const day = planDayFor(plan, d);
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
