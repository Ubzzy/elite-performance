"use client";

import {
  CalendarCheck,
  Clock,
  Dumbbell,
  Footprints,
  ListChecks,
  PauseCircle,
  Play,
  PlayCircle,
  RotateCcw,
  StretchHorizontal,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { MuscleMap } from "@/components/muscle-map/muscle-map";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/data/provider";
import { daysBetweenIso, localIsoDate, sessionLocalDate } from "@/lib/domain/coach/context";
import { suggestMobility } from "@/lib/domain/recovery";
import {
  findInProgressSession,
  getExercise,
  measureInfo,
  normalizePlanned,
  perSideSuffix,
  nextTrainingDay,
  scheduledDayFor,
  sessionVolumeKg,
  workingSets,
} from "@/lib/domain/training";
import { formatWeight } from "@/lib/domain/units";
import { shortDate } from "@/lib/training/labels";
import { muscleLabel } from "@/lib/training/labels";
import type {
  MuscleGroup,
  PlanDay,
  PlannedExercise,
  Readiness,
  SessionWithSets,
  TrainingPlan,
  UnitSystem,
  WeekChange,
} from "@/lib/types";
import { describeTarget } from "@/lib/training/workout";
import { cn } from "@/lib/utils";

import { plural, relativeDay } from "./format";
import { StatusBand, type StatusBandProps } from "./status-band";
import { ModuleCard } from "./module-card";
import { useInScene } from "./scene";

export interface TodayWorkoutCardProps {
  plan: TrainingPlan | null;
  /** This week's changes (a missed workout moved or skipped). */
  weekChanges?: WeekChange[];
  sessions: SessionWithSets[];
  now: Date;
  readiness: Readiness | null;
  soreness: number | null;
  units: UnitSystem;
  /**
   * When the active program was paused (Program.pausedAt). Leave undefined to
   * let the card look it up itself.
   */
  pausedAt?: string | null;
  /** Readiness and food shown as one slim row under the session. */
  status?: StatusBandProps;
  className?: string;
}

/**
 * The program's pause state: the prop when given, otherwise read from the
 * store. `resume` clears it in place so the card can show today's workout.
 */
function useProgramPause(pausedAtProp: string | null | undefined) {
  const store = useStore();
  const toast = useToast();
  const [fetched, setFetched] = React.useState<string | null>(null);
  const [override, setOverride] = React.useState<{ value: string | null } | null>(null);
  const [resuming, setResuming] = React.useState(false);

  React.useEffect(() => {
    if (pausedAtProp !== undefined) return;
    let cancelled = false;
    store
      .getActiveProgram()
      .then((p) => {
        if (!cancelled) setFetched(p?.pausedAt ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [store, pausedAtProp]);

  const resume = React.useCallback(async () => {
    setResuming(true);
    try {
      const program = await store.getActiveProgram();
      if (program?.pausedAt) await store.updateProgram({ ...program, pausedAt: null });
      setOverride({ value: null });
      toast.success("Program resumed", "Welcome back. Here's today's plan.");
    } catch (err) {
      toast.error("Couldn't resume your program", err instanceof Error ? err.message : undefined);
    } finally {
      setResuming(false);
    }
  }, [store, toast]);

  const pausedAt = override ? override.value : pausedAtProp !== undefined ? pausedAtProp : fetched;
  return { pausedAt, resume, resuming };
}

/** Muscles a plan day trains: primary from every exercise, secondary where not already primary. */
function dayMuscles(day: PlanDay) {
  const primary = new Set<MuscleGroup>();
  const secondary = new Set<MuscleGroup>();
  for (const pe of day.exercises) {
    const ex = getExercise(pe.exerciseId);
    ex?.primaryMuscles.forEach((m) => primary.add(m));
    ex?.secondaryMuscles.forEach((m) => secondary.add(m));
  }
  primary.forEach((m) => secondary.delete(m));
  return { primary: [...primary], secondary: [...secondary] };
}

/** The session drawn on the body: what today (or the next session) works. */
function DayFigure({ day, caption, className }: { day: PlanDay; caption: string; className?: string }) {
  const muscles = dayMuscles(day);
  // Over the dashboard's scene the large figure already shows today's muscles.
  const inScene = useInScene();
  if (muscles.primary.length === 0 || inScene) return null;
  return (
    <figure className="flex shrink-0 flex-col items-center gap-1">
      <MuscleMap
        highlight={muscles}
        view="both"
        size="sm"
        captions={false}
        label={`${caption}: ${day.title}. Main muscles: ${muscles.primary.map(muscleLabel).join(", ")}.`}
        className={className ?? "w-[7.5rem] min-[400px]:w-[9.5rem] sm:w-[11rem]"}
      />
      <figcaption className="text-[0.7rem] font-medium uppercase tracking-[0.1em] text-subtle">
        {caption}
      </figcaption>
    </figure>
  );
}

/** Exercises shown before "+N more" (fewer on phones to keep the hero short). */
const LIST_LIMIT = 6;
const LIST_LIMIT_MOBILE = 4;

function repRange(min: number, max: number) {
  return min === max ? `${min}` : `${min}–${max}`;
}

/** "3 sets of 8–12 reps", "2 sets of 30 seconds per side". */
function amountForReader(stored: PlannedExercise) {
  const ex = getExercise(stored.exerciseId);
  const pe = normalizePlanned(stored);
  return `${pe.sets} sets of ${repRange(pe.repMin, pe.repMax)} ${measureInfo(ex).word}${perSideSuffix(ex)}`;
}

function ExerciseList({ day }: { day: PlanDay }) {
  const shown = day.exercises.slice(0, LIST_LIMIT);
  const hiddenOnMobile = Math.max(0, shown.length - LIST_LIMIT_MOBILE);
  const more = day.exercises.length - shown.length;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <h3 className="flex items-center gap-1.5 text-xs font-medium text-muted">
        <ListChecks className="size-3.5" aria-hidden="true" />
        Session plan
      </h3>
      <ol className="flex flex-col gap-1.5">
        {shown.map((pe, i) => (
          <li
            key={`${pe.exerciseId}-${i}`}
            className={cn(
              "flex items-center justify-between gap-3 rounded-md bg-surface-3/60 px-3 py-2 text-sm",
              i >= LIST_LIMIT_MOBILE && "hidden sm:flex",
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span aria-hidden="true" className="tabular w-4 shrink-0 text-xs text-subtle">
                {i + 1}
              </span>
              <span className="truncate text-foreground">
                {getExercise(pe.exerciseId)?.name ?? pe.exerciseId}
              </span>
            </span>
            <span className="tabular shrink-0 text-xs text-muted">
              <span className="sr-only">{amountForReader(pe)}</span>
              <span aria-hidden="true">{describeTarget(pe, getExercise(pe.exerciseId)).volume}</span>
            </span>
          </li>
        ))}
      </ol>
      {more > 0 || hiddenOnMobile > 0 ? (
        <p className="text-xs text-subtle">
          {hiddenOnMobile > 0 ? (
            <span className="sm:hidden">+{more + hiddenOnMobile} more in the session</span>
          ) : null}
          {more > 0 ? (
            <span className={hiddenOnMobile > 0 ? "hidden sm:inline" : undefined}>
              +{more} more in the session
            </span>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

/** One line naming the first exercises, for narrow cards where the full list is hidden. */
function ExercisePreview({ day }: { day: PlanDay }) {
  const names = day.exercises.map((pe) => getExercise(pe.exerciseId)?.name ?? pe.exerciseId);
  const shown = names.slice(0, 2);
  const more = names.length - shown.length;
  if (names.length === 0) return null;
  return (
    <p className="line-clamp-2 text-sm text-muted @md:hidden">
      {shown.join(", ")}
      {more > 0 ? ` and ${more} more` : ""}
    </p>
  );
}

export function TodayWorkoutCard({
  plan,
  weekChanges,
  sessions,
  now,
  readiness,
  soreness,
  units,
  pausedAt: pausedAtProp,
  status,
  className,
}: TodayWorkoutCardProps) {
  const link = { href: "/app/training", label: "Plan", srLabel: "Plan: open your training plan" };
  const pause = useProgramPause(pausedAtProp);
  // Over the scene the rows inside the hero lose their boxes: one pane, not boxes in a box.
  const inScene = useInScene();
  const row = inScene
    ? "-mx-3 rounded-lg px-3 py-2 hover:bg-foreground/5"
    : "rounded-lg bg-surface-3/50 p-3 hover:bg-surface-3";

  if (!plan) {
    return (
      <ModuleCard title="Today's training" icon={Dumbbell} className={className}>
        <EmptyState
          compact
          className="flex-1"
          icon={Dumbbell}
          title="No training plan yet"
          description="Build your plan in a minute and your daily session will appear here."
          action={
            <Link href="/app/training" className={buttonVariants({ size: "md" })}>
              <Dumbbell aria-hidden="true" />
              Build my plan
            </Link>
          }
        />
      </ModuleCard>
    );
  }

  const today = localIsoDate(now);
  const inProgress = findInProgressSession(sessions, now);
  const day = scheduledDayFor(plan, now, weekChanges);
  const doneToday = sessions.find((s) => s.session.completedAt && sessionLocalDate(s) === today);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const next = nextTrainingDay(plan, doneToday || day?.kind !== "training" ? tomorrow : now, weekChanges);
  const nextLine = next ? (
    <p className="text-sm text-muted">
      Next up: <span className="font-medium text-foreground">{next.day.title}</span>{" "}
      {relativeDay(daysBetweenIso(today, localIsoDate(next.date)), next.date)}
    </p>
  ) : null;

  const numbersFirst = inScene && !inProgress && day?.kind !== "training";
  let body: React.ReactNode;
  if (inProgress) {
    const logged = workingSets(inProgress.sets).length;
    const planned = plan.days.find((d) => d.key === inProgress.session.dayKey);
    body = (
      <div className="grid grid-cols-1 gap-6 @xl:grid-cols-2">
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Badge variant="accent" className="w-fit">
                <span
                  className="size-1.5 rounded-full bg-accent motion-safe:animate-pulse"
                  aria-hidden="true"
                />
                In progress
              </Badge>
              <p className="font-display text-[2.25rem] leading-[0.92] font-bold uppercase text-balance">
                {inProgress.session.title}
              </p>
              <p className="text-sm text-muted">
                {plural(logged, "working set")} logged so far. Everything is saved as you go.
              </p>
            </div>
            {planned ? <DayFigure day={planned} caption="Today" /> : null}
          </div>
          <Link
            href={`/app/training/workout?session=${encodeURIComponent(inProgress.session.id)}`}
            className={buttonVariants({ size: "touch", className: "w-full @sm:w-fit" })}
          >
            <RotateCcw aria-hidden="true" />
            Resume workout
          </Link>
        </div>
        {planned && planned.exercises.length > 0 ? (
          // Over the scene the list waits for two columns, so the numbers stay on a phone's first screen.
          <div className={inScene ? "hidden @xl:block" : "hidden @md:block"}>
            <ExerciseList day={planned} />
          </div>
        ) : null}
      </div>
    );
  } else if (doneToday) {
    const sets = workingSets(doneToday.sets).length;
    body = (
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success">
            <CalendarCheck className="size-5" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <Badge variant="success" className="w-fit">
              Done today
            </Badge>
            <p className="font-display text-[2.25rem] leading-[0.95] font-bold uppercase text-balance">
              {doneToday.session.title}
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:max-w-md">
          <div className="rounded-lg bg-surface-3/60 px-3.5 py-3">
            <dt className="text-xs font-medium text-muted">Working sets</dt>
            <dd className="tabular font-display text-[1.6rem] leading-none font-semibold">
              {sets.toLocaleString("en-US")}
            </dd>
          </div>
          <div className="rounded-lg bg-surface-3/60 px-3.5 py-3">
            <dt className="text-xs font-medium text-muted">Volume</dt>
            <dd className="tabular font-display text-[1.6rem] leading-none font-semibold">
              {formatWeight(sessionVolumeKg(doneToday.sets), units)}
            </dd>
          </div>
        </dl>
        <p className="text-sm text-muted">Recovery starts now: eat well and get a good night&apos;s sleep.</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link
            href={`/app/training/history?session=${encodeURIComponent(doneToday.session.id)}`}
            className={buttonVariants({ variant: "secondary" })}
          >
            View session
          </Link>
          {nextLine}
        </div>
      </div>
    );
  } else if (pause.pausedAt) {
    body = (
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary-soft text-secondary">
            <PauseCircle className="size-5" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <Badge variant="secondary" className="w-fit">
              Paused
            </Badge>
            <p className="font-display text-[2.25rem] leading-[0.95] font-bold uppercase text-balance">
              Program paused
            </p>
          </div>
        </div>
        <p className="text-sm text-muted">
          Paused since {shortDate(pause.pausedAt)}. Resume whenever you&apos;re ready and today&apos;s workout
          will show here again. You can still log a workout any time.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="md" onClick={() => void pause.resume()} loading={pause.resuming}>
            <PlayCircle aria-hidden="true" />
            Resume program
          </Button>
          <Link href="/app/training" className={buttonVariants({ variant: "secondary" })}>
            Log a workout anyway
          </Link>
        </div>
      </div>
    );
  } else if (day?.kind === "training") {
    const lighter = readiness && readiness.level !== "train";
    const totalSets = day.exercises.reduce((n, pe) => n + pe.sets, 0);
    body = (
      <div className="grid grid-cols-1 gap-6 @xl:grid-cols-2">
        <div className="flex flex-col gap-4">
          <p className="font-display text-[2.25rem] leading-[0.92] font-bold uppercase text-balance sm:text-[2.75rem]">
            {day.title}
          </p>
          <div className="flex items-center gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <p className="tabular flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5" aria-hidden="true" />~{day.estimatedMinutes} min
                </span>
                <span aria-hidden="true">·</span>
                <span>{plural(day.exercises.length, "exercise")}</span>
                <span aria-hidden="true">·</span>
                <span>{plural(totalSets, "set")}</span>
              </p>
              {/* Over the scene on a phone, Start and the numbers come first; the plan link has the list. */}
              {inScene ? null : <ExercisePreview day={day} />}
            </div>
            <div className="@xl:hidden">
              <DayFigure day={day} caption="Today" />
            </div>
          </div>
          {lighter ? (
            <p className="border-l-2 border-warning pl-3 text-sm text-foreground">
              {inScene ? (
                // Shorter over the scene, so Start and the numbers fit a short phone's first screen.
                <>
                  {readiness.level === "recover" ? "Recovery first" : "Go lighter"} today: fewer sets or more
                  reps in reserve.
                </>
              ) : (
                <>
                  Readiness suggests{" "}
                  {readiness.level === "recover" ? "prioritising recovery" : "a lighter session"} today: fewer
                  sets or a couple more reps in reserve is a good call.
                </>
              )}
            </p>
          ) : null}
          <Link
            href={`/app/training/workout?day=${encodeURIComponent(day.key)}`}
            className={buttonVariants({ size: "touch", className: "mt-auto w-full @sm:w-fit" })}
          >
            <Play aria-hidden="true" />
            Start workout
          </Link>
        </div>
        <div className="hidden gap-5 @xl:flex">
          <DayFigure day={day} caption="Today" />
          <div className="min-w-0 flex-1">
            <ExerciseList day={day} />
          </div>
        </div>
      </div>
    );
  } else {
    const active = day?.kind === "active_recovery";
    const mobility = suggestMobility({
      nextDayFocus: next?.day.focus,
      soreness: soreness ?? undefined,
      limit: 3,
    });
    const days = next ? daysBetweenIso(today, localIsoDate(next.date)) : null;
    body = (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <p className="font-display text-[2.5rem] leading-[0.9] font-bold uppercase sm:text-[3rem]">
            {active ? "Active recovery" : "Rest day"}
          </p>
          <p className="max-w-prose text-sm text-muted">
            {active
              ? "A 20–30 minute walk or easy ride keeps you fresh for the next session."
              : "Today is for recovery. A walk and a few minutes of mobility are plenty."}
          </p>
        </div>
        {/* Over the scene, a rest day's numbers come before the optional extras. */}
        {numbersFirst && status ? <StatusBand {...status} className="sm:hidden" /> : null}
        <div className={cn("grid grid-cols-1 @xl:grid-cols-2", inScene ? "gap-2" : "gap-3")}>
          {next ? (
            <Link
              href="/app/training"
              className={cn(
                "flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                row,
              )}
            >
              <DayFigure
                day={next.day}
                caption={days === 1 ? "Tomorrow" : "Next"}
                className="w-[5.5rem] min-[400px]:w-[6.5rem]"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-muted">
                  Next session {days !== null ? relativeDay(days, next.date) : ""}
                </span>
                <span className="mt-0.5 block font-display text-xl leading-tight font-bold">
                  {next.day.title}
                </span>
                <span className="tabular mt-0.5 block text-xs text-subtle">
                  ~{next.day.estimatedMinutes} min · {plural(next.day.exercises.length, "exercise")}
                </span>
              </span>
            </Link>
          ) : null}
          <Link
            href="/app/recovery"
            className={cn(
              "flex min-h-14 items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              row,
            )}
          >
            <StretchHorizontal className="size-6 shrink-0 text-secondary" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-muted">Optional, about {mobility.totalMinutes} min</span>
              <span className="mt-0.5 block font-display text-xl leading-tight font-bold">
                {mobility.title}
              </span>
              <span className="mt-0.5 block truncate text-xs text-subtle">
                {mobility.drills.map((d) => d.name).join(", ")}
              </span>
            </span>
            <Footprints className="size-4 shrink-0 text-muted" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <ModuleCard title="Today's training" icon={Dumbbell} link={link} hero className={className}>
      {body}
      {status && !numbersFirst ? <StatusBand {...status} className="mt-5 sm:hidden" /> : null}
    </ModuleCard>
  );
}
