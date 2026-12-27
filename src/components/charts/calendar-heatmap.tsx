import * as React from "react";

import { cn } from "@/lib/utils";

export interface HeatmapDay {
  /** YYYY-MM-DD */
  date: string;
  /** 0 = nothing; higher = more. */
  value: number;
  /** Planned training day (outlined when nothing was done). */
  planned?: boolean;
  /** Accessible / hover description. */
  title: string;
}

export interface CalendarHeatmapProps {
  /** Consecutive days, oldest first. */
  days: HeatmapDay[];
  /** Thresholds for levels 1–3 (value >= threshold). */
  levels: [number, number, number];
  label: string;
  legend?: { low: string; high: string };
  className?: string;
}

const WEEKDAY = ["Mon", "", "Wed", "", "Fri", "", "Sun"];

function weekdayMon0(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
}

const levelClass = ["bg-surface-3", "bg-accent-ink/30", "bg-accent-ink/60", "bg-accent-ink"];

/** GitHub-style calendar of training days (weeks as columns, Monday first). */
export function CalendarHeatmap({ days, levels, label, legend, className }: CalendarHeatmapProps) {
  if (days.length === 0) return null;
  const lead = weekdayMon0(days[0].date);
  const cells: (HeatmapDay | null)[] = [...Array.from({ length: lead }, () => null), ...days];
  const weeks: (HeatmapDay | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const level = (v: number) => (v >= levels[2] ? 3 : v >= levels[1] ? 2 : v >= levels[0] ? 1 : 0);

  return (
    <figure className={cn("flex flex-col gap-3", className)}>
      <figcaption className="sr-only">{label}</figcaption>
      <div className="flex gap-2 overflow-x-auto pb-1">
        <div
          aria-hidden="true"
          className="grid shrink-0 grid-rows-7 gap-1 pr-1 text-[10px] leading-none text-subtle"
        >
          {WEEKDAY.map((d, i) => (
            <span key={i} className="flex h-3.5 items-center sm:h-4">
              {d}
            </span>
          ))}
        </div>
        <ul className="flex gap-1" aria-label={label}>
          {weeks.map((week, wi) => (
            <li key={wi} className="grid shrink-0 grid-rows-7 gap-1">
              {Array.from({ length: 7 }, (_, di) => {
                const day = week[di];
                if (!day) return <span key={di} className="size-3.5 sm:size-4" aria-hidden="true" />;
                const l = level(day.value);
                return (
                  <span
                    key={di}
                    title={day.title}
                    className={cn(
                      "size-3.5 rounded-[3px] sm:size-4",
                      levelClass[l],
                      l === 0 && day.planned && "ring-1 ring-inset ring-border-strong",
                    )}
                  >
                    <span className="sr-only">{day.title}</span>
                  </span>
                );
              })}
            </li>
          ))}
        </ul>
      </div>
      {legend ? (
        <div aria-hidden="true" className="flex items-center gap-1.5 text-xs text-subtle">
          <span>{legend.low}</span>
          {levelClass.map((c, i) => (
            <span key={i} className={cn("size-3 rounded-[3px]", c)} />
          ))}
          <span>{legend.high}</span>
          <span className="ml-3 inline-flex items-center gap-1.5">
            <span className="size-3 rounded-[3px] bg-surface-3 ring-1 ring-inset ring-border-strong" />
            planned, not logged
          </span>
        </div>
      ) : null}
    </figure>
  );
}
