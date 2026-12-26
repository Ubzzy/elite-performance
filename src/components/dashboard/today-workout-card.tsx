"use client";

import { CalendarCheck, Dumbbell, Footprints, Play, RotateCcw, StretchHorizontal } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import {
  addDaysIso,
  daysBetweenIso,
  localIsoDate,
  parseIsoDate,
  sessionLocalDate,
} from "@/lib/domain/coach/context";
import { plannedSessionsPerWeek } from "@/lib/domain/coach/insights";
import { suggestMobility } from "@/lib/domain/recovery";
import {
  findInProgressSession,
  getExercise,
  nextTrainingDay,
  planDayFor,
  sessionVolumeKg,
  sessionsThisWeek,
  workingSets,
} from "@/lib/domain/training";
import { formatWeight } from "@/lib/domain/units";
import type { Readiness, SessionWithSets, TrainingPlan, UnitSystem, Weekday } from "@/lib/types";
import { cn } from "@/lib/utils";

import { plural, relativeDay } from "./format";
import { ModuleCard } from "./module-card";

export interface TodayWorkoutCardProps {
  plan: TrainingPlan | null;
  sessions: SessionWithSets[];
  now: Date;
  readiness: Readiness | null;
  soreness: number | null;
  units: UnitSystem;
  className?: string;
}

const DAY_LETTER = ["S", "M", "T", "W", "T", "F", "S"];

function WeekStrip({ plan, sessions, now }: { plan: TrainingPlan; sessions: SessionWithSets[]; now: Date }) {
  const today = localIsoDate(now);
  const doneDates = new Set(sessions.filter((s) => s.session.completedAt).map(sessionLocalDate));
  const completed = sessionsThisWeek(sessions, now).length;
  const planned = plannedSessionsPerWeek(plan);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDaysIso(today, i - 6);
    const weekday = parseIsoDate(date).getDay() as Weekday;
    const isPlanned = plan.days.some((d) => d.weekday === weekday && d.kind === "training");
    return { date, weekday, isPlanned, done: doneDates.has(date), isToday: date === today };
  });
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface-2/60 p-3.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-muted">Last 7 days</span>
        <span className="tabular font-semibold text-foreground">
          {completed} of {planned} sessions
        </span>
      </div>
      <Progress
        value={completed}
        max={Math.max(planned, 1)}
        size="sm"
        label="Sessions completed in the last 7 days"
        valueText={`${completed} of ${planned} planned sessions`}
      />
      <ol className="grid grid-cols-7 gap-1" aria-label="Training days in the last 7 days">
        {days.map((d) => (
          <li key={d.date} className="flex flex-col items-center gap-1">
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-full text-[11px] font-semibold",
                d.done
                  ? "bg-accent text-accent-foreground"
                  : d.isPlanned
                    ? "border border-border-strong text-muted"
                    : "text-subtle",
                d.isToday && !d.done && "ring-2 ring-accent/60 ring-offset-2 ring-offset-surface",
              )}
            >
              {DAY_LETTER[d.weekday]}
            </span>
            <span className="sr-only">
              {d.date}: {d.done ? "trained" : d.isPlanned ? "planned" : "rest"}
              {d.isToday ? " (today)" : ""}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function TodayWorkoutCard({
  plan,
  sessions,
  now,
  readiness,
  soreness,
  units,
  className,
}: TodayWorkoutCardProps) {
  if (!plan) {
    return (
      <ModuleCard title="Today's training" icon={Dumbbell} className={className}>
        <EmptyState
          compact
          icon={Dumbbell}
          title="No training plan yet"
          description="Build your plan and your daily session will appear here."
          action={
            <Link href="/app/training" className={buttonVariants({ size: "sm" })}>
              Open training
            </Link>
          }
        />
      </ModuleCard>
    );
  }

  const today = localIsoDate(now);
  const inProgress = findInProgressSession(sessions, now);
  const day = planDayFor(plan, now);
  const doneToday = sessions.find((s) => s.session.completedAt && sessionLocalDate(s) === today);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const next = nextTrainingDay(plan, doneToday || day?.kind !== "training" ? tomorrow : now);
  const nextLine = next ? (
    <p className="text-sm text-muted">
      Next up: <span className="font-medium text-foreground">{next.day.title}</span>{" "}
      {relativeDay(daysBetweenIso(today, localIsoDate(next.date)), next.date)}
    </p>
  ) : null;

  let body: React.ReactNode;
  if (inProgress) {
    const logged = workingSets(inProgress.sets).length;
    body = (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <Badge variant="accent" className="w-fit">
            In progress
          </Badge>
          <p className="text-xl font-semibold tracking-tight">{inProgress.session.title}</p>
          <p className="text-sm text-muted">
            {plural(logged, "set")} logged so far. Everything is saved as you go.
          </p>
        </div>
        <Link
          href={`/app/training/workout?session=${encodeURIComponent(inProgress.session.id)}`}
          className={buttonVariants({ size: "touch", className: "sm:w-fit" })}
        >
          <RotateCcw aria-hidden="true" />
          Resume workout
        </Link>
      </div>
    );
  } else if (doneToday) {
    body = (
      <div className="flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success">
            <CalendarCheck className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-semibold tracking-tight">{doneToday.session.title} done</p>
            <p className="text-sm text-muted">
              {plural(workingSets(doneToday.sets).length, "working set")} ·{" "}
              {formatWeight(sessionVolumeKg(doneToday.sets), units)} volume. Recovery starts now: eat well and
              sleep.
            </p>
          </div>
        </div>
        {nextLine}
      </div>
    );
  } else if (day?.kind === "training") {
    const lighter = readiness && readiness.level !== "train";
    body = (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent">Today</Badge>
            <span className="text-xs text-muted">~{day.estimatedMinutes} min</span>
          </div>
          <p className="text-2xl font-bold tracking-tight">{day.title}</p>
          <p className="text-sm text-muted">{day.focus}</p>
        </div>
        <ul className="grid gap-1.5 sm:grid-cols-2" aria-label="Exercises">
          {day.exercises.slice(0, 6).map((pe, i) => (
            <li
              key={`${pe.exerciseId}-${i}`}
              className="flex items-baseline justify-between gap-3 rounded-lg bg-surface-2/60 px-3 py-2 text-sm"
            >
              <span className="truncate text-foreground">
                {getExercise(pe.exerciseId)?.name ?? pe.exerciseId}
              </span>
              <span className="tabular shrink-0 text-xs text-muted">
                {pe.sets} × {pe.repMin === pe.repMax ? pe.repMin : `${pe.repMin}–${pe.repMax}`}
              </span>
            </li>
          ))}
        </ul>
        {day.exercises.length > 6 ? (
          <p className="-mt-2 text-xs text-subtle">+{day.exercises.length - 6} more in the session</p>
        ) : null}
        {lighter ? (
          <p className="rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-foreground">
            Readiness suggests {readiness.level === "recover" ? "prioritising recovery" : "a lighter session"}{" "}
            today: fewer sets or a couple more reps in reserve is a good call.
          </p>
        ) : null}
        <Link
          href={`/app/training/workout?day=${encodeURIComponent(day.key)}`}
          className={buttonVariants({ size: "touch", className: "sm:w-fit" })}
        >
          <Play aria-hidden="true" />
          Start workout
        </Link>
      </div>
    );
  } else {
    const active = day?.kind === "active_recovery";
    const mobility = suggestMobility({
      nextDayFocus: next?.day.focus,
      soreness: soreness ?? undefined,
      limit: 3,
    });
    body = (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <Badge variant="secondary" className="w-fit">
            {active ? "Active recovery" : "Rest day"}
          </Badge>
          <p className="text-xl font-semibold tracking-tight">
            {active ? "Easy movement today" : "Recover and recharge"}
          </p>
          <p className="text-sm text-muted">
            {active
              ? "A 20–30 minute walk or easy cycle plus some mobility keeps you fresh for the next session."
              : "Rest is when the adaptation happens. A short walk and a few minutes of mobility are plenty."}
          </p>
        </div>
        <div className="flex items-start gap-3 rounded-xl border border-border bg-surface-2/60 p-3.5">
          <StretchHorizontal className="mt-0.5 size-5 shrink-0 text-secondary" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-semibold">
              {mobility.title} · {mobility.totalMinutes} min
            </p>
            <p className="text-sm text-muted">{mobility.drills.map((d) => d.name).join(" · ")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/app/recovery" className={buttonVariants({ variant: "secondary" })}>
            <Footprints aria-hidden="true" />
            Open recovery
          </Link>
        </div>
        {nextLine}
      </div>
    );
  }

  return (
    <ModuleCard
      title="Today's training"
      icon={Dumbbell}
      link={{ href: "/app/training", label: "Plan" }}
      className={className}
    >
      <div className="grid gap-5 md:grid-cols-[1fr_16rem]">
        {body}
        <WeekStrip plan={plan} sessions={sessions} now={now} />
      </div>
    </ModuleCard>
  );
}
