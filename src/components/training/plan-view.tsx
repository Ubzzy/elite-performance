"use client";

import { CalendarClock, Dumbbell, History, Play, RefreshCw, RotateCcw, Sparkles } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { useDataStore, useStore } from "@/lib/data/provider";
import {
  findInProgressSession,
  generatePlan,
  nextTrainingDay,
  planDayFor,
  sessionsThisWeek,
  volumeFromPlan,
} from "@/lib/domain/training";
import { useAsync } from "@/lib/hooks/use-async";
import { WEEK_ORDER, weekdayLabel } from "@/lib/training/labels";
import { useNow } from "@/lib/training/use-now";
import { formatMinutes } from "@/lib/training/workout";
import type { PlanDay, Profile, SessionWithSets, TrainingPlan } from "@/lib/types";
import { cn } from "@/lib/utils";

import { CoverageChart } from "./coverage-chart";
import { ExerciseDetailDialog } from "./exercise-detail-dialog";
import { ErrorBlock, LoadingBlock, PainNote } from "./page-state";
import { PlanDayCard } from "./plan-day-card";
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

  return (
    <>
      <TrainingNav />
      {data.loading && !data.data ? (
        <LoadingBlock label="Loading your training plan" rows={5} />
      ) : data.error && !data.data ? (
        <ErrorBlock title="Couldn't load your plan" error={data.error} onRetry={data.reload} />
      ) : data.data?.program ? (
        <ActivePlan
          plan={data.data.program.plan}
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
    </>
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
  plan,
  sessions,
  profile,
  onPlanChanged,
}: {
  plan: TrainingPlan;
  sessions: SessionWithSets[];
  profile: Profile | null;
  onPlanChanged: () => void;
}) {
  const store = useStore();
  const toast = useToast();
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [detailId, setDetailId] = React.useState<string | null>(null);

  async function regenerate() {
    if (!profile) return;
    setBusy(true);
    try {
      await store.activateProgram(generatePlan(profile));
      setConfirmOpen(false);
      toast.success("New plan ready", "Your logged workouts and records are unchanged.");
      onPlanChanged();
    } catch (err) {
      toast.error("Couldn't regenerate your plan", err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={plan.splitName}
        title="This week"
        description={plan.name}
        actions={
          <>
            <Link href="/app/training/history" className={buttonVariants({ variant: "ghost" })}>
              <History aria-hidden="true" />
              History
            </Link>
            <Button variant="secondary" onClick={() => setConfirmOpen(true)} disabled={!profile}>
              <RefreshCw aria-hidden="true" />
              Regenerate plan
            </Button>
          </>
        }
      />
      <TodayHero plan={plan} sessions={sessions} />
      <PlanBody plan={plan} profile={profile} sessions={sessions} canStart onShowExercise={setDetailId} />

      <Dialog
        open={confirmOpen}
        onOpenChange={(o) => !busy && setConfirmOpen(o)}
        title="Regenerate your plan?"
        description="We'll build a fresh week from your current profile: goal, schedule, session length, equipment and movements to avoid."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={regenerate} loading={busy}>
              Regenerate
            </Button>
          </>
        }
      >
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
          <li>Your workout history, sets and personal records are kept.</li>
          <li>The current plan is archived and the new one becomes active.</li>
          <li>Changed your schedule or equipment? Update your profile in Settings first.</li>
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

function TodayHero({ plan, sessions }: { plan: TrainingPlan; sessions: SessionWithSets[] }) {
  const now = useNow(60_000);
  const [anyOpen, setAnyOpen] = React.useState(false);

  if (now === 0)
    return <div className="mb-6 h-36 rounded-xl border border-border bg-surface" aria-hidden="true" />;

  const date = new Date(now);
  const inProgress = findInProgressSession(sessions, date);
  const today = planDayFor(plan, date);
  const doneToday = sessions.some(
    (s) =>
      s.session.completedAt &&
      today &&
      s.session.dayKey === today.key &&
      new Date(s.session.startedAt).toDateString() === date.toDateString(),
  );
  const tomorrow = new Date(date);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const next = nextTrainingDay(plan, doneToday || today?.kind !== "training" ? tomorrow : date);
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
  } else if (today && today.kind === "training" && !doneToday) {
    content = (
      <HeroLayout
        eyebrow={`Today · ${weekdayLabel(today.weekday)}`}
        title={today.title}
        detail={`${today.focus} · ${today.exercises.length} exercises · about ${formatMinutes(today.estimatedMinutes)}`}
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
      ? next.daysAway === 0
        ? `Next: ${next.day.title} today`
        : next.daysAway === 1
          ? `Next: ${next.day.title} tomorrow`
          : `Next: ${weekdayLabel(next.day.weekday)} in ${next.daysAway} days`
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
                  className="flex min-h-14 items-center justify-between gap-3 rounded-lg border border-border bg-surface-2 px-4 py-2 transition-colors hover:border-border-strong hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-foreground">{d.title}</span>
                    <span className="block text-xs text-subtle">
                      {weekdayLabel(d.weekday)} · about {formatMinutes(d.estimatedMinutes)}
                    </span>
                  </span>
                  <Play className="size-4 shrink-0 text-accent" aria-hidden="true" />
                </Link>
              </li>
            ))}
        </ul>
      </Dialog>
    </>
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
  return (
    <section
      aria-label="Today"
      className="relative mb-6 overflow-hidden rounded-2xl border border-accent/25 bg-gradient-to-br from-accent-soft via-surface to-surface p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">{eyebrow}</p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">{title}</h2>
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
  profile,
  sessions,
  canStart,
  onShowExercise,
}: {
  plan: TrainingPlan;
  profile: Profile | null;
  sessions: SessionWithSets[];
  canStart: boolean;
  onShowExercise: (id: string) => void;
}) {
  const now = useNow(60_000);
  const todayWeekday = now > 0 ? new Date(now).getDay() : -1;
  const doneKeys = React.useMemo(
    () =>
      new Set(
        now > 0
          ? sessionsThisWeek(sessions, new Date(now))
              .map((s) => s.session.dayKey)
              .filter((k): k is string => !!k)
          : [],
      ),
    [sessions, now],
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
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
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
              isToday={d.weekday === todayWeekday}
              doneThisWeek={doneKeys.has(d.key)}
              canStart={canStart}
              onShowExercise={onShowExercise}
            />
          ))}
        </ul>
        <p className="mt-3 text-xs text-subtle">
          <strong className="font-semibold text-muted">RIR</strong> = reps in reserve: how many more clean
          reps you could do at the end of a set. 2 RIR means stop with about two good reps left.
        </p>
      </section>

      <div className="flex min-w-0 flex-col gap-6">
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
