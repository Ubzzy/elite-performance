"use client";

import { CalendarDays, Dumbbell, Play, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useStore } from "@/lib/data/provider";
import { newId, toIsoDate, type DataStore } from "@/lib/data/store";
import { missedThisWeek, planCatchUp, withWeekChange } from "@/lib/domain/coach/week";
import { findInProgressSession, scheduledDayFor } from "@/lib/domain/training";
import { useLiftUnits } from "@/lib/domain/use-lift-units";
import { useAsync } from "@/lib/hooks/use-async";
import { createSessionFromDay } from "@/lib/training/start";
import { queueAndFlush } from "@/lib/training/use-workout-sync";
import { formatMinutes } from "@/lib/training/workout";
import type { PlanDay, Program, SessionWithSets } from "@/lib/types";

import { ErrorBlock, LoadingBlock } from "./page-state";
import { WorkoutLogger } from "./workout-logger";

/** Routes /app/training/workout by query string: ?session=<id> or ?day=<dayKey>. */
export function WorkoutPage() {
  const params = useSearchParams();
  const sessionId = params.get("session");
  const dayKey = params.get("day");
  if (sessionId) return <WorkoutLogger key={`s:${sessionId}`} sessionId={sessionId} />;
  if (dayKey) return <StartWorkout key={`d:${dayKey}`} dayKey={dayKey} />;
  return <WorkoutLanding />;
}

function useProgramAndSessions() {
  const store = useStore();
  return useAsync(async () => {
    const [program, sessions] = await Promise.all([
      store.getActiveProgram(),
      store.listSessions({ limit: 10 }),
    ]);
    return { program, sessions };
  }, [store]);
}

function NoPlan() {
  return (
    <EmptyState
      icon={CalendarDays}
      title="No active plan"
      description="Activate a plan first, then start any of its workouts from here."
      action={
        <Link href="/app/training" className={buttonVariants()}>
          Go to your plan
        </Link>
      }
    />
  );
}

function StartWorkout({ dayKey }: { dayKey: string }) {
  const data = useProgramAndSessions();
  const [startAnyway, setStartAnyway] = React.useState(false);

  if (data.loading && !data.data) return <LoadingBlock label="Preparing your workout" rows={3} />;
  if (data.error)
    return <ErrorBlock title="Couldn't prepare the workout" error={data.error} onRetry={data.reload} />;
  const program = data.data?.program ?? null;
  if (!program) return <NoPlan />;
  const day = program.plan.days.find((d) => d.key === dayKey);
  if (!day || day.exercises.length === 0)
    return (
      <EmptyState
        icon={Dumbbell}
        title="That workout isn't in your current plan"
        description="Your plan may have been regenerated. Pick a workout from this week instead."
        action={
          <Link href="/app/training" className={buttonVariants()}>
            Go to your plan
          </Link>
        }
      />
    );

  const inProgress = findInProgressSession(data.data?.sessions ?? []);
  if (inProgress && !startAnyway) {
    return (
      <div className="mx-auto flex max-w-xl flex-col gap-4">
        <h1 className="font-display text-[1.875rem] leading-[1.02] font-bold">
          You have a workout in progress
        </h1>
        <p className="text-muted">
          <span className="font-medium text-foreground">{inProgress.session.title}</span> isn&apos;t finished
          yet. Resume it, or start {day.title} as a new workout.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link
            href={`/app/training/workout?session=${encodeURIComponent(inProgress.session.id)}`}
            className={buttonVariants({ size: "lg", className: "sm:flex-1" })}
          >
            <RotateCcw aria-hidden="true" />
            Resume {inProgress.session.title}
          </Link>
          <Button variant="secondary" size="lg" className="sm:flex-1" onClick={() => setStartAnyway(true)}>
            <Play aria-hidden="true" />
            Start {day.title}
          </Button>
        </div>
      </div>
    );
  }
  return <Creator program={program} day={day} sessions={data.data?.sessions ?? []} />;
}

/** Creates the session once (guarded against effect double-invocation) and opens the logger. */
function Creator({
  program,
  day,
  sessions,
}: {
  program: Program;
  day: PlanDay;
  sessions: SessionWithSets[];
}) {
  const store = useStore();
  const liftUnits = useLiftUnits();
  const router = useRouter();
  const started = React.useRef(false);
  const [error, setError] = React.useState<Error | null>(null);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    if (started.current) return;
    started.current = true;
    makeUpIfMissed(store, program, day, sessions)
      .then(() => createSessionFromDay(store, program, day, { newId, now: new Date(), units: liftUnits }))
      .then(({ session, sets }) => {
        // Queue first (crash-safe), send in the background, open the logger immediately.
        void queueAndFlush(store, [
          { kind: "session", session },
          ...sets.map((set) => ({ kind: "set" as const, set })),
        ]).catch(() => undefined);
        router.replace(`/app/training/workout?session=${encodeURIComponent(session.id)}`);
      })
      .catch((err: unknown) => {
        started.current = false;
        setError(err instanceof Error ? err : new Error("Couldn't start the workout"));
      });
  }, [store, program, day, sessions, router, attempt]);

  if (error)
    return (
      <ErrorBlock
        title="Couldn't start the workout"
        error={error}
        onRetry={() => {
          setError(null);
          setAttempt((a) => a + 1);
        }}
      />
    );
  return <LoadingBlock label={`Starting ${day.title}`} rows={3} />;
}

/**
 * Starting a workout that was missed earlier this week makes it up: it moves
 * to today and the rest of the week moves back, as "Do it today" does. Best
 * effort: the workout starts either way.
 */
async function makeUpIfMissed(
  store: DataStore,
  program: Program,
  day: PlanDay,
  sessions: SessionWithSets[],
): Promise<void> {
  const today = toIsoDate(new Date());
  const ctx = { program, sessions };
  if (!missedThisWeek(ctx, today).some((m) => m.key === day.key)) return;
  const catchUp = planCatchUp(ctx, today, [day.key]);
  if (!catchUp) return;
  await store
    .saveWeekChanges(program.id, withWeekChange(program.weekChanges, catchUp.change))
    .catch(() => undefined);
}

function WorkoutLanding() {
  const data = useProgramAndSessions();
  if (data.loading && !data.data) return <LoadingBlock label="Loading" rows={2} />;
  if (data.error)
    return <ErrorBlock title="Couldn't load your plan" error={data.error} onRetry={data.reload} />;
  const program = data.data?.program ?? null;
  const sessions: SessionWithSets[] = data.data?.sessions ?? [];
  const inProgress = findInProgressSession(sessions);
  if (inProgress) {
    return (
      <EmptyState
        icon={RotateCcw}
        title={`${inProgress.session.title} is in progress`}
        description="Pick up where you left off. Everything you logged is saved."
        action={
          <Link
            href={`/app/training/workout?session=${encodeURIComponent(inProgress.session.id)}`}
            className={buttonVariants({ size: "lg" })}
          >
            Resume workout
          </Link>
        }
      />
    );
  }
  if (!program) return <NoPlan />;
  const today = scheduledDayFor(program.plan, new Date(), program.weekChanges);
  return (
    <EmptyState
      icon={Dumbbell}
      title={today && today.exercises.length > 0 ? `Today: ${today.title}` : "No workout open"}
      description={
        today && today.exercises.length > 0
          ? `${today.focus} · about ${formatMinutes(today.estimatedMinutes)}`
          : "Choose a workout from your plan to start logging."
      }
      action={
        <>
          {today && today.exercises.length > 0 ? (
            <Link
              href={`/app/training/workout?day=${encodeURIComponent(today.key)}`}
              className={buttonVariants({ size: "lg" })}
            >
              <Play aria-hidden="true" />
              Start today&apos;s workout
            </Link>
          ) : null}
          <Link href="/app/training" className={buttonVariants({ variant: "secondary", size: "lg" })}>
            View plan
          </Link>
        </>
      }
    />
  );
}
