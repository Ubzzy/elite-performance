"use client";

import { CalendarDays, History, Layers, PartyPopper, Trophy } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { markInstallEligible } from "@/components/app/install-app";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Stat, StatGroup } from "@/components/ui/stat";
import { amountRecordLabel, getExercise, recordAmount } from "@/lib/domain/training";
import { formatWeight } from "@/lib/domain/units";
import { muscleLabel } from "@/lib/training/labels";
import { muscleBreakdown } from "@/lib/training/records";
import { formatLoadVolume, formatMinutes, groupThousands, type SessionSummary } from "@/lib/training/workout";
import type { PersonalRecord, UnitSystem, WorkoutSession, WorkoutSet } from "@/lib/types";

function prText(pr: PersonalRecord, units: UnitSystem): { label: string; detail: string } {
  const name = getExercise(pr.exerciseId)?.name ?? pr.exerciseId;
  switch (pr.kind) {
    case "e1rm":
      return {
        label: `${name}: estimated 1RM ${formatWeight(pr.value, units)}`,
        detail: `from ${formatWeight(pr.weightKg, units)} × ${pr.reps} (an estimate, not a max to test)`,
      };
    case "weight":
      return {
        label: `${name}: heaviest set ${formatWeight(pr.value, units)}`,
        detail: `for ${recordAmount(pr.exerciseId, pr.reps ?? 0)}`,
      };
    case "reps_at_weight":
    default:
      return {
        label: `${name}: ${recordAmount(pr.exerciseId, pr.value)}`,
        detail: `${amountRecordLabel(pr.exerciseId).toLowerCase()} in a set`,
      };
  }
}

/** "4.5 sets" / "1 set" */
function setsText(n: number): string {
  const v = Math.round(n * 2) / 2;
  return `${groupThousands(v)} ${v === 1 ? "set" : "sets"}`;
}

export function WorkoutSummary({
  session,
  summary,
  sets,
  prs,
  units,
  justFinished,
}: {
  session: WorkoutSession;
  summary: SessionSummary;
  /** All sets of the session (only completed working sets count toward muscles). */
  sets: WorkoutSet[];
  /** undefined while records are being checked. */
  prs: PersonalRecord[] | undefined;
  units: UnitSystem;
  justFinished: boolean;
}) {
  const muscles = muscleBreakdown(sets);
  const maxMuscle = muscles[0]?.sets ?? 0;
  React.useEffect(() => {
    if (justFinished) markInstallEligible();
  }, [justFinished]);
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <section
        aria-labelledby="summary-title"
        className="overflow-hidden rounded-xl bg-surface-2 p-6 text-center"
      >
        <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
          <PartyPopper className="size-6" aria-hidden="true" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-subtle">
          {justFinished ? "Workout complete" : "Finished workout"}
        </p>
        <h1 id="summary-title" className="mt-1 font-display text-[1.875rem] leading-[1.02] font-bold">
          {session.title}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {justFinished ? "Saved. Recovery starts now: eat, hydrate and sleep well." : "Here's how it went."}
        </p>
      </section>

      <Card>
        <CardContent className="pt-5">
          <StatGroup className="sm:grid-cols-4">
            <Stat
              label="Duration"
              value={summary.durationMinutes !== null ? formatMinutes(summary.durationMinutes) : "—"}
            />
            <Stat
              label="Sets completed"
              value={groupThousands(summary.completedSets)}
              hint={`${summary.workingSets} working`}
            />
            <Stat
              label="Volume"
              value={formatLoadVolume(summary.volumeKg, units)}
              hint="weight × reps, working sets"
            />
            <Stat
              label="Records"
              value={prs === undefined ? "…" : prs.length}
              hint={prs === undefined ? "checking" : prs.length === 1 ? "new best" : "new bests"}
            />
          </StatGroup>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-5">
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <Trophy className="size-4 text-accent-ink" aria-hidden="true" />
            Personal records
          </h2>
          {prs === undefined ? (
            <div role="status" aria-busy="true" className="flex flex-col gap-2">
              <span className="sr-only">Checking for personal records</span>
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-5 w-1/2" />
            </div>
          ) : prs.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {prs.map((pr) => {
                const t = prText(pr, units);
                return (
                  <li
                    key={`${pr.exerciseId}-${pr.kind}`}
                    className="rounded-lg border border-accent/25 bg-accent-soft/50 px-3 py-2"
                  >
                    <p className="text-sm font-semibold text-foreground">{t.label}</p>
                    <p className="text-xs text-muted">{t.detail}</p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">
              No new records this time. Consistent, well-executed sessions are what build them.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <Layers className="size-4 text-secondary" aria-hidden="true" />
            Muscles worked
          </h2>
          <p className="mb-4 mt-1 text-xs text-muted">
            Completed working sets per muscle. Main muscles count as 1 set, helper muscles as 0.5.
          </p>
          {muscles.length > 0 ? (
            <ul className="flex flex-col gap-2.5">
              {muscles.map((m) => (
                <li
                  key={m.muscle}
                  className="grid grid-cols-[6.5rem_minmax(0,1fr)_4.5rem] items-center gap-3"
                >
                  <span className="truncate text-sm text-foreground">{muscleLabel(m.muscle)}</span>
                  <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-surface-3">
                    <span
                      className="block h-full rounded-full bg-secondary"
                      style={{ width: `${maxMuscle > 0 ? Math.max(6, (m.sets / maxMuscle) * 100) : 0}%` }}
                    />
                  </span>
                  <span className="tabular text-right text-sm font-semibold text-foreground">
                    {setsText(m.sets)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">
              No completed working sets counted toward muscle volume in this workout.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Link href="/app/training" className={buttonVariants({ size: "lg", className: "sm:flex-1" })}>
          <CalendarDays aria-hidden="true" />
          Back to plan
        </Link>
        <Link
          href={`/app/training/history?session=${encodeURIComponent(session.id)}`}
          className={buttonVariants({ variant: "secondary", size: "lg", className: "sm:flex-1" })}
        >
          <History aria-hidden="true" />
          View sets
        </Link>
      </div>
    </div>
  );
}
