"use client";

import { ArrowUpRight, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getExercise, volumeTargetFor } from "@/lib/domain/training";
import {
  ACTIVITY_LEVEL_LABELS,
  ACTIVITY_RANGE_LABELS,
  activityLevel,
  exercisesForMuscle,
  formatSets,
  MUSCLE_NAMES,
  muscleRecommendation,
  weeklySets,
  type ActivityLevel,
  type ActivityRangeKind,
  type ExerciseFilter,
  type MuscleActivityMap,
  type MuscleSessionEntry,
  type UndertrainedRow,
} from "@/lib/domain/training/muscle-activity";
import type { Experience, MuscleGroup } from "@/lib/types";
import { MUSCLE_GROUPS } from "@/lib/types";
import { cn } from "@/lib/utils";

import { relativeDay, shortDate } from "./format";
import { LEVEL_FILL } from "./muscle-map";

const PERIOD_PHRASE: Record<ActivityRangeKind, string> = {
  this_week: "this week",
  last_7: "in the last 7 days",
  last_30: "in the last 30 days",
};

export function periodPhrase(kind: ActivityRangeKind): string {
  return PERIOD_PHRASE[kind];
}

function setsLabel(n: number): string {
  return `${formatSets(n)} ${n === 1 ? "set" : "sets"}`;
}

const LEVEL_BADGE: Record<ActivityLevel, "neutral" | "accent" | "outline"> = {
  0: "neutral",
  1: "outline",
  2: "outline",
  3: "accent",
  4: "accent",
};

export function LevelBadge({ level }: { level: ActivityLevel }) {
  return (
    <Badge variant={LEVEL_BADGE[level]} className="gap-1.5">
      <span
        aria-hidden="true"
        className="size-2 rounded-full"
        style={{ background: LEVEL_FILL[level], boxShadow: "inset 0 0 0 1px var(--border-strong)" }}
      />
      {ACTIVITY_LEVEL_LABELS[level]}
    </Badge>
  );
}

function Metric({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-lg border border-transparent bg-surface-2/60 px-3 py-2.5">
      <dt className="text-[11px] font-medium uppercase tracking-[0.1em] text-subtle">{label}</dt>
      <dd className="tabular truncate text-lg font-semibold tracking-tight text-foreground">{value}</dd>
      {hint ? <dd className="truncate text-xs text-subtle">{hint}</dd> : null}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">{children}</h3>;
}

/**
 * Weekly sets against the typical range: a quiet track, the range as a band,
 * and a marker for this period's weekly figure.
 */
function VolumeRangeBar({
  weekly,
  min,
  max,
  planned,
}: {
  weekly: number;
  min: number;
  max: number;
  planned?: number;
}) {
  const scale = Math.max(max * 1.25, weekly * 1.05, planned ?? 0, 1);
  const pct = (n: number) => `${Math.min(100, (n / scale) * 100)}%`;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative h-2 rounded-full bg-surface-3" aria-hidden="true">
        <div
          className="absolute inset-y-0 rounded-full bg-accent/15 ring-1 ring-inset ring-accent/25"
          style={{ left: pct(min), width: `calc(${pct(max)} - ${pct(min)})` }}
        />
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-accent transition-[width] duration-300 ease-out motion-reduce:transition-none"
          style={{ width: pct(weekly) }}
        />
        {planned ? (
          <div
            className="absolute -inset-y-1 w-0.5 rounded-full bg-secondary"
            style={{ left: `calc(${pct(planned)} - 1px)` }}
            title="Your plan"
          />
        ) : null}
      </div>
      <div className="flex justify-between text-[11px] text-subtle tabular">
        <span>0</span>
        <span>
          Typical {min}–{max} a week{planned ? ` · plan ${formatSets(planned)}` : ""}
        </span>
      </div>
    </div>
  );
}

export interface MuscleDetailProps {
  muscle: MuscleGroup;
  activity: MuscleActivityMap;
  weeks: number;
  rangeKind: ActivityRangeKind;
  experience: Experience;
  filter: ExerciseFilter;
  history: MuscleSessionEntry[];
  /** Today's local date, YYYY-MM-DD. */
  today: string;
  planned?: number;
  onClear: () => void;
}

/** Everything about one muscle for the selected period. */
export function MuscleDetail({
  muscle,
  activity,
  weeks,
  rangeKind,
  experience,
  filter,
  history,
  today,
  planned,
  onClear,
}: MuscleDetailProps) {
  const a = activity[muscle];
  const weekly = weeklySets(a.sets, weeks);
  const level = activityLevel(weekly, muscle, experience);
  const { min, max } = volumeTargetFor(muscle, experience);
  const library = exercisesForMuscle(muscle, filter, 5);
  const name = MUSCLE_NAMES[muscle];
  const isAverage = weeks > 1;
  const headingId = React.useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-5 animate-fade-in">
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-2">
          <h2 id={headingId} className="text-xl font-semibold tracking-tight text-foreground">
            {name}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <LevelBadge level={level} />
            <span className="text-xs text-subtle">{ACTIVITY_RANGE_LABELS[rangeKind]}</span>
          </div>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={onClear} aria-label="Clear selection">
          <X />
        </Button>
      </header>

      <dl className="grid grid-cols-2 gap-2">
        <Metric
          label="Working sets"
          value={formatSets(a.sets)}
          hint={
            a.directSets > 0
              ? `${formatSets(a.directSets)} direct`
              : a.sets > 0
                ? "All indirect"
                : "None logged"
          }
        />
        <Metric
          label={isAverage ? "Weekly average" : "Typical week"}
          value={isAverage ? formatSets(Math.round(weekly * 10) / 10) : `${min}–${max}`}
          hint={isAverage ? `Typical ${min}–${max}` : "sets for your level"}
        />
        <Metric label="Frequency" value={a.sessions} hint={a.sessions === 1 ? "session" : "sessions"} />
        <Metric
          label="Last trained"
          value={a.lastTrained ? relativeDay(a.lastTrained, today) : "—"}
          hint={a.lastTrained ? shortDate(a.lastTrained) : "Not in this period"}
        />
      </dl>

      <VolumeRangeBar weekly={weekly} min={min} max={max} planned={planned} />

      <p className="rounded-lg border-l-2 border-accent bg-accent-soft/60 px-3.5 py-3 text-sm leading-relaxed text-foreground">
        {muscleRecommendation(muscle, activity, weeks, experience, filter)}
      </p>

      <div className="flex flex-col gap-2.5">
        <SectionTitle>Exercises {periodPhrase(rangeKind)}</SectionTitle>
        {a.exercises.length === 0 ? (
          <p className="text-sm text-subtle">Nothing logged for this muscle {periodPhrase(rangeKind)}.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
            {a.exercises.map((c) => (
              <li key={c.exerciseId} className="flex items-center gap-3 px-3 py-2.5">
                <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                  {getExercise(c.exerciseId)?.name ?? c.exerciseId}
                </span>
                <Badge variant={c.role === "primary" ? "accent" : "neutral"} className="text-[11px]">
                  {c.role === "primary" ? "Primary" : "Secondary"}
                </Badge>
                <span className="tabular w-14 text-right text-sm text-muted">{setsLabel(c.sets)}</span>
              </li>
            ))}
          </ul>
        )}
        {a.exercises.some((c) => c.role === "secondary") ? (
          <p className="text-xs text-subtle">Secondary sets count as half a set for this muscle.</p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2.5">
        <SectionTitle>Recent sessions</SectionTitle>
        {history.length === 0 ? (
          <p className="text-sm text-subtle">No recent sessions trained your {name.toLowerCase()}.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {history.map((h) => (
              <li key={h.sessionId}>
                <Link
                  href={`/app/training/history?session=${encodeURIComponent(h.sessionId)}`}
                  className="group flex items-center gap-3 rounded-lg px-2 py-2 -mx-2 transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <span className="w-24 shrink-0 text-xs text-subtle tabular">{shortDate(h.date)}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-foreground">{h.title}</span>
                  <span className="tabular text-sm text-muted">{setsLabel(h.sets)}</span>
                  <ChevronRight
                    className="size-4 text-subtle transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-2.5">
        <SectionTitle>Exercises for this muscle</SectionTitle>
        {library.length === 0 ? (
          <p className="text-sm text-subtle">
            No direct exercises in the library match your equipment and movement settings.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {library.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/app/training/library?exercise=${encodeURIComponent(e.id)}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-transparent bg-surface-2 px-3 text-sm text-foreground transition-colors hover:border-border-strong hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {e.name}
                  <ArrowUpRight className="size-3.5 text-subtle" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-subtle">Filtered by your equipment and movement settings.</p>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Summary (nothing selected)
// ---------------------------------------------------------------------------

export function MuscleChip({
  muscle,
  onSelect,
  children,
  className,
}: {
  muscle: MuscleGroup;
  onSelect: (m: MuscleGroup) => void;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(muscle)}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full border border-warning/30 bg-warning-soft px-3 text-xs font-medium text-warning transition-colors",
        "hover:border-warning/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        className,
      )}
    >
      {MUSCLE_NAMES[muscle]}
      {children}
    </button>
  );
}

export interface MuscleSummaryProps {
  activity: MuscleActivityMap;
  weeks: number;
  rangeKind: ActivityRangeKind;
  experience: Experience;
  sessionCount: number;
  undertrainedRows: UndertrainedRow[];
  hasPlan: boolean;
  onSelect: (m: MuscleGroup) => void;
}

/** Overview for the period when no muscle is selected. */
export function MuscleSummary({
  activity,
  weeks,
  rangeKind,
  experience,
  sessionCount,
  undertrainedRows,
  hasPlan,
  onSelect,
}: MuscleSummaryProps) {
  const trained = MUSCLE_GROUPS.filter((m) => activity[m].sets > 0);
  const top = [...trained].sort((a, b) => activity[b].sets - activity[a].sets).slice(0, 3);
  const topMax = top.length ? activity[top[0]].sets : 1;
  const headingId = React.useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-5 animate-fade-in">
      <header className="flex flex-col gap-1">
        <h2 id={headingId} className="text-xl font-semibold tracking-tight text-foreground">
          {ACTIVITY_RANGE_LABELS[rangeKind]}
        </h2>
        <p className="text-sm text-muted">
          Select a muscle on the map to see its sets, history and next steps.
        </p>
      </header>

      <dl className="grid grid-cols-2 gap-2">
        <Metric label="Muscles trained" value={`${trained.length} / ${MUSCLE_GROUPS.length}`} />
        <Metric label="Sessions" value={sessionCount} hint={periodPhrase(rangeKind)} />
      </dl>

      {sessionCount > 0 && trained.length === 0 ? (
        <p className="text-sm text-subtle">
          Only conditioning or mobility work was logged {periodPhrase(rangeKind)}. That&apos;s good for you,
          but it doesn&apos;t count as muscle volume here.
        </p>
      ) : sessionCount === 0 ? (
        <p className="text-sm text-subtle">
          No finished workouts {periodPhrase(rangeKind)}, so every muscle shows as not trained.
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-2.5">
            <SectionTitle>Most trained</SectionTitle>
            <ul className="flex flex-col gap-1">
              {top.map((m) => {
                const weekly = weeklySets(activity[m].sets, weeks);
                const level = activityLevel(weekly, m, experience);
                return (
                  <li key={m}>
                    <button
                      type="button"
                      onClick={() => onSelect(m)}
                      className="group -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-[3px]"
                        style={{ background: LEVEL_FILL[level] }}
                      />
                      <span className="w-24 shrink-0 truncate text-sm text-foreground">
                        {MUSCLE_NAMES[m]}
                      </span>
                      <span
                        className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3"
                        aria-hidden="true"
                      >
                        <span
                          className="absolute inset-y-0 left-0 rounded-full bg-accent/80"
                          style={{ width: `${(activity[m].sets / topMax) * 100}%` }}
                        />
                      </span>
                      <span className="tabular w-16 text-right text-sm text-muted">
                        {setsLabel(activity[m].sets)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="flex flex-col gap-2.5">
            <SectionTitle>Under-trained</SectionTitle>
            {undertrainedRows.length === 0 ? (
              <p className="text-sm text-subtle">
                Every muscle is at or near {hasPlan ? "your plan" : "a typical week"}. Nice balance.
              </p>
            ) : (
              <>
                <ul className="flex flex-wrap gap-2" aria-label="Under-trained muscles">
                  {undertrainedRows.map((r) => (
                    <li key={r.muscle}>
                      <MuscleChip muscle={r.muscle} onSelect={onSelect}>
                        <span className="tabular font-normal opacity-80">
                          {formatSets(Math.round(r.weekly * 10) / 10)}/{formatSets(r.target)}
                        </span>
                      </MuscleChip>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-subtle">
                  {rangeKind === "this_week" ? "Sets so far this week" : "Weekly sets"} compared with{" "}
                  {hasPlan ? "your plan" : `a typical ${experience} week`}.
                </p>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
