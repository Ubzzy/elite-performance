"use client";

import { Layers } from "lucide-react";

import { ColumnChart } from "@/components/charts/column-chart";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { daysBetweenIso, sessionLocalDate } from "@/lib/domain/coach/context";
import { muscleLabel } from "@/lib/domain/coach/insights";
import {
  coverageReport,
  volumeFromPlan,
  volumeFromSets,
  volumeTargetFor,
  type MuscleVolume,
} from "@/lib/domain/training";
import { roundTo } from "@/lib/domain/units";
import { MUSCLE_GROUPS, type Profile, type Program, type SessionWithSets } from "@/lib/types";

import { RANGE_LABEL, inRange, type ResolvedRange } from "./range";
import { Panel } from "./shared";

export interface VolumeTabProps {
  profile: Profile;
  range: ResolvedRange;
  today: string;
  sessions: SessionWithSets[];
  program: Program | null;
}

const STATUS = {
  low: { label: "Below range", variant: "warning" },
  ok: { label: "In range", variant: "success" },
  high: { label: "Above range", variant: "secondary" },
} as const;

export function VolumeTab({ profile, range, today, sessions, program }: VolumeTabProps) {
  const inR = sessions.filter((s) => inRange(sessionLocalDate(s), range));
  if (inR.length === 0) {
    return (
      <EmptyState
        icon={Layers}
        title="No sessions in this range"
        description="Weekly sets per muscle appear here once workouts are logged."
      />
    );
  }

  // Average over the weeks actually covered, so a new user isn't diluted by empty weeks before they started.
  const firstDate = inR.map(sessionLocalDate).sort()[0];
  const coveredDays = Math.min(range.days, daysBetweenIso(firstDate, today) + 1);
  const weeks = Math.max(1, coveredDays / 7);
  const total = volumeFromSets(inR.flatMap((s) => s.sets));
  const avg: MuscleVolume = {};
  for (const m of MUSCLE_GROUPS) if (total[m]) avg[m] = roundTo((total[m] as number) / weeks, 1);

  const planVolume: MuscleVolume = program
    ? Object.keys(program.plan.weeklyVolume ?? {}).length > 0
      ? program.plan.weeklyVolume
      : volumeFromPlan(program.plan)
    : {};
  const report = coverageReport(avg, profile.experience);
  const rows = report
    .filter((r) => r.sets > 0 || (planVolume[r.muscle] ?? 0) > 0)
    .map((r) => ({
      ...r,
      label: muscleLabel(r.muscle),
      actual: r.sets,
      plan: roundTo(planVolume[r.muscle] ?? 0, 1),
      target: volumeTargetFor(r.muscle, profile.experience),
    }))
    .sort((a, b) => b.plan - a.plan || b.actual - a.actual);
  const chartRows = rows.map((r) => ({ muscle: r.label, actual: r.actual, plan: r.plan }));
  const hasPlan = rows.some((r) => r.plan > 0);

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Weekly sets per muscle (sets / week)"
        description={`Average hard sets per week over the last ${RANGE_LABEL[range.key].toLowerCase()} (${roundTo(weeks, 1)} weeks of data). A set counts fully for the main muscles and half for helpers.`}
      >
        <ColumnChart
          data={chartRows}
          categoryKey="muscle"
          orientation="horizontal"
          series={[
            { key: "actual", label: "Actual / week", tone: "accent" },
            ...(hasPlan ? [{ key: "plan", label: "Plan / week", tone: "neutral" as const }] : []),
          ]}
          valueFormatter={(v) => `${roundTo(v, 1)} sets`}
          categoryFormatter={(c) => c.charAt(0).toUpperCase() + c.slice(1)}
          label={`Average weekly sets per muscle${hasPlan ? " compared with the plan" : ""}`}
          height={Math.max(240, chartRows.length * (hasPlan ? 34 : 26) + 40)}
          categoryWidth={104}
        />
        {hasPlan ? (
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted" aria-hidden="true">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-accent" /> Actual per week
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-border-strong" /> Plan per week
            </span>
          </div>
        ) : null}
      </Panel>
      <Panel
        title="Coverage"
        description="Typical ranges are coaching rules of thumb for your experience level, not hard limits."
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-sm">
            <caption className="sr-only">Weekly sets per muscle compared with plan and typical range</caption>
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className="py-2 font-medium">
                  Muscle
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Actual / wk
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Plan / wk
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Typical
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.muscle}>
                  <th scope="row" className="py-2 text-left font-medium capitalize text-foreground">
                    {r.label}
                  </th>
                  <td className="tabular py-2 text-right text-foreground">{r.actual}</td>
                  <td className="tabular py-2 text-right text-muted">{r.plan || "—"}</td>
                  <td className="tabular py-2 text-right text-muted">
                    {r.target.min}–{r.target.max}
                  </td>
                  <td className="py-2 text-right">
                    <Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
