"use client";

import { ArrowRight, Trophy } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useDataStore, useStore } from "@/lib/data/provider";
import { getExercise, isExerciseAllowed } from "@/lib/domain/training";
import { formatWeight } from "@/lib/domain/units";
import { useAsync } from "@/lib/hooks/use-async";
import { EXERCISE_KIND_LABELS, LIMITATION_TEXT, equipmentLabel, muscleLabel } from "@/lib/training/labels";
import { exerciseStats, formatSetResult, repsUnit } from "@/lib/training/workout";

import { PainNote } from "./page-state";

export interface ExerciseDetailDialogProps {
  exerciseId: string | null;
  onOpenChange: (open: boolean) => void;
  /** Called when a substitute is chosen, to show that exercise instead. */
  onSelectExercise: (id: string) => void;
}

function formatDay(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[(m ?? 1) - 1]} ${d}, ${y}`;
}

export function ExerciseDetailDialog({
  exerciseId,
  onOpenChange,
  onSelectExercise,
}: ExerciseDetailDialogProps) {
  const exercise = exerciseId ? getExercise(exerciseId) : undefined;
  return (
    <Dialog
      open={exerciseId !== null}
      onOpenChange={onOpenChange}
      title={exercise?.name ?? "Exercise"}
      description={
        exercise ? (
          <span>
            {EXERCISE_KIND_LABELS[exercise.kind]} ·{" "}
            {exercise.equipment.length > 0
              ? exercise.equipment.map(equipmentLabel).join(", ")
              : "No equipment"}
          </span>
        ) : undefined
      }
      size="md"
      footer={
        <Button variant="secondary" onClick={() => onOpenChange(false)}>
          Close
        </Button>
      }
    >
      {exercise ? (
        <ExerciseDetailBody key={exercise.id} exerciseId={exercise.id} onSelectExercise={onSelectExercise} />
      ) : exerciseId ? (
        <p className="text-sm text-muted">This exercise isn&apos;t in the library anymore.</p>
      ) : null}
    </Dialog>
  );
}

function ExerciseDetailBody({
  exerciseId,
  onSelectExercise,
}: {
  exerciseId: string;
  onSelectExercise: (id: string) => void;
}) {
  const store = useStore();
  const { profile } = useDataStore();
  const units = profile?.units ?? "metric";
  const exercise = getExercise(exerciseId);
  const history = useAsync(() => store.listExerciseHistory(exerciseId, 200), [store, exerciseId]);

  if (!exercise) return null;
  const stats = history.data ? exerciseStats(history.data, exerciseId) : null;
  const unit = repsUnit(exercise);
  const opts = { equipment: profile?.equipment ?? [], limitations: profile?.limitations ?? [] };
  const flagged = exercise.avoidWith.filter((l) => profile?.limitations.includes(l));

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="ex-muscles">
        <h3 id="ex-muscles" className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
          Muscles
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {exercise.primaryMuscles.map((m) => (
            <Badge key={m} variant="accent">
              {muscleLabel(m)}
            </Badge>
          ))}
          {exercise.secondaryMuscles.map((m) => (
            <Badge key={m} variant="neutral">
              {muscleLabel(m)}
            </Badge>
          ))}
        </div>
        <p className="mt-2 text-xs text-subtle">
          Highlighted: primary. Grey: secondary (counted as half a set).
        </p>
      </section>

      <section aria-labelledby="ex-cues">
        <h3 id="ex-cues" className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
          Technique cues
        </h3>
        <ol className="flex flex-col gap-2">
          {exercise.cues.map((cue, i) => (
            <li key={cue} className="flex gap-3 text-sm leading-relaxed">
              <span className="tabular mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-surface-3 text-xs font-semibold text-muted">
                {i + 1}
              </span>
              <span>{cue}</span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="ex-history" className="rounded-xl border border-border bg-surface-2 p-4">
        <h3 id="ex-history" className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
          Your history
        </h3>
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
        ) : stats?.last ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {stats.bestE1rm ? (
              <div>
                <dt className="flex items-center gap-1.5 text-muted">
                  <Trophy className="size-3.5 text-accent" aria-hidden="true" />
                  Best estimated 1RM
                </dt>
                <dd className="tabular mt-0.5 font-semibold">
                  {formatWeight(stats.bestE1rm.value, units)}
                  <span className="ml-1.5 text-xs font-normal text-subtle">
                    from {formatSetResult(stats.bestE1rm, units)} on {formatDay(stats.bestE1rm.achievedOn)}
                  </span>
                </dd>
              </div>
            ) : stats.bestReps ? (
              <div>
                <dt className="flex items-center gap-1.5 text-muted">
                  <Trophy className="size-3.5 text-accent" aria-hidden="true" />
                  Best set
                </dt>
                <dd className="tabular mt-0.5 font-semibold">
                  {stats.bestReps.value} {unit === "min" ? "min" : "reps"}
                </dd>
              </div>
            ) : null}
            <div>
              <dt className="text-muted">Last time · {formatDay(stats.last.session.startedAt)}</dt>
              <dd className="tabular mt-0.5 font-semibold">
                {stats.last.sets.map((s) => formatSetResult(s, units, unit)).join(", ")}
              </dd>
            </div>
            {stats.bestE1rm ? (
              <p className="text-xs text-subtle sm:col-span-2">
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

      {exercise.substitutes.length > 0 ? (
        <section aria-labelledby="ex-subs">
          <h3 id="ex-subs" className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
            Substitutes
          </h3>
          <ul className="flex flex-col gap-1.5">
            {exercise.substitutes.map((id) => {
              const sub = getExercise(id);
              if (!sub) return null;
              const allowed = isExerciseAllowed(sub, opts);
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => onSelectExercise(id)}
                    className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-border bg-surface-2 px-3 py-2 text-left text-sm transition-colors hover:border-border-strong hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium">{sub.name}</span>
                      <span className="block text-xs text-subtle">
                        {sub.equipment.length > 0
                          ? sub.equipment.map(equipmentLabel).join(", ")
                          : "No equipment"}
                        {allowed ? "" : " · not available with your setup"}
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {exercise.avoidWith.length > 0 ? (
        <section aria-labelledby="ex-avoid">
          <h3 id="ex-avoid" className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
            Avoid if
          </h3>
          <ul className="flex flex-col gap-2">
            {exercise.avoidWith.map((l) => (
              <li key={l} className="text-sm leading-relaxed">
                <span className="font-medium">{LIMITATION_TEXT[l].label}:</span>{" "}
                <span className="text-muted">{LIMITATION_TEXT[l].explain}</span>
              </li>
            ))}
          </ul>
          {flagged.length > 0 ? (
            <p className="mt-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning">
              You flagged {flagged.map((l) => LIMITATION_TEXT[l].label.toLowerCase()).join(" and ")} in your
              profile, so your generated plan leaves this one out.
            </p>
          ) : null}
        </section>
      ) : null}

      <PainNote />
    </div>
  );
}
