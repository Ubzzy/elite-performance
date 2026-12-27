"use client";

import { BarChart3 } from "lucide-react";
import * as React from "react";

import { useLiftUnits } from "@/lib/domain/use-lift-units";
import { CalendarHeatmap, type HeatmapDay } from "@/components/charts/calendar-heatmap";
import { compactNumber, shortDate } from "@/components/charts/theme";
import { EmptyState } from "@/components/ui/empty-state";
import { Stat } from "@/components/ui/stat";
import { toIsoDate } from "@/lib/data/store";
import { addDaysIso, parseIsoDate, sessionLocalDate } from "@/lib/domain/coach/context";
import { plannedSessionsPerWeek } from "@/lib/domain/coach/insights";
import { sessionVolumeKg, workingSets } from "@/lib/domain/training";
import { formatLength, formatWeight, fromKg, unitLabels } from "@/lib/domain/units";
import { groupThousands } from "@/lib/training/workout";
import type { BodyMetric, Profile, Program, SessionWithSets, Weekday } from "@/lib/types";

import { ComparisonBarChart } from "./charts";
import {
  RANGE_LABEL,
  inRange,
  previousCovered,
  rollingWeeks,
  shiftBucket,
  trackedSpan,
  type ResolvedRange,
} from "./range";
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
  // Training volume follows the lifting-units choice; body measurements follow the general setting.
  const liftUnits = useLiftUnits(units);
  const inR = sessions.filter((s) => inRange(sessionLocalDate(s), range));
  const earliestSession = sessions.map(sessionLocalDate).sort()[0] ?? null;
  // Compare with the previous period only when training history reaches back that far.
  const covered = previousCovered(range, earliestSession);
  const prev =
    covered && range.previous ? sessions.filter((s) => inRange(sessionLocalDate(s), range.previous!)) : null;
  // Averages start when the user started (first session or program start), so
  // weeks before they ever trained don't count as missed.
  const programStart = program ? toIsoDate(new Date(program.createdAt)) : null;
  const startedOn = [earliestSession, programStart].filter((d): d is string => d !== null).sort()[0] ?? null;
  const span = trackedSpan(range, startedOn);
  const perWeek = inR.length / span.weeks;
  const prevPerWeek = prev ? prev.length / (range.days / 7) : null;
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

  // Weekly volume and sessions in 7-day buckets ending today, so the previous
  // period lines up bucket for bucket.
  const inBucket = (s: SessionWithSets, b: { from: string; to: string }) => inRange(sessionLocalDate(s), b);
  const planned = plannedSessionsPerWeek(program?.plan);
  const weekly = rollingWeeks(range.from, range.to).map((b) => {
    const ss = inR.filter((s) => inBucket(s, b));
    const kg = ss.reduce((v, s) => v + sessionVolumeKg(s.sets), 0);
    let previous: number | null = null;
    if (prev) {
      const pb = shiftBucket(b, range.days);
      const ps = prev.filter((s) => inBucket(s, pb));
      previous = Math.round(
        fromKg(
          ps.reduce((v, s) => v + sessionVolumeKg(s.sets), 0),
          liftUnits,
        ),
      );
    }
    return {
      week: b.to,
      from: b.from,
      days: b.days,
      volume: Math.round(fromKg(kg, liftUnits)),
      previous,
      sets: ss.reduce((n, s) => n + workingSets(s.sets).length, 0),
      sessions: ss.length,
    };
  });
  const weekText = (row: Record<string, unknown>) =>
    `${shortDate(String(row.from))} – ${shortDate(String(row.week))}${(row.days as number) < 7 ? ` (${row.days as number} days)` : ""}`;
  const plannedText = planned > 0 ? `${planned} planned` : null;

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
    const planned = d >= span.from && trainingWeekdays.has(parseIsoDate(d).getDay() as Weekday);
    days.push({
      date: d,
      value: sets,
      planned,
      title: `${shortDate(d)}: ${sets > 0 ? `trained, ${sets} working sets` : planned ? "planned, not logged" : "rest"}`,
    });
  }
  const trainedDays = days.filter((d) => d.value > 0).length;
  const wl = unitLabels(liftUnits).weight;
  const noComparison = range.previous
    ? `Comparison needs ${RANGE_LABEL[range.key].toLowerCase()} of earlier history`
    : undefined;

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
            hint={
              !weight
                ? "No weigh-ins in range"
                : weight.count < 2
                  ? "Log 2+ weigh-ins to see the change"
                  : undefined
            }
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
            hint={
              !waist
                ? "No measurements in range"
                : waist.count < 2
                  ? "Log 2+ measurements to see the change"
                  : undefined
            }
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
            hint={`${inR.length} sessions ${span.partial ? `since you started on ${shortDate(span.from)}` : `in ${RANGE_LABEL[range.key].toLowerCase()}`}${plannedText ? ` · ${plannedText}/wk` : ""}${perWeekDelta === null && noComparison ? `. ${noComparison}.` : ""}`}
          />
        </StatCard>
        <StatCard>
          <Stat
            label="Total volume"
            value={
              Math.round(fromKg(volume, liftUnits)) >= 100_000
                ? compactNumber(Math.round(fromKg(volume, liftUnits)))
                : groupThousands(Math.round(fromKg(volume, liftUnits)))
            }
            unit={wl}
            delta={
              volPct !== null
                ? `${volPct > 0 ? "+" : volPct < 0 ? "−" : "±"}${Math.abs(volPct)}% vs previous period`
                : undefined
            }
            trend={volPct !== null ? trend(volPct) : undefined}
            tone={volPct === null || volPct === 0 ? "neutral" : volPct > 0 ? "positive" : "negative"}
            hint={`Weight × reps, working sets${volPct === null && noComparison ? `. ${noComparison}.` : ""}`}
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
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            <Panel
              className="lg:col-span-3"
              title={`Weekly volume (${wl})`}
              description={
                prev
                  ? `Weight × reps across working sets per 7 days. Dashed line: the same week in the previous ${RANGE_LABEL[range.key].toLowerCase()}.`
                  : `Weight × reps across working sets per 7 days.${noComparison ? ` ${noComparison} for a previous-period line.` : ""}`
              }
            >
              <ComparisonBarChart
                data={weekly}
                categoryKey="week"
                series={{ key: "volume", label: "This period" }}
                comparison={prev ? { key: "previous", label: "Previous period" } : undefined}
                axisTitle={`${wl} per week`}
                valueFormatter={(v) => `${groupThousands(Math.round(v))} ${wl}`}
                categoryFormatter={(w) => shortDate(w)}
                label={`Weekly training volume in ${wl}, ${shortDate(range.from)} to ${shortDate(range.to)}${prev ? ", with the previous period for comparison" : ""}`}
                footer={(row) => (
                  <>
                    <span className="block">{weekText(row)}</span>
                    <span className="block">
                      {row.sets as number} working sets · {row.sessions as number} sessions
                    </span>
                  </>
                )}
                height={250}
              />
            </Panel>
            <Panel
              className="lg:col-span-2"
              title="Sessions per week"
              description={
                planned > 0
                  ? `Completed workouts per 7 days against your plan of ${planned} per week.`
                  : "Completed workouts per 7 days. Activate a plan to compare with a weekly target."
              }
            >
              <ComparisonBarChart
                data={weekly}
                categoryKey="week"
                series={{ key: "sessions", label: "Sessions", tone: "secondary" }}
                target={planned > 0 ? { value: planned, label: "Plan" } : undefined}
                axisTitle="sessions per week"
                valueFormatter={(v, k) =>
                  k === "target" ? `${v}/wk` : `${v} ${v === 1 ? "session" : "sessions"}`
                }
                categoryFormatter={(w) => shortDate(w)}
                label={`Completed sessions per week${planned > 0 ? ` against a plan of ${planned} per week` : ""}`}
                footer={(row) => (
                  <>
                    <span className="block">{weekText(row)}</span>
                    {planned > 0 ? (
                      <span className="block">
                        {Math.min(row.sessions as number, planned)} of {planned} planned
                      </span>
                    ) : null}
                  </>
                )}
                height={250}
              />
            </Panel>
          </div>
          <Panel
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
        </>
      )}
    </div>
  );
}
