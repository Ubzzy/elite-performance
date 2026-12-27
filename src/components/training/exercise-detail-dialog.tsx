"use client";

import { AlertTriangle, ArrowRight, CalendarDays, CircleX, Info, Trophy } from "lucide-react";
import * as React from "react";

import { DifficultyBadge, EquipmentBadges } from "@/components/exercise-library/badges";
import type { PlanAppearance } from "@/components/exercise-library/filter";
import { ExerciseDemo, hasDemo } from "@/components/exercise-demo/exercise-demo";
import { HIGHLIGHT_FILL, MuscleMap } from "@/components/muscle-map/muscle-map";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useDataStore, useStore } from "@/lib/data/provider";
import { findPersonalRecords, getExercise, isExerciseAllowed } from "@/lib/domain/training";
import { formatWeight } from "@/lib/domain/units";
import { useAsync } from "@/lib/hooks/use-async";
import { EXERCISE_KIND_LABELS, LIMITATION_TEXT, muscleLabel, weekdayLabel } from "@/lib/training/labels";
import { exerciseStats, formatSetResult, repsUnit } from "@/lib/training/workout";
import type { Exercise, MuscleGroup, SessionWithSets, UnitSystem } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface ExerciseDetailDialogProps {
  exerciseId: string | null;
  onOpenChange: (open: boolean) => void;
  /** Called when a substitute is chosen, to show that exercise instead. */
  onSelectExercise: (id: string) => void;
  /** Optional: days this exercise appears in the active plan. */
  planAppearances?: PlanAppearance[];
}

function formatDay(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[(m ?? 1) - 1]} ${d}, ${y}`;
}

/** Full-height bottom sheet on small screens, centred dialog from `sm` up. */
const SHEET_ON_MOBILE =
  "max-sm:mb-0 max-sm:mt-auto max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:[&>div]:max-h-[94dvh]";

export function ExerciseDetailDialog({
  exerciseId,
  onOpenChange,
  onSelectExercise,
  planAppearances,
}: ExerciseDetailDialogProps) {
  const exercise = exerciseId ? getExercise(exerciseId) : undefined;
  return (
    <Dialog
      open={exerciseId !== null}
      onOpenChange={onOpenChange}
      title={exercise?.name ?? "Exercise"}
      description={
        exercise ? (
          <span className="flex flex-wrap items-center gap-1.5">
            <DifficultyBadge level={exercise.difficulty} />
            <span className="sr-only">,</span>
            <span className="text-xs text-subtle">{EXERCISE_KIND_LABELS[exercise.kind]}</span>
            <span className="sr-only">, equipment:</span>
            <EquipmentBadges exercise={exercise} className="contents" />
          </span>
        ) : undefined
      }
      size="lg"
      className={SHEET_ON_MOBILE}
      footer={
        <Button variant="secondary" onClick={() => onOpenChange(false)}>
          Close
        </Button>
      }
    >
      {exercise ? (
        <ExerciseDetailBody
          key={exercise.id}
          exercise={exercise}
          onSelectExercise={onSelectExercise}
          planAppearances={planAppearances}
        />
      ) : exerciseId ? (
        <p className="text-sm text-muted">This exercise isn&apos;t in the library anymore.</p>
      ) : null}
    </Dialog>
  );
}

function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h3 id={id} className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted">
      {children}
    </h3>
  );
}

function MuscleList({
  label,
  muscles,
  tone,
}: {
  label: string;
  muscles: MuscleGroup[];
  tone: "primary" | "secondary";
}) {
  if (muscles.length === 0) return null;
  return (
    <div>
      <dt className="flex items-center gap-2 text-xs font-medium text-muted">
        <span
          aria-hidden="true"
          className="inline-block size-2.5 rounded-sm"
          style={{ background: HIGHLIGHT_FILL[tone] }}
        />
        {label}
      </dt>
      <dd className="mt-1 text-sm text-foreground">{muscles.map(muscleLabel).join(", ")}</dd>
    </div>
  );
}

function ExerciseDetailBody({
  exercise,
  onSelectExercise,
  planAppearances,
}: {
  exercise: Exercise;
  onSelectExercise: (id: string) => void;
  planAppearances?: PlanAppearance[];
}) {
  const { profile } = useDataStore();
  const opts = { equipment: profile?.equipment ?? [], limitations: profile?.limitations ?? [] };
  const flagged = exercise.avoidWith.filter((l) => profile?.limitations.includes(l));
  const mistakes = exercise.commonMistakes ?? [];
  const subs = exercise.substitutes.map((id) => getExercise(id)).filter((e): e is Exercise => !!e);

  // Start each exercise at the top: the Dialog focuses [data-autofocus] when it
  // opens, and this covers switching exercises (substitutes) while it is open.
  const rootRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    rootRef.current?.focus();
  }, []);

  return (
    <div ref={rootRef} tabIndex={-1} data-autofocus className="flex flex-col gap-6 outline-none">
      {hasDemo(exercise.id) ? (
        <section aria-labelledby="ex-demo" className="flex flex-col gap-2">
          <SectionTitle id="ex-demo">How it moves</SectionTitle>
          <ExerciseDemo exerciseId={exercise.id} name={exercise.name} />
        </section>
      ) : null}
      <section
        aria-labelledby="ex-muscles"
        className="grid items-center gap-4 rounded-xl border border-transparent bg-surface-2 p-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"
      >
        <div className="flex justify-center">
          <MuscleMap
            size="md"
            view="both"
            interactive={false}
            highlight={{ primary: exercise.primaryMuscles, secondary: exercise.secondaryMuscles }}
            label={`Body diagram of the muscles ${exercise.name} works (listed alongside)`}
          />
        </div>
        <div className="flex flex-col gap-3">
          <SectionTitle id="ex-muscles">Muscles worked</SectionTitle>
          <dl className="flex flex-col gap-3">
            <MuscleList label="Primary" muscles={exercise.primaryMuscles} tone="primary" />
            <MuscleList label="Secondary" muscles={exercise.secondaryMuscles} tone="secondary" />
          </dl>
          <p className="text-xs leading-relaxed text-subtle">
            Secondary muscles count as half a set toward your weekly volume.
          </p>
          {planAppearances && planAppearances.length > 0 ? (
            <p className="flex items-start gap-1.5 text-sm text-foreground">
              <CalendarDays className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden="true" />
              <span>
                In your plan:{" "}
                {planAppearances.map((a) => `${weekdayLabel(a.weekday)} (${a.title})`).join(", ")}
              </span>
            </p>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="ex-guide">
        <SectionTitle id="ex-guide">Technique guide</SectionTitle>
        <ol className="flex flex-col gap-2.5">
          {exercise.cues.map((cue, i) => (
            <li key={cue} className="flex gap-3 text-sm leading-relaxed">
              <span className="tabular mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent-ink">
                {i + 1}
              </span>
              <span>{cue}</span>
            </li>
          ))}
        </ol>
      </section>

      {mistakes.length > 0 ? (
        <section aria-labelledby="ex-mistakes">
          <SectionTitle id="ex-mistakes">Common mistakes</SectionTitle>
          <ul className="flex flex-col gap-2">
            {mistakes.map((m) => (
              <li key={m} className="flex gap-2.5 text-sm leading-relaxed">
                <CircleX className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                <span>{m}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <HistorySection exercise={exercise} units={profile?.units ?? "metric"} />

      {subs.length > 0 ? (
        <section aria-labelledby="ex-subs">
          <SectionTitle id="ex-subs">Substitutes</SectionTitle>
          <ul className="flex flex-wrap gap-2">
            {subs.map((sub) => {
              const allowed = isExerciseAllowed(sub, opts);
              return (
                <li key={sub.id}>
                  <button
                    type="button"
                    onClick={() => onSelectExercise(sub.id)}
                    className={cn(
                      "inline-flex min-h-11 items-center gap-2 rounded-full border border-transparent bg-surface-2 px-4 text-sm font-medium transition-colors",
                      "hover:border-border-strong hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      !allowed && "text-muted",
                    )}
                  >
                    {sub.name}
                    {allowed ? null : <span className="text-xs text-subtle">· not in your setup</span>}
                    <ArrowRight className="size-3.5 text-muted" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {exercise.avoidWith.length > 0 ? (
        <section aria-labelledby="ex-avoid">
          <SectionTitle id="ex-avoid">Avoid if</SectionTitle>
          <ul className="flex flex-col gap-2">
            {exercise.avoidWith.map((l) => (
              <li key={l} className="text-sm leading-relaxed">
                <span className="font-medium">{LIMITATION_TEXT[l].label}:</span>{" "}
                <span className="text-muted">{LIMITATION_TEXT[l].explain}</span>
              </li>
            ))}
          </ul>
          {flagged.length > 0 ? (
            <p className="mt-2 flex gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                You flagged {flagged.map((l) => LIMITATION_TEXT[l].label.toLowerCase()).join(" and ")} in your
                profile, so your generated plan leaves this one out.
              </span>
            </p>
          ) : null}
        </section>
      ) : null}

      <p className="flex gap-2 text-xs leading-relaxed text-subtle">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <span>
          Technique guides are written for this app. Stop an exercise that causes pain (not normal muscle
          effort).
        </span>
      </p>
    </div>
  );
}

interface HistorySummary {
  bestE1rm: { value: number; weightKg: number | null; reps: number | null; achievedOn: string } | null;
  bestSet: { weightKg: number | null; reps: number | null; achievedOn: string } | null;
  last: SessionWithSets | null;
}

function summarize(history: SessionWithSets[], exerciseId: string): HistorySummary {
  const records = findPersonalRecords(history).filter((r) => r.exerciseId === exerciseId);
  const { last } = exerciseStats(history, exerciseId);
  const e1rm = records.find((r) => r.kind === "e1rm") ?? null;
  const heaviest = records.find((r) => r.kind === "weight") ?? null;
  const mostReps = records.find((r) => r.kind === "reps_at_weight") ?? null;
  return { bestE1rm: e1rm, bestSet: heaviest ?? mostReps, last };
}

function HistorySection({ exercise, units }: { exercise: Exercise; units: UnitSystem }) {
  const store = useStore();
  const history = useAsync(() => store.listExerciseHistory(exercise.id, 200), [store, exercise.id]);
  const unit = repsUnit(exercise);
  const summary = history.data ? summarize(history.data, exercise.id) : null;

  return (
    <section aria-labelledby="ex-history" className="rounded-xl border border-transparent bg-surface-2 p-4">
      <SectionTitle id="ex-history">Your history</SectionTitle>
      {history.loading && !history.data ? (
        <div role="status" aria-busy="true" className="flex flex-col gap-2">
          <span className="sr-only">Loading your history</span>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-5 w-56" />
        </div>
      ) : history.error ? (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted">Couldn&apos;t load your history.</span>
          <Button size="sm" variant="ghost" onClick={history.reload}>
            Retry
          </Button>
        </div>
      ) : summary?.last ? (
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          {summary.bestE1rm ? (
            <div>
              <dt className="flex items-center gap-1.5 text-muted">
                <Trophy className="size-3.5 text-accent-ink" aria-hidden="true" />
                Best estimated 1RM
              </dt>
              <dd className="tabular mt-0.5 font-semibold">
                {formatWeight(summary.bestE1rm.value, units)}
                <span className="block text-xs font-normal text-subtle">
                  {formatDay(summary.bestE1rm.achievedOn)}
                </span>
              </dd>
            </div>
          ) : null}
          {summary.bestSet ? (
            <div>
              <dt className="text-muted">{summary.bestSet.weightKg ? "Heaviest set" : "Best set"}</dt>
              <dd className="tabular mt-0.5 font-semibold">
                {formatSetResult(summary.bestSet, units, unit)}
                <span className="block text-xs font-normal text-subtle">
                  {formatDay(summary.bestSet.achievedOn)}
                </span>
              </dd>
            </div>
          ) : null}
          <div>
            <dt className="text-muted">Last performed</dt>
            <dd className="tabular mt-0.5 font-semibold">
              {formatDay(summary.last.session.startedAt)}
              <span className="block text-xs font-normal text-subtle">
                {summary.last.sets.map((s) => formatSetResult(s, units, unit)).join(", ")}
              </span>
            </dd>
          </div>
          {summary.bestE1rm ? (
            <p className="text-xs text-subtle sm:col-span-3">
              Estimated 1RM uses the Epley formula. It is an estimate, not a target to test.
            </p>
          ) : null}
        </dl>
      ) : (
        <p className="text-sm text-muted">
          No logged sets yet. Your best and last performance will show here.
        </p>
      )}
    </section>
  );
}
