"use client";

import { AlertTriangle, RotateCcw, SlidersHorizontal } from "lucide-react";
import * as React from "react";

import { useLiftUnits } from "@/lib/domain/use-lift-units";
import { InstallNudge } from "@/components/app/install-app";
import { PageHeader } from "@/components/app/page-header";
import { MuscleMapCard } from "@/components/muscle-map/muscle-map-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useDataStore, useStore } from "@/lib/data/provider";
import {
  addDaysIso,
  sessionLocalDate,
  targetsForProfile,
  type CoachContextData,
} from "@/lib/domain/coach/context";
import { generateInsights, notableRecords, plannedSessionsPerWeek } from "@/lib/domain/coach/insights";
import { weekSnapshot } from "@/lib/domain/coach/week";
import { applyOverrides, calculateTargets, sumMacros } from "@/lib/domain/nutrition";
import { assessReadiness, readinessTrend } from "@/lib/domain/recovery";
import { findInProgressSession } from "@/lib/domain/training";
import { useAsync } from "@/lib/hooks/use-async";
import {
  effectiveHiddenModules,
  orderDashboardModules,
  type DashboardModule,
  type Profile,
} from "@/lib/types";
import { cn } from "@/lib/utils";

import { CustomizeDialog } from "./customize-dialog";
import { DashboardSkeleton } from "./dashboard-skeleton";
import { greeting, longDate } from "./format";
import { HydrationCard } from "./hydration-card";
import { InsightCard } from "./insight-card";
import { DASHBOARD_GRID, moduleSpans } from "./layout";
import { loadDashboard, type DashboardData } from "./load-dashboard";
import { NutritionCard } from "./nutrition-card";
import { PageScene, SceneContext, sceneFor, type SceneState } from "./scene";
import { ReadinessCard } from "./readiness-card";
import { StrengthCard } from "./strength-card";
import { MissedWorkoutPrompt } from "@/components/training/missed-workout-prompt";

import { TodayWorkoutCard } from "./today-workout-card";
import { TrendCard } from "./trend-card";
import { WeekCard } from "./week-card";

/** Modules the profile allows, in the saved order (nutrition needs tracking turned on). */
export function visibleModules(profile: Profile): DashboardModule[] {
  const hidden = new Set<DashboardModule>(effectiveHiddenModules(profile));
  return orderDashboardModules(profile.dashboardOrder).filter(
    (m) => !hidden.has(m) && (m !== "nutrition" || profile.nutritionEnabled),
  );
}

export function DashboardView() {
  const store = useStore();
  const { profile } = useDataStore();
  const [customizing, setCustomizing] = React.useState(false);
  // The header shows the date and greeting before data arrives (this component
  // only renders on the client once the store is ready, so this can't mismatch).
  const [mountedAt] = React.useState(() => new Date());
  const profileId = profile?.id;
  // Reload data only when the account changes; profile edits re-derive from the live profile.
  const { data, error, loading, reload } = useAsync(
    () => (profile ? loadDashboard(store, profile) : Promise.reject(new Error("No profile"))),
    [store, profileId],
  );

  if (!profile) return null;

  const now = data?.loadedAt ?? mountedAt;
  const scene: SceneState = data
    ? sceneFor(
        data.context.program?.plan ?? null,
        now,
        findInProgressSession(data.context.sessions, now)?.session.dayKey,
        data.context.program?.weekChanges,
      )
    : { mood: "idle", photo: "rest" };
  const name = profile.displayName?.trim().split(/\s+/)[0];
  const header = (
    <PageHeader
      eyebrow={longDate(now)}
      title={`${greeting(now)}${name ? `, ${name}` : ""}`}
      actionsClassName="hidden sm:flex"
      // Over the scene: a quieter greeting, so today's panel and Start fit on the first screen.
      className="scene-header on-scene mb-0"
      titleClassName="text-[1.75rem] sm:text-[2.25rem]"
      actions={
        <Button variant="secondary" size="sm" onClick={() => setCustomizing(true)} disabled={!data}>
          <SlidersHorizontal aria-hidden="true" />
          Customize
        </Button>
      }
    />
  );

  let content: React.ReactNode;
  if (error && !data) {
    content = (
      <EmptyState
        icon={AlertTriangle}
        title="Couldn't load your dashboard"
        description="Your data is safe. This is usually a connection hiccup."
        action={
          <Button onClick={reload} loading={loading}>
            <RotateCcw aria-hidden="true" />
            Try again
          </Button>
        }
      />
    );
  } else if (!data) {
    content = <DashboardSkeleton modules={visibleModules(profile)} />;
  } else {
    content = (
      <DashboardModules
        data={data}
        profile={profile}
        onCustomize={() => setCustomizing(true)}
        onWeekChanged={reload}
      />
    );
  }

  return (
    <SceneContext.Provider value>
      <PageScene state={scene} />
      {header}
      {/* Room for the scene: the first panel rises over its lower part. */}
      <div aria-hidden="true" className="h-[max(2.5rem,calc(52svh-17.75rem))] max-h-44 lg:h-56" />
      {content}
      {/* On phones the layout control sits after the content, out of the way of today's actions. */}
      {data ? (
        <div className="mt-4 flex justify-center sm:hidden">
          <Button variant="ghost" size="md" onClick={() => setCustomizing(true)}>
            <SlidersHorizontal aria-hidden="true" />
            Customize dashboard
          </Button>
        </div>
      ) : null}
      <CustomizeDialog open={customizing} onOpenChange={setCustomizing} profile={profile} />
    </SceneContext.Provider>
  );
}

export function DashboardModules({
  data,
  profile,
  onCustomize,
  onWeekChanged,
}: {
  data: DashboardData;
  profile: Profile;
  onCustomize?: () => void;
  /** Reloads after a missed workout was moved or skipped. */
  onWeekChanged?: () => void;
}) {
  const ctx: CoachContextData = React.useMemo(
    () => ({ ...data.context, profile, targets: targetsForProfile(profile) }),
    [data, profile],
  );
  const insights = React.useMemo(() => generateInsights(ctx, data.loadedAt), [ctx, data.loadedAt]);
  const liftUnits = useLiftUnits();
  const snapshot = React.useMemo(() => weekSnapshot(ctx), [ctx]);
  const { today } = ctx;
  const now = data.loadedAt;

  const todaysCheckin = ctx.checkins.find((c) => c.checkinDate === today) ?? null;
  const earlier = ctx.checkins.filter((c) => c.checkinDate < today);
  const readiness = todaysCheckin ? assessReadiness(todaysCheckin, earlier) : null;
  const trend = readinessTrend(ctx.checkins).filter((t) => t.date >= addDaysIso(today, -6));
  // Same week as everywhere else: Monday to today.
  const records = notableRecords(ctx.sessions, snapshot.week.start, today);
  const waterTarget =
    ctx.targets?.waterMl ?? applyOverrides(calculateTargets(profile), profile.nutritionOverrides).waterMl;
  const plan = ctx.program?.plan ?? null;
  const weekSessions = ctx.sessions.filter((s) => {
    const d = sessionLocalDate(s);
    return d >= snapshot.week.start && d <= today;
  });
  const hasHistory = ctx.sessions.some((s) => s.session.completedAt);

  // Nutrition needs targets; records only show when there is something worth showing.
  const visible = visibleModules(profile).filter(
    (m) => (m !== "nutrition" || ctx.targets) && (m !== "strength" || records.length > 0),
  );

  if (visible.length === 0) {
    return (
      <EmptyState
        icon={SlidersHorizontal}
        title="Every module is hidden"
        description="Bring back the parts of the dashboard you want to see."
        action={
          onCustomize ? (
            <Button onClick={onCustomize}>
              <SlidersHorizontal aria-hidden="true" />
              Customize
            </Button>
          ) : null
        }
      />
    );
  }

  const spans = moduleSpans(visible);
  // On phones the hero carries readiness and food in one slim row, so those two cards step aside there.
  const heroBand = visible.includes("today_workout");
  const todayEntries = ctx.foodEntries.filter((e) => e.eatenOn === today);
  const eaten = sumMacros(todayEntries);
  const food =
    profile.nutritionEnabled && ctx.targets
      ? {
          calories: Math.round(eaten.calories),
          caloriesTarget: Math.round(ctx.targets.calories),
          protein: Math.round(eaten.proteinG),
          proteinTarget: Math.round(ctx.targets.proteinG),
        }
      : null;

  function render(m: DashboardModule): React.ReactNode {
    switch (m) {
      case "today_workout":
        return (
          <TodayWorkoutCard
            plan={plan}
            weekChanges={ctx.program?.weekChanges}
            sessions={ctx.sessions}
            now={now}
            readiness={readiness}
            soreness={todaysCheckin?.soreness ?? null}
            units={liftUnits}
            status={{ readiness, food }}
          />
        );
      case "readiness":
        return (
          <ReadinessCard
            today={today}
            readiness={readiness}
            sleepHours={todaysCheckin?.sleepHours ?? null}
            trend={trend}
          />
        );
      case "weekly_summary":
        return <WeekCard snapshot={snapshot} hasHistory={hasHistory} />;
      case "muscle_map":
        return <MuscleMapCard sessions={weekSessions} profile={profile} plan={plan} className="h-full" />;
      case "nutrition":
        return ctx.targets ? (
          <NutritionCard entries={ctx.foodEntries.filter((e) => e.eatenOn === today)} targets={ctx.targets} />
        ) : null;
      case "hydration_supplements":
        return (
          <HydrationCard
            key={data.loadedAt.getTime()}
            initialLog={data.todayLog}
            supplements={data.supplements}
            waterTargetMl={waterTarget}
            units={profile.units}
          />
        );
      case "strength":
        return <StrengthCard records={records} hasHistory={hasHistory} units={liftUnits} />;
      case "trend":
        return (
          <TrendCard
            today={today}
            bodyMetrics={ctx.bodyMetrics}
            sessions={ctx.sessions}
            plannedPerWeek={plannedSessionsPerWeek(plan)}
            units={profile.units}
          />
        );
      case "insight":
        return <InsightCard insights={insights} />;
      default:
        return null;
    }
  }

  return (
    <div className={DASHBOARD_GRID}>
      {ctx.program && onWeekChanged ? (
        <div className="col-span-full empty:hidden">
          <MissedWorkoutPrompt
            program={ctx.program}
            sessions={ctx.sessions}
            today={today}
            onChanged={onWeekChanged}
            askOnly
          />
        </div>
      ) : null}
      <div className="col-span-full empty:hidden">
        <InstallNudge />
      </div>
      {visible.map((m, i) => (
        <div
          key={m}
          data-module={m}
          // Staggered rise on first paint; motion-safe only, so reduced-motion users see it at once.
          className={cn(
            "grid min-w-0 motion-safe:animate-rise motion-safe:[animation-delay:var(--stagger)]",
            spans.get(m),
            heroBand && (m === "readiness" || m === "nutrition") && "max-sm:hidden",
          )}
          style={{ "--stagger": `${Math.min(i, 6) * 45}ms` } as React.CSSProperties}
        >
          {render(m)}
        </div>
      ))}
    </div>
  );
}
