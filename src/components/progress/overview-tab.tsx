"use client";

import * as React from "react";

import { CalendarHeatmap, type HeatmapDay } from "@/components/charts/calendar-heatmap";
import { ColumnChart } from "@/components/charts/column-chart";
import { compactNumber, shortDate } from "@/components/charts/theme";
import { EmptyState } from "@/components/ui/empty-state";
import { Stat } from "@/components/ui/stat";
import { addDaysIso, parseIsoDate, sessionLocalDate } from "@/lib/domain/coach/context";
import { sessionVolumeKg, workingSets } from "@/lib/domain/training";
import { formatLength, formatWeight, fromKg, unitLabels } from "@/lib/domain/units";
import type { BodyMetric, Profile, Program, SessionWithSets, Weekday } from "@/lib/types";
import { BarChart3 } from "lucide-react";

import { RANGE_LABEL, inRange, weekStart, weeksBetween, type ResolvedRange } from "./range";
import { Panel, signed, StatCard } from "./shared";

export interface OverviewTabProps {
  profile: Profile;
  range: ResolvedRange;
  today: string;
  sessions: SessionWithSets[];
  bodyMetrics: BodyMetric[];
  program: Program | null;
}

type Tone = "positive" | "negative" | "neutral";

function firstLast(metrics: BodyMetric[], key: "weightKg" | "waistCm", r: { from: string; to: string }) {
  const pts = metrics.filter((m) => m[key] !== null && inRange(m.measuredOn, r));
  if (pts.length === 0) return null;
  return { first: pts[0][key] as number, last: pts[pts.length - 1][key] as number, count: pts.length };
}

export function OverviewTab({ profile, range, sessions, bodyMetrics, program }: OverviewTabProps) {
  const units = profile.units;
  const inR = sessions.filter((s) => inRange(sessionLocalDate(s), range));
  const prev = range.previous ? sessions.filter((s) => inRange(sessionLocalDate(s), range.previous!)) : null;
  const weeks = range.days / 7;
  const perWeek = inR.length / weeks;
  const prevPerWeek = prev ? prev.length / weeks : null;
  const volume = inR.reduce((v, s) => v + sessionVolumeKg(s.sets), 0);
  const prevVolume = prev ? prev.reduce((v, s) => v + sessionVolumeKg(s.sets), 0) : null;

  const weight = firstLast(bodyMetrics, "weightKg", range);
  const waist = firstLast(bodyMetrics, "waistCm", range);
  const goal = profile.goal;
  const weightTone = (d: number): Tone =>
    d === 0
      ? "neutral"
      : goal === "fat_loss"
        ? d < 0
          ? "positive"
          : "negative"
        : goal === "muscle_gain"
          ? d > 0
            ? "positive"
            : "negative"
          : "neutral";
  const waistTone = (d: number): Tone =>
    d === 0 || goal === "muscle_gain" ? "neutral" : d < 0 ? "positive" : "negative";
  const trend = (d: number) => (d > 0 ? "up" : d < 0 ? "down" : "flat") as "up" | "down" | "flat";
  const pctChange = (now: number, before: number | null) =>
    before === null || before === 0 ? null : Math.round(((now - before) / before) * 100);
  const volPct = pctChange(volume, prevVolume);
  const perWeekDelta = prevPerWeek === null ? null : Math.round((perWeek - prevPerWeek) * 10) / 10;

  // Weekly volume (Monday weeks).
  const weekly = weeksBetween(range.from, range.to).map((w) => {
    const ss = inR.filter((s) => weekStart(sessionLocalDate(s)) === w);
    const kg = ss.reduce((v, s) => v + sessionVolumeKg(s.sets), 0);
    return {
      week: w,
      volume: Math.round(fromKg(kg, units)),
      sets: ss.reduce((n, s) => n + workingSets(s.sets).length, 0),
      sessions: ss.length,
    };
  });

  // Consistency calendar.
  const setsByDay = new Map<string, number>();
  for (const s of inR) {
    const d = sessionLocalDate(s);
    setsByDay.set(d, (setsByDay.get(d) ?? 0) + Math.max(1, workingSets(s.sets).length));
  }
  const trainingWeekdays = new Set(
    (program?.plan.days ?? []).filter((d) => d.kind === "training").map((d) => d.weekday),
  );
  const days: HeatmapDay[] = [];
  for (let d = range.from; d <= range.to; d = addDaysIso(d, 1)) {
    const sets = setsByDay.get(d) ?? 0;
    const planned = trainingWeekdays.has(parseIsoDate(d).getDay() as Weekday);
    days.push({
      date: d,
      value: sets,
      planned,
      title: `${shortDate(d)}: ${sets > 0 ? `trained, ${sets} working sets` : planned ? "planned, not logged" : "rest"}`,
    });
  }
  const trainedDays = days.filter((d) => d.value > 0).length;
  const wl = unitLabels(units).weight;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
        <StatCard>
          <Stat
            label="Bodyweight"
            value={weight ? formatWeight(weight.last, units) : "—"}
            delta={
              weight && weight.count > 1
                ? `${signed(weight.last - weight.first, (a) => formatWeight(a, units))} in range`
                : undefined
            }
            trend={weight && weight.count > 1 ? trend(weight.last - weight.first) : undefined}
            tone={weight ? weightTone(Math.round((weight.last - weight.first) * 10) / 10) : "neutral"}
            hint={!weight ? "No weigh-ins in range" : undefined}
          />
        </StatCard>
        <StatCard>
          <Stat
            label="Waist"
            value={waist ? formatLength(waist.last, units) : "—"}
            delta={
              waist && waist.count > 1
                ? `${signed(waist.last - waist.first, (a) => formatLength(a, units))} in range`
                : undefined
            }
            trend={waist && waist.count > 1 ? trend(waist.last - waist.first) : undefined}
            tone={waist ? waistTone(Math.round((waist.last - waist.first) * 10) / 10) : "neutral"}
            hint={!waist ? "No measurements in range" : undefined}
          />
        </StatCard>
        <StatCard>
          <Stat
            label="Sessions / week"
            value={(Math.round(perWeek * 10) / 10).toString()}
            delta={
              perWeekDelta !== null
                ? `${signed(perWeekDelta, (a) => String(a))} vs previous ${RANGE_LABEL[range.key]}`
                : undefined
            }
            trend={perWeekDelta !== null ? trend(perWeekDelta) : undefined}
            tone={
              perWeekDelta === null || perWeekDelta === 0
                ? "neutral"
                : perWeekDelta > 0
                  ? "positive"
                  : "negative"
            }
            hint={`${inR.length} sessions in ${RANGE_LABEL[range.key].toLowerCase()}`}
          />
        </StatCard>
        <StatCard>
          <Stat
            label="Total volume"
            value={compactNumber(Math.round(fromKg(volume, units)))}
            unit={wl}
            delta={
              volPct !== null
                ? `${volPct > 0 ? "+" : volPct < 0 ? "−" : "±"}${Math.abs(volPct)}% vs previous period`
                : undefined
            }
            trend={volPct !== null ? trend(volPct) : undefined}
            tone={volPct === null || volPct === 0 ? "neutral" : volPct > 0 ? "positive" : "negative"}
            hint="Weight × reps, working sets"
          />
        </StatCard>
      </div>

      {inR.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No sessions in this range"
          description="Completed workouts show up here as weekly volume and a consistency calendar."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-5">
          <Panel
            className="lg:col-span-3"
            title="Weekly volume"
            description={`Weight × reps across working sets, in ${wl}. Hover a week for sets and sessions.`}
          >
            <ColumnChart
              data={weekly}
              categoryKey="week"
              series={[{ key: "volume", label: "Volume" }]}
              categoryFormatter={(w) => shortDate(w)}
              valueFormatter={(v) => `${compactNumber(v)}${wl === "kg" ? " kg" : " lb"}`}
              label={`Weekly training volume in ${wl} from ${shortDate(range.from)} to ${shortDate(range.to)}`}
              footer={(row) => `${row.sets as number} sets · ${row.sessions as number} sessions`}
              height={260}
            />
          </Panel>
          <Panel
            className="lg:col-span-2"
            title="Consistency"
            description={`${trainedDays} training days in ${RANGE_LABEL[range.key].toLowerCase()}. Darker means more working sets.`}
          >
            <CalendarHeatmap
              days={days}
              levels={[1, 12, 20]}
              label={`Training calendar: ${trainedDays} days trained between ${shortDate(range.from)} and ${shortDate(range.to)}`}
              legend={{ low: "Less", high: "More" }}
            />
          </Panel>
        </div>
      )}
    </div>
  );
}
