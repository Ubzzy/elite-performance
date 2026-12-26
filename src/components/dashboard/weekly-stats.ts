import {
  addDaysIso,
  parseIsoDate,
  sessionLocalDate,
  type CoachContextData,
} from "@/lib/domain/coach/context";
import { weeklySummary, type WeeklySummary } from "@/lib/domain/coach/insights";
import { sessionVolumeKg, workingSets } from "@/lib/domain/training";
import type { Weekday } from "@/lib/types";

export interface ActivityDay {
  /** YYYY-MM-DD */
  date: string;
  weekday: Weekday;
  isToday: boolean;
  /** Title of the planned training day, if the plan has one on this weekday. */
  plannedTitle: string | null;
  /** Completed sessions on this date. */
  sessions: { id: string; title: string; sets: number; volumeKg: number }[];
  /** Working sets across the day's completed sessions. */
  sets: number;
  volumeKg: number;
}

export interface WeekComparison {
  current: WeeklySummary;
  /** The 7 days before the current window, or null when there's no history that far back. */
  previous: WeeklySummary | null;
  days: ActivityDay[];
  /** Planned training days in the current 7-day window, oldest first. */
  plannedDates: string[];
  /** Planned dates (before today, or today once trained) with no completed session. */
  missedDates: string[];
}

/**
 * The dashboard's "This week": the last 7 days (today included) compared with
 * the 7 days before, built on the coach's weeklySummary so every screen agrees.
 */
export function compareWeeks(ctx: CoachContextData): WeekComparison {
  const today = ctx.today;
  const from = addDaysIso(today, -6);
  const current = weeklySummary(ctx);
  const prevToday = addDaysIso(today, -7);
  const done = ctx.sessions.filter((s) => s.session.completedAt);
  const hasPrevHistory =
    done.some((s) => sessionLocalDate(s) <= prevToday) ||
    ctx.checkins.some((c) => c.checkinDate <= prevToday);
  const previous = hasPrevHistory ? weeklySummary({ ...ctx, today: prevToday }) : null;

  const plan = ctx.program?.plan ?? null;
  const days: ActivityDay[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDaysIso(from, i);
    const weekday = parseIsoDate(date).getDay() as Weekday;
    const planned = plan?.days.find((d) => d.weekday === weekday && d.kind === "training") ?? null;
    const sessions = done
      .filter((s) => sessionLocalDate(s) === date)
      .sort((a, b) => a.session.startedAt.localeCompare(b.session.startedAt))
      .map((s) => ({
        id: s.session.id,
        title: s.session.title,
        sets: workingSets(s.sets).length,
        volumeKg: sessionVolumeKg(s.sets),
      }));
    return {
      date,
      weekday,
      isToday: date === today,
      plannedTitle: planned?.title ?? null,
      sessions,
      sets: sessions.reduce((n, s) => n + s.sets, 0),
      volumeKg: sessions.reduce((n, s) => n + s.volumeKg, 0),
    };
  });
  const plannedDates = days.filter((d) => d.plannedTitle).map((d) => d.date);
  const missedDates = days
    .filter((d) => d.plannedTitle && d.sessions.length === 0 && !d.isToday)
    .map((d) => d.date);
  return { current, previous, days, plannedDates, missedDates };
}

/** Signed difference text, e.g. "+12" / "−3" / "No change". */
export function signed(diff: number, format: (abs: number) => string = (n) => n.toLocaleString("en-US")) {
  if (diff === 0) return "No change";
  return `${diff > 0 ? "+" : "−"}${format(Math.abs(diff))}`;
}
