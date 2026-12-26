"use client";

import { AlertTriangle, RotateCcw, SlidersHorizontal } from "lucide-react";
import * as React from "react";

import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useDataStore, useStore } from "@/lib/data/provider";
import { addDaysIso, targetsForProfile, type CoachContextData } from "@/lib/domain/coach/context";
import { generateInsights, plannedSessionsPerWeek, recentPersonalRecords } from "@/lib/domain/coach/insights";
import { applyOverrides, calculateTargets } from "@/lib/domain/nutrition";
import { assessReadiness, readinessTrend } from "@/lib/domain/recovery";
import { useAsync } from "@/lib/hooks/use-async";
import type { DashboardModule, Profile } from "@/lib/types";

import { CustomizeDialog } from "./customize-dialog";
import { DashboardSkeleton } from "./dashboard-skeleton";
import { greeting, longDate } from "./format";
import { HydrationCard } from "./hydration-card";
import { InsightCard } from "./insight-card";
import { loadDashboard, type DashboardData } from "./load-dashboard";
import { NutritionCard } from "./nutrition-card";
import { ReadinessCard } from "./readiness-card";
import { StrengthCard } from "./strength-card";
import { TodayWorkoutCard } from "./today-workout-card";
import { TrendCard } from "./trend-card";

export function DashboardView() {
  const store = useStore();
  const { profile } = useDataStore();
  const [customizing, setCustomizing] = React.useState(false);
  const profileId = profile?.id;
  // Reload data only when the account changes; profile edits re-derive from the live profile.
  const { data, error, loading, reload } = useAsync(
    () => (profile ? loadDashboard(store, profile) : Promise.reject(new Error("No profile"))),
    [store, profileId],
  );

  if (!profile) return null;

  const name = profile.displayName?.trim().split(/\s+/)[0];
  const header = (
    <PageHeader
      eyebrow={data ? longDate(data.loadedAt) : "Today"}
      title={data ? `${greeting(data.loadedAt)}${name ? `, ${name}` : ""}` : "Dashboard"}
      description="Here's what matters today."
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
    content = <DashboardSkeleton />;
  } else {
    content = <DashboardModules data={data} profile={profile} />;
  }

  return (
    <>
      {header}
      {content}
      <CustomizeDialog open={customizing} onOpenChange={setCustomizing} profile={profile} />
    </>
  );
}

function DashboardModules({ data, profile }: { data: DashboardData; profile: Profile }) {
  const ctx: CoachContextData = React.useMemo(
    () => ({ ...data.context, profile, targets: targetsForProfile(profile) }),
    [data, profile],
  );
  const insights = React.useMemo(() => generateInsights(ctx, data.loadedAt), [ctx, data.loadedAt]);
  const { today } = ctx;
  const now = data.loadedAt;
  const hidden = new Set<DashboardModule>(profile.hiddenModules);
  const show = (m: DashboardModule) =>
    !hidden.has(m) && (m !== "nutrition" || (profile.nutritionEnabled && ctx.targets));

  const todaysCheckin = ctx.checkins.find((c) => c.checkinDate === today) ?? null;
  const earlier = ctx.checkins.filter((c) => c.checkinDate < today);
  const readiness = todaysCheckin ? assessReadiness(todaysCheckin, earlier) : null;
  const trend = readinessTrend(ctx.checkins).filter((t) => t.date >= addDaysIso(today, -6));
  const records = recentPersonalRecords(ctx.sessions, addDaysIso(today, -13), today);
  const waterTarget =
    ctx.targets?.waterMl ?? applyOverrides(calculateTargets(profile), profile.nutritionOverrides).waterMl;
  const plan = ctx.program?.plan ?? null;

  const visible = (
    [
      "today_workout",
      "readiness",
      "nutrition",
      "hydration_supplements",
      "insight",
      "trend",
      "strength",
    ] as DashboardModule[]
  ).filter(show);

  if (visible.length === 0) {
    return (
      <EmptyState
        icon={SlidersHorizontal}
        title="Every module is hidden"
        description="Use Customize to bring back the parts of the dashboard you want to see."
      />
    );
  }

  const wide = (m: DashboardModule) => m === "today_workout" || m === "trend";

  return (
    <div className="grid grid-flow-row-dense gap-4 lg:grid-cols-3">
      {visible.map((m) => {
        const className = wide(m) ? "lg:col-span-2" : undefined;
        switch (m) {
          case "today_workout":
            return (
              <TodayWorkoutCard
                key={m}
                className={className}
                plan={plan}
                sessions={ctx.sessions}
                now={now}
                readiness={readiness}
                soreness={todaysCheckin?.soreness ?? null}
                units={profile.units}
              />
            );
          case "readiness":
            return (
              <ReadinessCard
                key={m}
                today={today}
                readiness={readiness}
                sleepHours={todaysCheckin?.sleepHours ?? null}
                trend={trend}
              />
            );
          case "nutrition":
            return ctx.targets ? (
              <NutritionCard
                key={m}
                entries={ctx.foodEntries.filter((e) => e.eatenOn === today)}
                targets={ctx.targets}
              />
            ) : null;
          case "hydration_supplements":
            return (
              <HydrationCard
                key={`${m}-${data.loadedAt.getTime()}`}
                initialLog={data.todayLog}
                supplements={data.supplements}
                waterTargetMl={waterTarget}
                units={profile.units}
              />
            );
          case "strength":
            return (
              <StrengthCard
                key={m}
                records={records}
                hasHistory={ctx.sessions.some((s) => s.session.completedAt)}
                units={profile.units}
              />
            );
          case "trend":
            return (
              <TrendCard
                key={m}
                className={className}
                today={today}
                bodyMetrics={ctx.bodyMetrics}
                sessions={ctx.sessions}
                plannedPerWeek={plannedSessionsPerWeek(plan)}
                units={profile.units}
              />
            );
          case "insight":
            return <InsightCard key={m} insights={insights} />;
          default:
            return null;
        }
      })}
    </div>
  );
}
