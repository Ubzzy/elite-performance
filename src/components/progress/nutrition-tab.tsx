"use client";

import { UtensilsCrossed } from "lucide-react";

import { shortDate } from "@/components/charts/theme";
import { EmptyState } from "@/components/ui/empty-state";
import { Stat } from "@/components/ui/stat";
import { useStore } from "@/lib/data/provider";
import { targetsForProfile } from "@/lib/domain/coach/context";
import { useAsync } from "@/lib/hooks/use-async";
import type { Profile } from "@/lib/types";

import { dailyTotals, weekAdherence } from "@/lib/nutrition-ui/trends";

import { ComparisonBarChart } from "./charts";
import { RANGE_LABEL, type ResolvedRange } from "./range";
import { LoadError, Panel, StatCard, TabSkeleton } from "./shared";

export interface NutritionTabProps {
  profile: Profile;
  range: ResolvedRange;
  today: string;
}

export function NutritionTab({ profile, range, today }: NutritionTabProps) {
  const store = useStore();
  const prevFrom = range.previous?.from ?? null;
  const prevTo = range.previous?.to ?? null;
  const { data, error, reload } = useAsync(async () => {
    const [current, previous] = await Promise.all([
      store.listFoodEntries({ from: range.from, to: range.to }),
      prevFrom && prevTo
        ? store.listFoodEntries({ from: prevFrom, to: prevTo }).catch(() => null)
        : Promise.resolve(null),
    ]);
    return { current, previous };
  }, [store, range.from, range.to, prevFrom, prevTo]);
  const targets = targetsForProfile(profile);

  if (error && !data) return <LoadError what="nutrition history" onRetry={reload} />;
  if (!data) return <TabSkeleton />;
  if (!targets) return null;

  const byDay = new Map<string, { calories: number; protein: number }>();
  for (const e of data.current) {
    const d = byDay.get(e.eatenOn) ?? { calories: 0, protein: 0 };
    d.calories += Number.isFinite(e.calories) ? e.calories : 0;
    d.protein += Number.isFinite(e.proteinG) ? e.proteinG : 0;
    byDay.set(e.eatenOn, d);
  }
  const rows = [...byDay.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, v]) => ({ date, calories: Math.round(v.calories), protein: Math.round(v.protein) }));

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={UtensilsCrossed}
        title="No meals logged in this range"
        description="Logged days show up here as calories and protein against your targets."
      />
    );
  }

  // Today is still in progress: exclude it from averages.
  const complete = rows.filter((r) => r.date < today);
  const basis = complete.length > 0 ? complete : rows;
  const avg = (k: "calories" | "protein") => Math.round(basis.reduce((s, r) => s + r[k], 0) / basis.length);
  const proteinTarget = Math.round(targets.proteinG);
  const kcalTarget = Math.round(targets.calories);
  const proteinHits = basis.filter((r) => r.protein >= proteinTarget * 0.9).length;
  const kcalWithin = basis.filter((r) => Math.abs(r.calories - kcalTarget) <= kcalTarget * 0.1).length;
  const isToday = (row: Record<string, unknown>) => (row.date === today ? ("secondary" as const) : undefined);

  // Previous period of equal length: compared only when it has at least 3 logged days.
  const prevDays =
    data.previous && prevFrom && prevTo
      ? dailyTotals(data.previous, prevFrom, prevTo).filter((d) => d.logged)
      : [];
  const prevAdherence =
    prevDays.length >= 3 ? weekAdherence(prevDays, { calories: kcalTarget, proteinG: proteinTarget }) : null;
  const vsPrev = (now: number, before: number | null, unit: string) => {
    if (before === null) return undefined;
    const d = Math.round(now - before);
    return `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d).toLocaleString("en-US")} ${unit} vs previous ${RANGE_LABEL[range.key].toLowerCase()}`;
  };
  const trend = (now: number, before: number | null) =>
    before === null
      ? undefined
      : now > before
        ? ("up" as const)
        : now < before
          ? ("down" as const)
          : ("flat" as const);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
        <StatCard>
          <Stat
            label="Days logged"
            value={rows.length}
            hint={`of ${range.days} in ${RANGE_LABEL[range.key].toLowerCase()}`}
          />
        </StatCard>
        <StatCard>
          <Stat
            label="Avg calories"
            value={avg("calories").toLocaleString("en-US")}
            unit="kcal"
            delta={vsPrev(avg("calories"), prevAdherence?.avgCalories ?? null, "kcal")}
            trend={trend(avg("calories"), prevAdherence?.avgCalories ?? null)}
            hint={`Target ${kcalTarget.toLocaleString("en-US")} (estimate)`}
          />
        </StatCard>
        <StatCard>
          <Stat
            label="Avg protein"
            value={avg("protein")}
            unit="g"
            delta={vsPrev(avg("protein"), prevAdherence?.avgProteinG ?? null, "g")}
            trend={trend(avg("protein"), prevAdherence?.avgProteinG ?? null)}
            hint={`Target ${proteinTarget} g`}
          />
        </StatCard>
        <StatCard>
          <Stat
            label="Protein days"
            value={`${proteinHits}/${basis.length}`}
            hint={`within 10% of target · calories within 10% on ${kcalWithin}`}
          />
        </StatCard>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Calories per day (kcal)" description="Logged days only. Today is still in progress.">
          <ComparisonBarChart
            data={rows}
            categoryKey="date"
            series={{ key: "calories", label: "Calories" }}
            target={{ value: kcalTarget, label: "Target" }}
            extraLegend={
              rows.some((r) => r.date === today)
                ? [{ label: "Today (in progress)", kind: "bar", tone: "secondary" }]
                : []
            }
            axisTitle="kcal per day"
            categoryFormatter={shortDate}
            valueFormatter={(v) => `${Math.round(v).toLocaleString("en-US")} kcal`}
            rowTone={isToday}
            label={`Daily calories against a ${kcalTarget} kcal target over ${rows.length} logged days`}
            height={240}
          />
        </Panel>
        <Panel title="Protein per day (g)" description="Logged days only. Today is still in progress.">
          <ComparisonBarChart
            data={rows}
            categoryKey="date"
            series={{ key: "protein", label: "Protein" }}
            target={{ value: proteinTarget, label: "Target" }}
            extraLegend={
              rows.some((r) => r.date === today)
                ? [{ label: "Today (in progress)", kind: "bar", tone: "secondary" }]
                : []
            }
            axisTitle="grams per day"
            categoryFormatter={shortDate}
            valueFormatter={(v) => `${Math.round(v)} g`}
            rowTone={isToday}
            label={`Daily protein against a ${proteinTarget} g target over ${rows.length} logged days`}
            height={240}
          />
        </Panel>
      </div>
      <p className="text-xs text-subtle">
        Targets are estimates from your profile. Quick-add entries are estimates too.
      </p>
    </div>
  );
}
