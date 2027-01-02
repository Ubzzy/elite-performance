"use client";

import {
  CalendarClock,
  Dumbbell,
  PauseCircle,
  Pencil,
  Play,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Settings2,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { PageHeader } from "@/components/app/page-header";
import {
  PageScene,
  SceneContext,
  photoForDay,
  sceneFor,
  useInScene,
  type SceneState,
} from "@/components/dashboard/scene";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { useDataStore, useStore } from "@/lib/data/provider";
import { nowIso, toIsoDate } from "@/lib/data/store";
import {
  findInProgressSession,
  generatePlan,
  nextTrainingDay,
  scheduledDayFor,
  weekChangeFor,
  volumeFromPlan,
} from "@/lib/domain/training";
import { weekDays, weekWindow } from "@/lib/domain/coach/week";
import { useAsync } from "@/lib/hooks/use-async";
import { WEEK_ORDER, shortDate, weekdayLabel } from "@/lib/training/labels";
import { useNow } from "@/lib/training/use-now";
import { formatMinutes } from "@/lib/training/workout";
import type {
  PlanDay,
  Profile,
  Program,
  SessionWithSets,
  TrainingPlan,
  WeekChange,
  Weekday,
} from "@/lib/types";
import { cn } from "@/lib/utils";

import { CoverageChart } from "./coverage-chart";
import { ExerciseDetailDialog } from "./exercise-detail-dialog";
import { ErrorBlock, LoadingBlock, PainNote } from "./page-state";
import { MissedWorkoutPrompt } from "./missed-workout-prompt";
import { PlanDayCard } from "./plan-day-card";
import { RegenerateDialog, type RegenerateMode } from "./regenerate-dialog";
import { TrainingNav } from "./training-nav";

function startHref(day: PlanDay): string {
  return `/app/training/workout?day=${encodeURIComponent(day.key)}`;
}

function resumeHref(s: SessionWithSets): string {
  return `/app/training/workout?session=${encodeURIComponent(s.session.id)}`;
}

export function PlanView() {
  const store = useStore();
  const { profile } = useDataStore();
  const data = useAsync(async () => {
    const [program, sessions] = await Promise.all([
      store.getActiveProgram(),
      store.listSessions({ limit: 20 }),
    ]);
    return { program, sessions };
  }, [store]);

  const now = useNow(60_000);
  const program = data.data?.program ?? null;
  const inProgress =
    program && now > 0 ? findInProgressSession(data.data?.sessions ?? [], new Date(now)) : null;
  // Today's photo, as on the dashboard; the quiet gym while loading, paused or with no plan.
  // Until the plan and the clock are in, no photo: fetching the quiet gym first and
  // then today's photo would load two pictures and slow the page down.
  const scene: SceneState | null =
    data.loading && !data.data
      ? null
      : program && now > 0 && !program.pausedAt
        ? sceneFor(program.plan, new Date(now), inProgress?.session.dayKey, program.weekChanges)
        : program && now === 0
          ? null
          : { mood: "idle", photo: "rest" };

  return (
    <SceneContext.Provider value>
      {/* The tabs and title sit lower here than the dashboard's greeting, so the photo starts lower too. */}
      <PageScene state={scene} offset={110} veilEnd={330} />
      <TrainingNav className="on-scene" />
      {data.loading && !data.data ? (
        <>
          <PlanHeader eyebrow={"\u00a0"} name={"\u00a0"} />
          <LoadingBlock label="Loading your training plan" rows={5} />
        </>
      ) : data.error && !data.data ? (
        <ErrorBlock title="Couldn't load your plan" error={data.error} onRetry={data.reload} />
      ) : data.data?.program ? (
        <ActivePlan
          program={data.data.program}
          sessions={data.data.sessions}
          profile={profile}
          onPlanChanged={data.reload}
        />
      ) : profile ? (
        <NoProgram profile={profile} onActivated={data.reload} />
      ) : (
        <EmptyState
          icon={Dumbbell}
          title="Finish your profile first"
          description="Your plan is built from your goal, schedule, equipment and any movements you'd like to avoid."
          action={
            <Link href="/app/onboarding" className={buttonVariants()}>
              Set up your profile
            </Link>
          }
        />
      )}
    </SceneContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// No program yet
// ---------------------------------------------------------------------------

function NoProgram({ profile, onActivated }: { profile: Profile; onActivated: () => void }) {
  const store = useStore();
  const toast = useToast();
  const [busy, setBusy] = React.useState(false);
  const [preview, setPreview] = React.useState<TrainingPlan | null>(null);
  const [error, setError] = React.useState<Error | null>(null);
  const [detailId, setDetailId] = React.useState<string | null>(null);

  React.useEffect(() => {
    // Generation is pure and fast; defer it so render stays pure (it reads the clock).
    const t = setTimeout(() => {
      try {
        setPreview(generatePlan(profile));
      } catch (err) {
        setError(err instanceof Error ? err : new Error("Couldn't build a plan"));
      }
    }, 0);
    return () => clearTimeout(t);
  }, [profile]);

  async function activate() {
    if (!preview) return;
    setBusy(true);
    try {
      await store.activateProgram(preview);
      toast.success("Plan activated", "Your week is ready. Start whenever you are.");
      onActivated();
    } catch (err) {
      toast.error("Couldn't save your plan", err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  if (error) return <ErrorBlock title="Couldn't build a plan" error={error} />;
  if (!preview) return <LoadingBlock label="Building your plan" rows={4} />;

  return (
    <>
      <PageHeader
        eyebrow="Suggested plan"
        title={preview.name}
        description="Built from your profile. Review the week, then activate it to start logging."
        className="scene-header on-scene"
        titleClassName="text-[1.75rem] sm:text-[2.25rem]"
        actions={
          <Button size="lg" onClick={activate} loading={busy}>
            <Sparkles aria-hidden="true" />
            Activate this plan
          </Button>
        }
      />
      <PlanBody
        plan={preview}
        profile={profile}
        sessions={[]}
        canStart={false}
        onShowExercise={setDetailId}
      />
      <ExerciseDetailDialog
        exerciseId={detailId}
        onOpenChange={(o) => !o && setDetailId(null)}
        onSelectExercise={setDetailId}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Active plan
// ---------------------------------------------------------------------------

function ActivePlan({
  program,
  sessions,
  profile,
  onPlanChanged,
}: {
  program: Program;
  sessions: SessionWithSets[];
  profile: Profile | null;
  onPlanChanged: () => void;
}) {
  const store = useStore();
  const toast = useToast();
  const plan = program.plan;
  const paused = !!program.pausedAt;
  const [regenMode, setRegenMode] = React.useState<RegenerateMode | null>(null);
  const [pauseOpen, setPauseOpen] = React.useState(false);
  const [busy, setBusy] = React.useState<"regen" | "pause" | "resume" | null>(null);
  const [detailId, setDetailId] = React.useState<string | null>(null);

  async function regenerate() {
    if (!profile) return;
    const restart = regenMode === "restart";
    setBusy("regen");
    try {
      await store.activateProgram(generatePlan(profile));
      setRegenMode(null);
      toast.success(
        restart ? "Program restarted" : "New plan ready",
        "Your logged workouts and records are unchanged.",
      );
      onPlanChanged();
    } catch (err) {
      toast.error(
        restart ? "Couldn't restart your program" : "Couldn't regenerate your plan",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusy(null);
    }
  }

  async function setPaused(pause: boolean) {
    setBusy(pause ? "pause" : "resume");
    try {
      await store.updateProgram({ ...program, pausedAt: pause ? nowIso() : null });
      setPauseOpen(false);
      if (pause)
        toast.success("Program paused", "Resume whenever you're ready. You can still log any workout.");
      else toast.success("Program resumed", "Welcome back. Today's workout is ready when you are.");
      onPlanChanged();
    } catch (err) {
      toast.error(
        pause ? "Couldn't pause your program" : "Couldn't resume your program",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusy(null);
    }
  }

  const manage = (
    <Card id="manage-program" className="scroll-mt-24">
      <CardHeader>
        <CardTitle>Manage program</CardTitle>
        <CardDescription>
          <span className="block font-medium text-foreground">{plan.name}</span>
          {program.customized ? "Edited by you." : "As generated from your profile."}{" "}
          {paused && program.pausedAt ? `Paused since ${shortDate(program.pausedAt)}.` : "Active."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <Link href="/app/training/edit" className={buttonVariants({ variant: "secondary", block: true })}>
          <Pencil aria-hidden="true" />
          Edit plan
        </Link>
        <Button
          variant="secondary"
          block
          onClick={() => setRegenMode("regenerate")}
          disabled={!profile || busy !== null}
        >
          <RefreshCw aria-hidden="true" />
          Regenerate plan
        </Button>
        {paused ? (
          <Button block onClick={() => void setPaused(false)} loading={busy === "resume"}>
            <PlayCircle aria-hidden="true" />
            Resume program
          </Button>
        ) : (
          <Button variant="secondary" block onClick={() => setPauseOpen(true)} disabled={busy !== null}>
            <PauseCircle aria-hidden="true" />
            Pause program
          </Button>
        )}
        <Button
          variant="ghost"
          block
          onClick={() => setRegenMode("restart")}
          disabled={!profile || busy !== null}
        >
          <RotateCcw aria-hidden="true" />
          Restart program
        </Button>
        <p className="text-xs text-subtle">
          Restarting builds a fresh plan from your profile. Your workout history is always kept.
        </p>
      </CardContent>
    </Card>
  );

  return (
    <>
      <PlanHeader eyebrow={plan.splitName} name={plan.name} />
      {paused && program.pausedAt ? (
        <section
          aria-label="Program paused"
          className="mb-4 flex flex-col gap-3 rounded-xl border border-secondary/30 bg-secondary-soft p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <PauseCircle className="mt-0.5 size-5 shrink-0 text-secondary" aria-hidden="true" />
            <div>
              <p className="font-semibold text-foreground">
                Program paused since {shortDate(program.pausedAt)}. Resume whenever you&apos;re ready.
              </p>
              <p className="text-sm text-muted">
                Your plan is kept as it is. You can still log any workout while it&apos;s paused.
              </p>
            </div>
          </div>
          <Button className="shrink-0" onClick={() => void setPaused(false)} loading={busy === "resume"}>
            <PlayCircle aria-hidden="true" />
            Resume
          </Button>
        </section>
      ) : null}
      <WeekQuestion program={program} sessions={sessions} onChanged={onPlanChanged} />
      <TodayHero plan={plan} weekChanges={program.weekChanges} sessions={sessions} paused={paused} />
      <PlanBody
        plan={plan}
        program={program}
        profile={profile}
        sessions={sessions}
        canStart
        onShowExercise={setDetailId}
        sidebar={manage}
      />

      <RegenerateDialog
        open={regenMode !== null}
        onOpenChange={(o) => !o && setRegenMode(null)}
        mode={regenMode ?? "regenerate"}
        customized={program.customized}
        busy={busy === "regen"}
        onConfirm={() => void regenerate()}
      />
      <Dialog
        open={pauseOpen}
        onOpenChange={(o) => busy !== "pause" && setPauseOpen(o)}
        title="Pause your program?"
        description="Good for holidays, busy weeks or time off. Your plan stays exactly as it is."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPauseOpen(false)} disabled={busy === "pause"}>
              Cancel
            </Button>
            <Button onClick={() => void setPaused(true)} loading={busy === "pause"}>
              Pause program
            </Button>
          </>
        }
      >
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
          <li>The dashboard stops suggesting today&apos;s workout until you resume.</li>
          <li>You can still log any workout from your plan.</li>
          <li>Your history and records are kept.</li>
        </ul>
      </Dialog>
      <ExerciseDetailDialog
        exerciseId={detailId}
        onOpenChange={(o) => !o && setDetailId(null)}
        onSelectExercise={setDetailId}
      />
    </>
  );
}

/**
 * The plan page's title on the photo, and the room under it where today's panel
 * rises over the scene. Shared by the loaded page and its loading state, so
 * nothing moves when the plan arrives.
 */
function PlanHeader({ eyebrow, name }: { eyebrow: string; name: string }) {
  return (
    <>
      <PageHeader
        eyebrow={eyebrow}
        title="This week"
        // On a phone the plan's name would run into the photo; it shows in Manage program there.
        description={<span className="hidden sm:inline">{name}</span>}
        className="scene-header on-scene mb-0"
        titleClassName="text-[1.75rem] sm:text-[2.25rem]"
        // Editing and regenerating sit in Manage program, out of Start's way; this jumps there.
        actionsClassName="hidden sm:flex"
        actions={
          <a
            href="#manage-program"
            className={buttonVariants({ variant: "ghost", size: "sm", className: "text-foreground" })}
          >
            <Settings2 aria-hidden="true" />
            Manage plan
          </a>
        }
      />
      {/* Room for the scene: today's panel rises over its lower part. */}
      <div aria-hidden="true" className="h-[max(1.5rem,calc(56svh-22rem))] max-h-40 lg:h-32" />
    </>
  );
}

function TodayHero({
  plan,
  weekChanges,
  sessions,
  paused = false,
}: {
  plan: TrainingPlan;
  weekChanges?: WeekChange[];
  sessions: SessionWithSets[];
  paused?: boolean;
}) {
  const now = useNow(60_000);
  const [anyOpen, setAnyOpen] = React.useState(false);

  if (now === 0)
    return <div className="mb-6 h-36 rounded-xl border border-transparent bg-surface" aria-hidden="true" />;

  const date = new Date(now);
  const inProgress = findInProgressSession(sessions, date);
  const today = scheduledDayFor(plan, date, weekChanges);
  // A workout moved onto today from its planned day earlier this week.
  const movedFrom = today && today.weekday !== date.getDay() ? today.weekday : null;
  const doneToday = sessions.some(
    (s) =>
      s.session.completedAt &&
      today &&
      s.session.dayKey === today.key &&
      new Date(s.session.startedAt).toDateString() === date.toDateString(),
  );
  const tomorrow = new Date(date);
  tomorrow.setDate(tomorrow.getDate() + 1);
  // The search starts tomorrow when today is done or not a training day, so
  // its daysAway counts from tomorrow; nextIn counts from today.
  const fromTomorrow = Boolean(doneToday || today?.kind !== "training");
  const next = nextTrainingDay(plan, fromTomorrow ? tomorrow : date, weekChanges);
  const nextIn = next ? next.daysAway + (fromTomorrow ? 1 : 0) : 0;
  const startable = plan.days.filter((d) => d.exercises.length > 0);

  let content: React.ReactNode;
  if (inProgress) {
    const startedMin = Math.max(0, Math.round((now - Date.parse(inProgress.session.startedAt)) / 60000));
    const done = inProgress.sets.filter((s) => s.completed).length;
    content = (
      <HeroLayout
        eyebrow="Workout in progress"
        title={inProgress.session.title}
        detail={`Started ${formatMinutes(startedMin)} ago · ${done} of ${inProgress.sets.length} sets done`}
        action={
          <Link href={resumeHref(inProgress)} className={buttonVariants({ size: "touch" })}>
            <RotateCcw aria-hidden="true" />
            Resume workout
          </Link>
        }
      />
    );
  } else if (paused) {
    content = (
      <HeroLayout
        eyebrow="Program paused"
        title="Train whenever you like"
        detail="Any workout from your plan can still be logged while your program is paused."
        action={
          startable.length > 0 ? (
            <Button size="touch" onClick={() => setAnyOpen(true)}>
              <Play aria-hidden="true" />
              Start a workout
            </Button>
          ) : null
        }
      />
    );
  } else if (today && today.kind === "training" && !doneToday) {
    content = (
      <HeroLayout
        eyebrow={`Today · ${weekdayLabel(date.getDay() as Weekday)}`}
        title={today.title}
        detail={`${movedFrom !== null ? `Moved from ${weekdayLabel(movedFrom)} · ` : ""}${today.focus} · ${today.exercises.length} exercises · about ${formatMinutes(today.estimatedMinutes)}`}
        action={
          <Link href={startHref(today)} className={buttonVariants({ size: "touch" })}>
            <Play aria-hidden="true" />
            Start today&apos;s workout
          </Link>
        }
      />
    );
  } else {
    const nextLabel = next
      ? nextIn === 0
        ? `Next: ${next.day.title} today`
        : nextIn === 1
          ? `Next: ${next.day.title} tomorrow`
          : `Next: ${weekdayLabel(next.date.getDay() as Weekday)} in ${nextIn} days`
      : "No training days scheduled";
    const eyebrow = doneToday
      ? "Today's workout is done"
      : today?.kind === "active_recovery"
        ? "Today · Active recovery"
        : "Today · Rest day";
    const detail = doneToday
      ? "Nice work. Recovery is where the progress happens."
      : today?.kind === "active_recovery"
        ? "Easy mobility and optional zone 2 cardio. It should leave you feeling better, not tired."
        : "Rest is part of the plan: sleep well, eat well, and a relaxed walk is fine.";
    content = (
      <HeroLayout
        eyebrow={eyebrow}
        title={nextLabel}
        detail={detail}
        action={
          <div className="flex w-full flex-col gap-2 sm:w-auto">
            {today?.kind === "active_recovery" && !doneToday ? (
              <Link href={startHref(today)} className={buttonVariants({ size: "touch" })}>
                <Play aria-hidden="true" />
                Start recovery session
              </Link>
            ) : null}
            {startable.length > 0 ? (
              <Button variant="secondary" size="lg" onClick={() => setAnyOpen(true)}>
                <CalendarClock aria-hidden="true" />
                Start a different day
              </Button>
            ) : null}
          </div>
        }
      />
    );
  }

  return (
    <>
      {content}
      <Dialog
        open={anyOpen}
        onOpenChange={setAnyOpen}
        title="Start a workout"
        description="Training on a different day than planned is fine. Pick the session you want to do."
        size="sm"
      >
        <ul className="flex flex-col gap-2">
          {WEEK_ORDER.map((wd) => plan.days.find((d) => d.weekday === wd))
            .filter((d): d is PlanDay => !!d && d.exercises.length > 0)
            .map((d) => (
              <li key={d.key}>
                <Link
                  href={startHref(d)}
                  // Close before leaving: a route kept in the background must not keep the page locked.
                  onClick={() => setAnyOpen(false)}
                  className="flex min-h-14 items-center justify-between gap-3 rounded-lg border border-transparent bg-surface-2 px-4 py-2 transition-colors hover:border-border-strong hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-foreground">{d.title}</span>
                    <span className="block text-xs text-subtle">
                      {weekdayLabel(d.weekday)} · about {formatMinutes(d.estimatedMinutes)}
                    </span>
                  </span>
                  <Play className="size-4 shrink-0 text-accent-ink" aria-hidden="true" />
                </Link>
              </li>
            ))}
        </ul>
      </Dialog>
    </>
  );
}

/** The missed-workout question (or this week's changes) above today's panel. */
function WeekQuestion({
  program,
  sessions,
  onChanged,
}: {
  program: Program;
  sessions: SessionWithSets[];
  onChanged: () => void;
}) {
  const now = useNow(60_000);
  if (now === 0) return null;
  return (
    <MissedWorkoutPrompt
      program={program}
      sessions={sessions}
      today={toIsoDate(new Date(now))}
      onChanged={onChanged}
      className="mb-4"
    />
  );
}

function HeroLayout({
  eyebrow,
  title,
  detail,
  action,
}: {
  eyebrow: string;
  title: string;
  detail: string;
  action: React.ReactNode;
}) {
  const inScene = useInScene();
  return (
    <section
      aria-label="Today"
      className={cn(
        "relative mb-6 overflow-hidden p-5 sm:p-6",
        inScene ? "glass-hero rounded-2xl" : "rounded-xl bg-surface-2",
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-subtle">{eyebrow}</p>
          <h2
            className={cn(
              "mt-1 font-display font-bold text-foreground",
              inScene
                ? "text-[2rem] leading-[0.95] uppercase text-balance sm:text-[2.5rem]"
                : "text-[1.6rem] leading-[1.02] sm:text-[1.875rem]",
            )}
          >
            {title}
          </h2>
          <p className="mt-1 max-w-xl text-sm text-muted">{detail}</p>
        </div>
        <div className="shrink-0 [&>a]:w-full sm:[&>a]:w-auto">{action}</div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Shared body: week, rationale, coverage
// ---------------------------------------------------------------------------

function PlanBody({
  plan,
  program,
  profile,
  sessions,
  canStart,
  onShowExercise,
  sidebar,
}: {
  plan: TrainingPlan;
  /** The active program, so this week's done, moved and skipped rows read right (none in a preview). */
  program?: Program | null;
  profile: Profile | null;
  sessions: SessionWithSets[];
  canStart: boolean;
  onShowExercise: (id: string) => void;
  /** Extra card(s) at the top of the side column. */
  sidebar?: React.ReactNode;
}) {
  const now = useNow(60_000);
  const inScene = useInScene();
  const weekChanges = program?.weekChanges;
  const today = now > 0 ? toIsoDate(new Date(now)) : null;
  const todayKey = today ? (scheduledDayFor(plan, today, weekChanges)?.key ?? null) : null;
  const change = today ? weekChangeFor(weekChanges, today) : null;
  const weekNote = (d: PlanDay): string | null => {
    if (!change || !today) return null;
    if (change.skipped.includes(d.key)) return "Skipped this week";
    const to = change.moved[d.key];
    if (!to) return null;
    const day = weekdayLabel(new Date(`${to}T12:00:00`).getDay() as Weekday);
    return to === today ? `Moved to today (${day}), this week only` : `Moved to ${day} this week`;
  };
  // Done in this calendar week (Monday to Sunday), by the plan day each workout counts for.
  const doneKeys = new Set(
    today && program
      ? weekDays({ program, sessions }, weekWindow(today))
          .filter((d) => (d.status === "done" || d.status === "made_up") && d.plannedDayKey)
          .map((d) => d.plannedDayKey!)
      : [],
  );
  const volume = Object.keys(plan.weeklyVolume ?? {}).length > 0 ? plan.weeklyVolume : volumeFromPlan(plan);
  const days = WEEK_ORDER.map((wd) => plan.days.find((d) => d.weekday === wd)).filter(
    (d): d is PlanDay => !!d,
  );
  const trainingCount = plan.days.filter((d) => d.kind === "training").length;
  const weeklyMinutes = plan.days.reduce(
    (sum, d) => sum + (d.kind === "training" ? d.estimatedMinutes : 0),
    0,
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-labelledby="week-heading" className="min-w-0">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="week-heading" className="text-lg font-semibold tracking-tight">
            Your week
          </h2>
          <p className="text-sm text-muted">
            {trainingCount} training days · about {formatMinutes(weeklyMinutes)} of lifting
          </p>
        </div>
        <ul className="flex flex-col gap-2">
          {days.map((d) => (
            <PlanDayCard
              key={d.key}
              day={d}
              isToday={d.key === todayKey}
              weekNote={weekNote(d)}
              doneThisWeek={doneKeys.has(d.key)}
              canStart={canStart}
              onShowExercise={onShowExercise}
              photo={inScene ? (d.kind === "training" ? photoForDay(d) : "rest") : null}
            />
          ))}
        </ul>
        <p className="mt-3 text-xs text-subtle">
          <strong className="font-semibold text-muted">RIR</strong> = reps in reserve: how many more clean
          reps you could do at the end of a set. 2 RIR means stop with about two good reps left.
        </p>
      </section>

      <div className="flex min-w-0 flex-col gap-6">
        {sidebar}
        <Card>
          <CardHeader>
            <CardTitle>Why this plan</CardTitle>
            <CardDescription>
              <Badge variant="outline">{plan.splitName}</Badge>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2.5 text-sm leading-relaxed text-muted">
              {plan.rationale.map((r) => (
                <li key={r} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card className="border-border/80 bg-surface/60">
          <CardContent className="pt-5">
            <PainNote className="text-sm leading-relaxed text-muted" />
          </CardContent>
        </Card>
      </div>

      <Card className={cn("lg:col-span-2")}>
        <CardHeader>
          <CardTitle>Weekly muscle coverage</CardTitle>
          <CardDescription>Working sets per muscle across the whole week.</CardDescription>
        </CardHeader>
        <CardContent>
          <CoverageChart volume={volume} experience={profile?.experience ?? "intermediate"} />
        </CardContent>
      </Card>
    </div>
  );
}
