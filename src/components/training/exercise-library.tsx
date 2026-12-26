"use client";

import { SearchX, X } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { PageHeader } from "@/components/app/page-header";
import { ExerciseTile } from "@/components/exercise-library/exercise-tile";
import { ExerciseUrlDialog, EXERCISE_PARAM } from "@/components/exercise-library/exercise-url-dialog";
import {
  DEFAULT_FILTERS,
  filterExercises,
  hasActiveFilters,
  matchesFilters,
  planUsage,
  type LibraryFilters,
} from "@/components/exercise-library/filter";
import { FilterPanel } from "@/components/exercise-library/filter-panel";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useDataStore, useStore } from "@/lib/data/provider";
import { EXERCISES, getExercise, isExerciseAllowed, type AvailabilityOptions } from "@/lib/domain/training";
import { useAsync } from "@/lib/hooks/use-async";
import type { Exercise } from "@/lib/types";

import { ErrorBlock } from "./page-state";
import { TrainingNav } from "./training-nav";

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function ExerciseLibrary() {
  const store = useStore();
  const { profile } = useDataStore();
  const router = useRouter();
  const program = useAsync(() => store.getActiveProgram(), [store]);

  const [filters, setFilters] = React.useState<LibraryFilters>(DEFAULT_FILTERS);
  const deferred = React.useDeferredValue(filters);

  // Optimistic dialog state while router.replace() updates ?exercise=.
  const [pendingId, setPendingId] = React.useOptimistic<string | null | undefined>(undefined);
  const showExercise = React.useCallback(
    (id: string | null) => {
      React.startTransition(() => {
        setPendingId(id);
        const params = new URLSearchParams(window.location.search);
        if (id) params.set(EXERCISE_PARAM, id);
        else params.delete(EXERCISE_PARAM);
        const qs = params.toString();
        router.replace(`${window.location.pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
      });
    },
    [router, setPendingId],
  );

  const availability = React.useMemo<AvailabilityOptions | null>(
    () => (profile ? { equipment: profile.equipment, limitations: profile.limitations } : null),
    [profile],
  );

  const usage = React.useMemo(() => planUsage(program.data?.plan), [program.data]);

  const planResults = React.useMemo(
    () =>
      [...usage.keys()]
        .map((id) => getExercise(id))
        .filter((e): e is Exercise => !!e && matchesFilters(e, deferred, availability)),
    [usage, deferred, availability],
  );
  const results = React.useMemo(
    () => filterExercises(EXERCISES, deferred, availability),
    [deferred, availability],
  );

  const active = hasActiveFilters(filters);
  const reset = () => setFilters(DEFAULT_FILTERS);
  const hasPlan = usage.size > 0;
  const stale = deferred !== filters;

  const fits = (e: Exercise) => !availability || isExerciseAllowed(e, availability);

  return (
    <>
      <TrainingNav />
      <PageHeader
        title="Exercise library"
        description="Technique guides, target muscles, common mistakes and substitutes for every exercise your plan can use."
      />

      <FilterPanel filters={filters} onChange={setFilters} canFitMine={!!profile} />

      <div className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted" role="status" aria-live="polite" aria-atomic="true">
          {results.length === 0
            ? "No exercises match"
            : `${plural(results.length, "exercise", "exercises")}${
                hasPlan ? ` · ${planResults.length} in your plan` : ""
              }`}
        </p>
        {active ? (
          <Button variant="ghost" size="sm" onClick={reset}>
            <X aria-hidden="true" />
            Clear filters
          </Button>
        ) : null}
      </div>

      <div className={stale ? "opacity-70 transition-opacity" : "transition-opacity"}>
        {results.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No exercises match"
            description={
              filters.fitsMine && profile
                ? "Try a different word, fewer chips, or turn off “Fits my equipment”."
                : "Try a different word or fewer chips."
            }
            action={
              <Button variant="secondary" onClick={reset}>
                Clear filters
              </Button>
            }
            compact
          />
        ) : (
          <div className="flex flex-col gap-8">
            {program.loading && !program.data ? (
              <section aria-busy="true" aria-label="In your plan">
                <span className="sr-only">Loading your plan</span>
                <Skeleton className="mb-3 h-5 w-32" />
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  <Skeleton className="h-32 rounded-xl" />
                  <Skeleton className="h-32 rounded-xl" />
                </div>
              </section>
            ) : program.error ? (
              <ErrorBlock title="Couldn't load your plan" error={program.error} onRetry={program.reload} />
            ) : planResults.length > 0 ? (
              <LibrarySection
                id="library-plan"
                title="In your plan"
                subtitle={`${program.data?.plan.name ?? "Active plan"} · in plan order`}
              >
                {planResults.map((e) => (
                  <li key={e.id}>
                    <ExerciseTile
                      exercise={e}
                      onOpen={showExercise}
                      appearances={usage.get(e.id)}
                      showDays
                      fits={fits(e)}
                    />
                  </li>
                ))}
              </LibrarySection>
            ) : null}

            <LibrarySection
              id="library-all"
              title="All exercises"
              subtitle={plural(results.length, "exercise", "exercises")}
            >
              {results.map((e) => (
                <li key={e.id}>
                  <ExerciseTile
                    exercise={e}
                    onOpen={showExercise}
                    appearances={usage.get(e.id)}
                    fits={fits(e)}
                  />
                </li>
              ))}
            </LibrarySection>
          </div>
        )}
      </div>

      <React.Suspense fallback={null}>
        <ExerciseUrlDialog pendingId={pendingId} onShow={showExercise} usage={usage} />
      </React.Suspense>
    </>
  );
}

function LibrarySection({
  id,
  title,
  subtitle,
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id={id} className="text-lg font-semibold tracking-tight text-foreground">
          {title}
        </h2>
        {subtitle ? <span className="text-sm text-subtle">{subtitle}</span> : null}
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{children}</ul>
    </section>
  );
}
