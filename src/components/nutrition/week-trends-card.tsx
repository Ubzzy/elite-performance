"use client";

import { CalendarRange } from "lucide-react";
import * as React from "react";

import { shortDate } from "@/components/charts/theme";
import { ComparisonBarChart, NotEnoughData } from "@/components/progress/charts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { parseIsoDate } from "@/lib/nutrition-ui/dates";
import { grams, kcal } from "@/lib/nutrition-ui/entries";
import { CALORIE_BAND, PROTEIN_HIT_RATIO, weekAdherence, type DayTotal } from "@/lib/nutrition-ui/trends";
import type { Macros } from "@/lib/types";
import { cn } from "@/lib/utils";

type Metric = "calories" | "protein";

export interface WeekTrendsCardProps {
  /** Seven consecutive days ending on the selected day (oldest first); undefined while loading. */
  days: DayTotal[] | undefined;
  targets: Pick<Macros, "calories" | "proteinG">;
  /** Today's date: a day in progress is highlighted and left out of averages. */
  today: string;
  error?: boolean;
  onRetry?: () => void;
}

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function weekdayLabel(iso: string): string {
  return WEEKDAY[parseIsoDate(iso).getDay()];
}

/** 7-day calories and protein against targets, with average adherence. */
export function WeekTrendsCard({ days, targets, today, error, onRetry }: WeekTrendsCardProps) {
  const [metric, setMetric] = React.useState<Metric>("protein");
  const endsToday = days ? days[days.length - 1]?.date === today : false;
  const title = endsToday ? "Last 7 days" : "7-day trend";
  const range =
    days && days.length > 0 ? `${shortDate(days[0].date)} – ${shortDate(days[days.length - 1].date)}` : "";

  let body: React.ReactNode;
  if (error) {
    body = (
      <div className="flex flex-col items-start gap-2 text-sm">
        <p className="text-danger">Couldn&apos;t load the last 7 days.</p>
        {onRetry ? (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
      </div>
    );
  } else if (!days) {
    body = (
      <div aria-busy="true" className="flex flex-col gap-3">
        <span className="sr-only">Loading the last 7 days</span>
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
        <Skeleton className="h-52" />
      </div>
    );
  } else {
    const adherence = weekAdherence(days, targets, { exclude: today });
    const logged = days.filter((d) => d.logged).length;
    const rows = days.map((d) => ({
      date: d.date,
      calories: d.logged ? d.calories : null,
      protein: d.logged ? Math.round(d.proteinG) : null,
      entries: d.entries,
    }));
    const isCalories = metric === "calories";
    const target = isCalories ? Math.round(targets.calories) : Math.round(targets.proteinG);
    const hasToday = days.some((d) => d.date === today && d.logged);

    body = (
      <div className="flex flex-col gap-5">
        <dl className="grid grid-cols-2 gap-3">
          <Avg
            label="Avg protein"
            value={adherence.avgProteinG === null ? "—" : grams(adherence.avgProteinG)}
            unit="g"
            pct={adherence.proteinPct}
            detail={
              adherence.days > 0 ? `Target hit ${adherence.proteinHitDays}/${adherence.days} days` : undefined
            }
            tone="secondary"
          />
          <Avg
            label="Avg calories"
            value={adherence.avgCalories === null ? "—" : kcal(adherence.avgCalories)}
            unit="kcal"
            pct={adherence.caloriesPct}
            detail={
              adherence.days > 0
                ? `On target ${adherence.caloriesOnTargetDays}/${adherence.days} days`
                : undefined
            }
            tone="accent"
          />
        </dl>
        {adherence.days < 2 ? (
          <p className="-mt-2 text-xs text-muted">
            {adherence.days === 0
              ? "Not enough data yet: log food on 2+ full days to see weekly averages."
              : "Based on 1 day so far. Log food on 2+ full days for a fairer average."}
          </p>
        ) : null}

        <div className="flex flex-col gap-3">
          <Segmented
            label="Metric to chart"
            size="md"
            block
            value={metric}
            onValueChange={setMetric}
            options={[
              { value: "protein", label: "Protein" },
              { value: "calories", label: "Calories" },
            ]}
          />
          {logged === 0 ? (
            <NotEnoughData need="No food logged in these 7 days. Log meals and each day shows up here against your target." />
          ) : (
            <ComparisonBarChart
              key={metric}
              data={rows}
              categoryKey="date"
              categoryLabel="Day"
              series={{
                key: isCalories ? "calories" : "protein",
                label: isCalories ? "Calories" : "Protein",
                tone: isCalories ? "accent" : "secondary",
              }}
              target={{ value: target, label: "Target" }}
              extraLegend={hasToday ? [{ label: "Today (in progress)", kind: "bar", tone: "neutral" }] : []}
              rowTone={(row) => (row.date === today ? "neutral" : undefined)}
              axisTitle={isCalories ? "kcal per day" : "grams of protein per day"}
              categoryFormatter={weekdayLabel}
              valueFormatter={(v) => (isCalories ? `${kcal(v)} kcal` : `${grams(v)} g`)}
              footer={(row) =>
                `${shortDate(String(row.date))} · ${row.entries as number} ${(row.entries as number) === 1 ? "entry" : "entries"}`
              }
              label={`${isCalories ? "Calories" : "Protein"} per day for the last 7 days against a target of ${isCalories ? `${kcal(target)} kcal` : `${grams(target)} g`}. ${logged} of 7 days logged.`}
              height={200}
            />
          )}
          <p className="text-xs text-subtle">
            Days without entries show no bar (not zero). Protein counts as hit at{" "}
            {Math.round(PROTEIN_HIT_RATIO * 100)}% of target, calories as on target within ±
            {Math.round(CALORIE_BAND * 100)}%. Targets are estimates.
          </p>
        </div>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarRange className="size-5 text-accent-ink" aria-hidden="true" />
          {title}
        </CardTitle>
        <CardDescription>
          {range ? `${range} · ` : ""}Protein and calories against your targets. Averages leave out today
          while it&apos;s in progress.
        </CardDescription>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}

function Avg({
  label,
  value,
  unit,
  pct,
  detail,
  tone,
}: {
  label: string;
  value: string;
  unit: string;
  pct: number | null;
  detail?: string;
  tone: "accent" | "secondary";
}) {
  return (
    <div className="rounded-xl border border-transparent bg-surface-2/50 p-3">
      <dt className="text-xs font-medium uppercase tracking-[0.1em] text-muted">{label}</dt>
      <dd className="mt-1 flex flex-col gap-0.5">
        <span className="tabular font-display text-[1.6rem] font-bold leading-tight text-foreground">
          {value}
          <span className="ml-1 text-sm font-medium text-muted">{unit}</span>
        </span>
        {pct !== null ? (
          <span
            className={cn(
              "tabular text-xs font-semibold",
              tone === "accent" ? "text-accent-ink" : "text-secondary",
            )}
          >
            {pct}% of target
          </span>
        ) : null}
        {detail ? <span className="text-xs text-subtle">{detail}</span> : null}
      </dd>
    </div>
  );
}
