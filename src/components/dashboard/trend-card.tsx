import { TrendingUp } from "lucide-react";

import { MiniBars } from "@/components/charts/mini-bars";
import { Sparkline } from "@/components/charts/sparkline";
import { addDaysIso, sessionLocalDate } from "@/lib/domain/coach/context";
import { formatWeight } from "@/lib/domain/units";
import type { BodyMetric, SessionWithSets, UnitSystem } from "@/lib/types";

import { ModuleCard } from "./module-card";

export interface TrendCardProps {
  today: string;
  bodyMetrics: BodyMetric[];
  sessions: SessionWithSets[];
  plannedPerWeek: number;
  units: UnitSystem;
  className?: string;
}

const WEEKS = 6;

export function TrendCard({
  today,
  bodyMetrics,
  sessions,
  plannedPerWeek,
  units,
  className,
}: TrendCardProps) {
  const from = addDaysIso(today, -(WEEKS * 7 - 1));
  const weights = bodyMetrics
    .filter((m) => m.weightKg !== null && m.measuredOn >= from && m.measuredOn <= today)
    .map((m) => ({ date: m.measuredOn, kg: m.weightKg as number }));
  const change = weights.length >= 2 ? weights[weights.length - 1].kg - weights[0].kg : null;

  const done = sessions.filter((s) => s.session.completedAt).map(sessionLocalDate);
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const end = addDaysIso(today, -(WEEKS - 1 - i) * 7);
    const start = addDaysIso(end, -6);
    const n = done.filter((d) => d >= start && d <= end).length;
    const label = i === WEEKS - 1 ? "Now" : `-${WEEKS - 1 - i}w`;
    return { label, value: n, current: i === WEEKS - 1, title: `7 days ending ${end}: ${n} sessions` };
  });
  const maxSessions = Math.max(plannedPerWeek, ...weeks.map((w) => w.value), 1);
  const avg = weeks.reduce((a, w) => a + w.value, 0) / WEEKS;

  return (
    <ModuleCard
      title="6-week trend"
      icon={TrendingUp}
      link={{ href: "/app/progress", label: "Progress", srLabel: "Progress: open body and training trends" }}
      className={className}
    >
      <div className="grid gap-6 @lg:grid-cols-2">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted">Bodyweight</p>
          {weights.length >= 2 ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className="tabular font-display text-[1.875rem] leading-[1.02] font-bold">
                  {formatWeight(weights[weights.length - 1].kg, units)}
                </span>
                {change !== null ? (
                  <span className="tabular text-xs font-medium text-muted">
                    {change > 0 ? "+" : change < 0 ? "−" : "±"}
                    {formatWeight(Math.abs(change), units)} in {WEEKS} wk
                  </span>
                ) : null}
              </div>
              <Sparkline
                values={weights.map((w) => w.kg)}
                tone="secondary"
                height={56}
                label={`Bodyweight over the last ${WEEKS} weeks, from ${formatWeight(weights[0].kg, units)} to ${formatWeight(weights[weights.length - 1].kg, units)}`}
              />
            </>
          ) : (
            <p className="text-sm text-muted">
              Log your weight on the Progress page about once a week to see the trend.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted">Sessions per week</p>
          <div className="flex items-baseline gap-2">
            <span className="tabular font-display text-[1.875rem] leading-[1.02] font-bold">
              {Math.round(avg * 10) / 10}
            </span>
            <span className="text-xs font-medium text-muted">
              avg{plannedPerWeek > 0 ? ` · ${plannedPerWeek} planned` : ""}
            </span>
          </div>
          <MiniBars
            bars={weeks}
            max={maxSessions}
            tone="accent"
            height={56}
            label={`Completed sessions per week for the last ${WEEKS} weeks`}
          />
        </div>
      </div>
    </ModuleCard>
  );
}
