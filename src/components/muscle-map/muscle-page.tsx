"use client";

import { Dumbbell } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as React from "react";

import { PageHeader } from "@/components/app/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorBlock } from "@/components/training/page-state";
import { useDataStore, useStore } from "@/lib/data/provider";
import {
  ACTIVITY_LEVEL_LABELS,
  ACTIVITY_RANGE_LABELS,
  ACTIVITY_RANGES,
  activityLevel,
  computeMuscleActivity,
  formatSets,
  localIsoDate,
  MUSCLE_NAMES,
  muscleHistory,
  rangeFor,
  sessionsInRange,
  toIntensities,
  undertrained,
  weeklySets,
  type ActivityRangeKind,
} from "@/lib/domain/training/muscle-activity";
import { volumeFromPlan } from "@/lib/domain/training";
import { useAsync } from "@/lib/hooks/use-async";
import type { MuscleGroup } from "@/lib/types";
import { MUSCLE_GROUPS } from "@/lib/types";

import { MuscleDetail, MuscleSummary, periodPhrase } from "./muscle-detail";
import { MuscleMap, MuscleMapLegend } from "./muscle-map";

/** How far back the page loads sessions: covers the 30-day range plus recent history per muscle. */
const HISTORY_DAYS = 120;

function parseRange(v: string | null): ActivityRangeKind {
  return ACTIVITY_RANGES.includes(v as ActivityRangeKind) ? (v as ActivityRangeKind) : "last_7";
}

function parseMuscle(v: string | null): MuscleGroup | null {
  return MUSCLE_GROUPS.includes(v as MuscleGroup) ? (v as MuscleGroup) : null;
}

interface UrlState {
  range: ActivityRangeKind;
  muscle: MuscleGroup | null;
  /** The query string this state came from (or was written to). */
  key: string;
}

function toQuery(range: ActivityRangeKind, muscle: MuscleGroup | null): string {
  const p = new URLSearchParams();
  if (range !== "last_7") p.set("range", range);
  if (muscle) p.set("muscle", muscle);
  return p.toString();
}

/**
 * Range and selection live in the URL (?range=&muscle=) so views can be shared
 * and linked from other screens. Local state updates first for instant feedback;
 * the URL follows via history.replaceState.
 */
function useUrlState(): [UrlState, (range: ActivityRangeKind, muscle: MuscleGroup | null) => void] {
  const params = useSearchParams();
  const current = toQuery(parseRange(params.get("range")), parseMuscle(params.get("muscle")));
  const [state, setState] = React.useState<UrlState>(() => ({
    range: parseRange(params.get("range")),
    muscle: parseMuscle(params.get("muscle")),
    key: current,
  }));
  if (current !== state.key) {
    setState({
      range: parseRange(params.get("range")),
      muscle: parseMuscle(params.get("muscle")),
      key: current,
    });
  }
  const update = React.useCallback((range: ActivityRangeKind, muscle: MuscleGroup | null) => {
    const key = toQuery(range, muscle);
    setState({ range, muscle, key });
    window.history.replaceState(null, "", key ? `?${key}` : window.location.pathname);
  }, []);
  return [state, update];
}

function useIsDesktop(): boolean {
  return React.useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(min-width: 1024px)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => true,
  );
}

/** /app/training/muscles: interactive muscle map with per-muscle detail. */
export function MusclePage() {
  const store = useStore();
  const { profile } = useDataStore();
  const [{ range: rangeKind, muscle: selected }, setUrl] = useUrlState();

  const data = useAsync(async () => {
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (HISTORY_DAYS - 1));
    const [sessions, program] = await Promise.all([
      store.listSessions({ range: { from: localIsoDate(from), to: localIsoDate(now) } }),
      store.getActiveProgram(),
    ]);
    return { sessions: sessions.filter((s) => s.session.completedAt), program, today: localIsoDate(now) };
  }, [store]);

  const experience = profile?.experience ?? "intermediate";
  const filter = React.useMemo(
    () => ({ equipment: profile?.equipment ?? [], limitations: profile?.limitations ?? [] }),
    [profile?.equipment, profile?.limitations],
  );

  const model = React.useMemo(() => {
    if (!data.data) return null;
    const { sessions, program, today } = data.data;
    const [y, m, d] = today.split("-").map(Number);
    const range = rangeFor(rangeKind, new Date(y, m - 1, d, 12));
    const activity = computeMuscleActivity(sessions, range);
    const inRange = sessionsInRange(sessions, range);
    const plan = program?.isActive ? program.plan : null;
    const planned = plan
      ? Object.keys(plan.weeklyVolume ?? {}).length
        ? plan.weeklyVolume
        : volumeFromPlan(plan)
      : undefined;
    return {
      today,
      range,
      activity,
      sessionCount: inRange.length,
      hasAnyWorkout: sessions.length > 0,
      planned,
      intensities: toIntensities(activity, range.weeks, experience),
      undertrainedRows: inRange.length ? undertrained(activity, range.weeks, experience, planned) : [],
      sessions,
    };
  }, [data.data, rangeKind, experience]);

  const panelRef = React.useRef<HTMLDivElement>(null);
  const isDesktop = useIsDesktop();
  const pendingScroll = React.useRef(false);

  const select = React.useCallback(
    (m: MuscleGroup | null) => {
      if (m && !isDesktop) pendingScroll.current = true;
      setUrl(rangeKind, m);
    },
    [isDesktop, rangeKind, setUrl],
  );

  // On small screens the panel sits below the map: bring it into view after a selection.
  React.useEffect(() => {
    if (!pendingScroll.current || !selected) return;
    pendingScroll.current = false;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panelRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [selected]);

  const describe = React.useCallback(
    (m: MuscleGroup) => {
      if (!model) return MUSCLE_NAMES[m];
      const a = model.activity[m];
      const level = activityLevel(weeklySets(a.sets, model.range.weeks), m, experience);
      return `${MUSCLE_NAMES[m]}, ${formatSets(a.sets)} ${a.sets === 1 ? "set" : "sets"} ${periodPhrase(rangeKind)}, ${ACTIVITY_LEVEL_LABELS[level].toLowerCase()}`;
    },
    [model, experience, rangeKind],
  );

  const rangeControl = (
    <Segmented
      label="Time range"
      size="sm"
      value={rangeKind}
      onValueChange={(r) => setUrl(r, selected)}
      options={ACTIVITY_RANGES.map((r) => ({ value: r, label: ACTIVITY_RANGE_LABELS[r] }))}
    />
  );

  return (
    <>
      <PageHeader
        title="Muscle map"
        description="Working sets per muscle from the workouts you've logged. A primary muscle counts a full set, a secondary muscle half a set."
        actions={rangeControl}
      />

      {data.error && !data.data ? (
        <ErrorBlock title="Couldn't load your workouts" error={data.error} onRetry={data.reload} />
      ) : !model ? (
        <MusclePageSkeleton bare />
      ) : (
        <div className="flex flex-col gap-4">
          {!model.hasAnyWorkout ? (
            <EmptyState
              compact
              icon={Dumbbell}
              title="Log a workout and your map fills in"
              description="Each finished session colours the muscles it trained. Until then the figure stays neutral; you can still explore muscles and find exercises for them."
              action={
                <Link href="/app/training" className={buttonVariants({ size: "sm" })}>
                  Go to your plan
                </Link>
              }
            />
          ) : null}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)] lg:items-start">
            <Card className="flex flex-col items-center gap-5 px-3 py-5 sm:px-6 sm:py-7">
              <MuscleMap
                size="lg"
                label={`Muscle map, ${ACTIVITY_RANGE_LABELS[rangeKind].toLowerCase()}`}
                intensities={model.intensities}
                selected={selected}
                onSelect={select}
                describe={describe}
              />
              <MuscleMapLegend />
            </Card>

            <div ref={panelRef} className="scroll-mt-4 lg:sticky lg:top-6">
              <p className="sr-only" role="status">
                {selected ? `Showing details for ${MUSCLE_NAMES[selected]}` : ""}
              </p>
              <Card className="p-5 sm:p-6">
                {selected ? (
                  <MuscleDetail
                    key={selected}
                    muscle={selected}
                    activity={model.activity}
                    weeks={model.range.weeks}
                    rangeKind={rangeKind}
                    experience={experience}
                    filter={filter}
                    history={muscleHistory(model.sessions, selected, 5)}
                    today={model.today}
                    planned={model.planned?.[selected] || undefined}
                    onClear={() => select(null)}
                  />
                ) : (
                  <MuscleSummary
                    activity={model.activity}
                    weeks={model.range.weeks}
                    rangeKind={rangeKind}
                    experience={experience}
                    sessionCount={model.sessionCount}
                    undertrainedRows={model.undertrainedRows}
                    hasPlan={!!model.planned}
                    onSelect={select}
                  />
                )}
              </Card>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Loading placeholder shaped like the page. */
export function MusclePageSkeleton({ bare = false }: { bare?: boolean }) {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-4">
      <span className="sr-only">Loading your muscle map</span>
      {bare ? null : (
        <div className="mb-2 flex flex-col gap-3">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-full max-w-lg" />
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]">
        <Skeleton className="h-[540px] w-full rounded-xl sm:h-[600px]" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    </div>
  );
}
