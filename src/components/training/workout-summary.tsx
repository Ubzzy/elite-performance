"use client";

import { CalendarDays, History, PartyPopper, Trophy } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Stat, StatGroup } from "@/components/ui/stat";
import { getExercise } from "@/lib/domain/training";
import { formatWeight } from "@/lib/domain/units";
import { formatLoadVolume, formatMinutes, type SessionSummary } from "@/lib/training/workout";
import type { PersonalRecord, UnitSystem, WorkoutSession } from "@/lib/types";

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
        detail: `for ${pr.reps} reps`,
      };
    case "reps_at_weight":
    default:
      return { label: `${name}: ${pr.value} reps`, detail: "most reps in a set" };
  }
}

export function WorkoutSummary({
  session,
  summary,
  prs,
  units,
  justFinished,
}: {
  session: WorkoutSession;
  summary: SessionSummary;
  /** undefined while records are being checked. */
  prs: PersonalRecord[] | undefined;
  units: UnitSystem;
  justFinished: boolean;
}) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <section
        aria-labelledby="summary-title"
        className="overflow-hidden rounded-2xl border border-accent/25 bg-gradient-to-br from-accent-soft via-surface to-surface p-6 text-center shadow-card"
      >
        <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
          <PartyPopper className="size-6" aria-hidden="true" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">
          {justFinished ? "Workout complete" : "Finished workout"}
        </p>
        <h1 id="summary-title" className="mt-1 text-2xl font-bold tracking-tight">
          {session.title}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {justFinished ? "Saved. Recovery starts now: eat, hydrate and sleep well." : "Here's how it went."}
        </p>
      </section>

      <Card>
        <CardContent className="pt-5">
          <StatGroup>
            <Stat
              label="Duration"
              value={summary.durationMinutes !== null ? formatMinutes(summary.durationMinutes) : "—"}
            />
            <Stat
              label="Sets completed"
              value={summary.completedSets}
              hint={`${summary.workingSets} working`}
            />
            <Stat
              label="Volume"
              value={formatLoadVolume(summary.volumeKg, units)}
              hint="weight × reps, working sets"
            />
          </StatGroup>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-5">
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <Trophy className="size-4 text-accent" aria-hidden="true" />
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

      <div className="flex flex-col gap-2 sm:flex-row">
        <Link href="/app/training" className={buttonVariants({ size: "lg", className: "flex-1" })}>
          <CalendarDays aria-hidden="true" />
          Back to plan
        </Link>
        <Link
          href={`/app/training/history?session=${encodeURIComponent(session.id)}`}
          className={buttonVariants({ variant: "secondary", size: "lg", className: "flex-1" })}
        >
          <History aria-hidden="true" />
          View sets
        </Link>
      </div>
    </div>
  );
}
