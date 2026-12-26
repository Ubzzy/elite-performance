import { CalendarRange, Dumbbell } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { DayColumns, type DayColumn } from "@/components/charts/day-columns";
import { compactNumber, shortDate } from "@/components/charts/theme";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Stat } from "@/components/ui/stat";
import { parseIsoDate } from "@/lib/domain/coach/context";
import { fromKg, unitLabels } from "@/lib/domain/units";
import type { UnitSystem } from "@/lib/types";
import { cn } from "@/lib/utils";

import { plural } from "./format";
import { ModuleCard } from "./module-card";
import { signed, type ActivityDay, type WeekComparison } from "./weekly-stats";

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export interface WeeklySummaryCardProps {
  week: WeekComparison;
  units: UnitSystem;
  /** Any completed session in the loaded history (about 8 weeks). */
  hasHistory: boolean;
  className?: string;
}

/** Volume in the user's units, whole numbers with separators; very large totals are compacted. */
function volumeParts(kg: number, units: UnitSystem): { value: string; unit: string } {
  const v = Math.round(fromKg(kg, units));
  return {
    value: v >= 100_000 ? compactNumber(v) : v.toLocaleString("en-US"),
    unit: unitLabels(units).weight,
  };
}

function volumeText(kg: number, units: UnitSystem): string {
  const p = volumeParts(kg, units);
  return `${p.value} ${p.unit}`;
}

function trendOf(diff: number): "up" | "down" | "flat" {
  return diff > 0 ? "up" : diff < 0 ? "down" : "flat";
}

function Tile({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("min-w-0 rounded-xl bg-surface-2/60 p-3.5", className)}>{children}</div>;
}

function describeDay(d: ActivityDay, units: UnitSystem): string {
  const when = `${d.isToday ? "Today, " : ""}${WEEKDAY_LONG[d.weekday]} ${shortDate(d.date)}`;
  if (d.sessions.length > 0) {
    const titles = d.sessions.map((s) => s.title).join(" and ");
    return `${when}: ${titles}, ${plural(d.sets, "working set")}, ${volumeText(d.volumeKg, units)} volume.`;
  }
  if (d.plannedTitle) {
    return d.isToday
      ? `${when}: ${d.plannedTitle} planned, not logged yet.`
      : `${when}: ${d.plannedTitle} was planned, nothing logged.`;
  }
  return `${when}: rest day.`;
}

function DayTooltip({ d, units }: { d: ActivityDay; units: UnitSystem }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="font-medium text-muted">
        {d.isToday ? "Today · " : ""}
        {WEEKDAY_SHORT[d.weekday]} {shortDate(d.date)}
      </p>
      {d.sessions.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {d.sessions.map((s) => (
            <li key={s.id} className="flex flex-col">
              <span className="font-semibold text-foreground">{s.title}</span>
              <span className="tabular text-muted">
                {plural(s.sets, "set")} · {volumeText(s.volumeKg, units)}
              </span>
            </li>
          ))}
        </ul>
      ) : d.plannedTitle ? (
        <p className="text-foreground">
          {d.plannedTitle}
          <span className="block text-muted">
            {d.isToday ? "Planned, not logged yet" : "Planned, not logged"}
          </span>
        </p>
      ) : (
        <p className="text-muted">Rest day</p>
      )}
    </div>
  );
}

export function WeeklySummaryCard({ week, units, hasHistory, className }: WeeklySummaryCardProps) {
  const link = { href: "/app/progress", label: "Progress", srLabel: "Progress: open your full history" };
  const { current, previous, days, missedDates } = week;

  if (!hasHistory) {
    return (
      <ModuleCard title="This week" icon={CalendarRange} link={link} className={className}>
        <EmptyState
          compact
          className="flex-1"
          icon={Dumbbell}
          title="Your week starts with one session"
          description="Log a workout and this space fills with your sessions, sets, volume and personal bests."
          action={
            <Link href="/app/training" className={buttonVariants({ size: "md" })}>
              Log a workout
            </Link>
          }
        />
      </ModuleCard>
    );
  }

  const planned = current.sessionsPlanned;
  const completed = current.sessionsCompleted;
  const segments = Math.max(planned, completed);
  const vol = volumeParts(current.volumeKg, units);
  const prev = previous;
  const vsPrev = "vs previous 7 days";

  const columns: DayColumn[] = days.map((d) => ({
    key: d.date,
    label: WEEKDAY_SHORT[d.weekday],
    sublabel: String(parseIsoDate(d.date).getDate()),
    value: d.sets,
    current: d.isToday,
    empty: d.plannedTitle ? "planned" : "rest",
    description: describeDay(d, units),
    tooltip: <DayTooltip d={d} units={units} />,
  }));
  const busiest = days.reduce<ActivityDay | null>((best, d) => (d.sets > (best?.sets ?? 0) ? d : best), null);

  return (
    <ModuleCard title="This week" icon={CalendarRange} link={link} className={className}>
      <p className="-mt-1 mb-4 text-xs text-subtle">Last 7 days, today included</p>
      <div className="grid gap-5 @3xl:grid-cols-2 @3xl:gap-6">
        <div className="grid grid-cols-2 gap-3 self-start">
          <Tile className="col-span-2">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
              <Stat
                label="Sessions"
                value={completed}
                unit={planned > 0 ? `of ${planned} planned` : completed === 1 ? "session" : "sessions"}
              />
              {prev ? (
                <p className="tabular text-xs text-muted">
                  {signed(completed - prev.sessionsCompleted)} {vsPrev}
                </p>
              ) : null}
            </div>
            {segments > 0 ? (
              <div
                role="img"
                aria-label={
                  planned > 0
                    ? `${completed} of ${planned} planned sessions completed${missedDates.length ? `, ${missedDates.length} missed` : ""}`
                    : `${completed} sessions completed`
                }
                className="mt-3 flex gap-1"
              >
                {Array.from({ length: segments }, (_, i) => (
                  <span
                    key={i}
                    className={cn(
                      "h-2 flex-1 rounded-full",
                      i < completed ? "bg-accent" : "bg-surface-3",
                      i >= planned && "bg-accent/60",
                    )}
                  />
                ))}
              </div>
            ) : null}
            {planned > 0 && missedDates.length > 0 ? (
              <p className="mt-2 text-xs text-muted">
                {plural(missedDates.length, "planned day")} missed this week. A shorter session still counts.
              </p>
            ) : completed > planned && planned > 0 ? (
              <p className="mt-2 text-xs text-muted">
                {plural(completed - planned, "extra session")} beyond plan.
              </p>
            ) : null}
          </Tile>
          <Tile>
            <Stat
              label="Working sets"
              value={current.totalSets.toLocaleString("en-US")}
              delta={prev ? signed(current.totalSets - prev.totalSets) : undefined}
              trend={prev ? trendOf(current.totalSets - prev.totalSets) : undefined}
              hint={prev ? vsPrev : "No earlier week yet"}
            />
          </Tile>
          <Tile>
            <Stat
              label="Volume"
              value={vol.value}
              unit={vol.unit}
              delta={prev ? signed(current.volumeKg - prev.volumeKg, (n) => volumeText(n, units)) : undefined}
              trend={prev ? trendOf(current.volumeKg - prev.volumeKg) : undefined}
              hint={prev ? vsPrev : "Weight × reps, working sets"}
            />
          </Tile>
          <Tile>
            <Stat
              label="New PRs"
              value={current.prs.length}
              tone={current.prs.length > 0 ? "positive" : "neutral"}
              delta={prev ? `${prev.prs.length} the week before` : undefined}
              hint={current.prs.length > 0 ? "Estimated 1RM or reps" : "Bests vs earlier sessions"}
            />
          </Tile>
          <Tile>
            <Stat
              label="Readiness"
              value={current.avgReadiness ?? "—"}
              unit={current.avgReadiness !== null ? "avg" : undefined}
              delta={
                prev && current.avgReadiness !== null && prev.avgReadiness !== null
                  ? signed(current.avgReadiness - prev.avgReadiness)
                  : undefined
              }
              trend={
                prev && current.avgReadiness !== null && prev.avgReadiness !== null
                  ? trendOf(current.avgReadiness - prev.avgReadiness)
                  : undefined
              }
              tone={
                prev && current.avgReadiness !== null && prev.avgReadiness !== null
                  ? current.avgReadiness > prev.avgReadiness
                    ? "positive"
                    : current.avgReadiness < prev.avgReadiness
                      ? "negative"
                      : "neutral"
                  : "neutral"
              }
              hint={current.avgReadiness !== null ? "Estimate, from check-ins" : "No check-ins this week"}
            />
          </Tile>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="text-sm font-semibold text-foreground">Weekly activity</h3>
            <p className="text-xs text-subtle">Working sets per day</p>
          </div>
          <DayColumns
            columns={columns}
            height={160}
            label={`Working sets per day for the last 7 days. ${completed} sessions, ${current.totalSets} working sets${busiest ? `; busiest day ${WEEKDAY_LONG[busiest.weekday]} with ${busiest.sets} sets` : ""}. Use the buttons for each day's details.`}
          />
          <div aria-hidden="true" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-subtle">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-accent" />
              Trained
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-3 rounded-t-sm border border-b-0 border-dashed border-border-strong" />
              Planned, not logged
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-surface-3" />
              Rest
            </span>
          </div>
        </div>
      </div>
    </ModuleCard>
  );
}
