"use client";

import { Check, CheckCircle2, ChevronDown, Clock, Info, Play } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { photoThumb, type ScenePhoto } from "@/components/dashboard/scene";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { getExercise } from "@/lib/domain/training";
import { DAY_KIND_LABELS, muscleLabel, weekdayLabel } from "@/lib/training/labels";
import { describeTarget, formatMinutes } from "@/lib/training/workout";
import type { PlanDay } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface PlanDayCardProps {
  day: PlanDay;
  isToday: boolean;
  doneThisWeek: boolean;
  defaultOpen?: boolean;
  /** Hide the start link (e.g. when previewing a plan that isn't active yet). */
  canStart: boolean;
  onShowExercise: (id: string) => void;
  /**
   * A narrow slice of the day's photo at the start of the row (push, pull, legs
   * or the quiet gym), so the week reads at a glance. Leave out for no photo.
   */
  photo?: ScenePhoto | null;
  /** A this-week-only change to show on the row, e.g. "Moved to Thursday this week". */
  weekNote?: string | null;
}

export function PlanDayCard({
  day,
  isToday,
  doneThisWeek,
  defaultOpen = false,
  canStart,
  onShowExercise,
  photo = null,
  weekNote = null,
}: PlanDayCardProps) {
  const [open, setOpen] = React.useState(defaultOpen);
  const panelId = React.useId();
  const expandable = day.exercises.length > 0;
  const kindVariant =
    day.kind === "training" ? "accent" : day.kind === "active_recovery" ? "secondary" : "neutral";

  const quiet = day.kind !== "training";
  const slice = photo ? (
    <span
      aria-hidden="true"
      className={cn(
        "relative w-14 shrink-0 self-stretch overflow-hidden rounded-l-xl bg-[#0c0b0a]",
        isToday && "w-16",
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a 144 px webp, stored for offline use */}
      <img
        src={photoThumb(photo)}
        alt=""
        width={144}
        height={240}
        loading="lazy"
        decoding="async"
        className={cn(
          "absolute inset-0 h-full w-full object-cover object-[50%_30%]",
          quiet && "opacity-45",
          doneThisWeek && "opacity-40 grayscale-[0.4]",
        )}
      />
      {doneThisWeek ? (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-7 items-center justify-center rounded-full bg-success text-white shadow-md">
            <Check className="size-4" strokeWidth={3} />
          </span>
        </span>
      ) : null}
    </span>
  ) : null;

  const header = (
    <>
      {slice}
      <div className={cn("flex min-w-0 flex-1 items-center gap-3", photo ? "py-3" : null)}>
        <div className={cn("flex shrink-0 flex-col items-start", photo ? "w-11" : "w-14")}>
          <span
            className={cn(
              "text-xs font-semibold uppercase tracking-[0.1em]",
              isToday ? "text-accent-ink" : "text-muted",
            )}
          >
            {weekdayLabel(day.weekday, "short")}
          </span>
          {/* A workout moved onto today says so in its note, under its planned weekday. */}
          {isToday && !weekNote ? <span className="text-xs font-medium text-accent-ink">Today</span> : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-foreground">{day.title}</span>
            <Badge variant={kindVariant}>{DAY_KIND_LABELS[day.kind]}</Badge>
            {doneThisWeek ? (
              <Badge variant="success">
                <CheckCircle2 aria-hidden="true" />
                Done
              </Badge>
            ) : null}
          </div>
          <p className="mt-0.5 text-sm text-muted">{day.focus}</p>
          {weekNote ? <p className="mt-0.5 text-xs font-medium text-accent-ink">{weekNote}</p> : null}
        </div>
        {day.estimatedMinutes > 0 ? (
          <span className="tabular hidden shrink-0 items-center gap-1 text-sm text-muted sm:inline-flex">
            <Clock className="size-4" aria-hidden="true" />
            {formatMinutes(day.estimatedMinutes)}
          </span>
        ) : null}
      </div>
    </>
  );

  return (
    <li
      className={cn(
        "rounded-xl transition-colors",
        isToday ? "bg-surface-2" : "bg-surface",
        // Today stands out in the week: an accent edge around the row.
        isToday && photo && "ring-2 ring-accent/70",
      )}
    >
      {expandable ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className={cn(
            "flex min-h-16 w-full items-center gap-3 rounded-xl text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
            photo ? "pr-4" : "px-4 py-3",
          )}
        >
          {header}
          <ChevronDown
            className={cn(
              "size-5 shrink-0 text-muted motion-safe:transition-transform",
              open && "rotate-180",
            )}
            aria-hidden="true"
          />
          <span className="sr-only">{open ? "Hide exercises" : "Show exercises"}</span>
        </button>
      ) : (
        <div className={cn("flex min-h-16 items-center gap-3", photo ? "pr-4" : "px-4 py-3")}>{header}</div>
      )}

      {expandable && open ? (
        <div id={panelId} className="animate-fade-in border-t border-border px-4 pb-4 pt-3">
          {day.estimatedMinutes > 0 ? (
            <p className="tabular mb-3 inline-flex items-center gap-1 text-sm text-muted sm:hidden">
              <Clock className="size-4" aria-hidden="true" />
              About {formatMinutes(day.estimatedMinutes)}
            </p>
          ) : null}
          {day.warmup.length > 0 ? (
            <details className="group mb-3 rounded-lg bg-surface-2 px-3 py-2 text-sm">
              <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 font-medium text-foreground">
                Warm-up
                <ChevronDown className="size-4 text-muted group-open:rotate-180" aria-hidden="true" />
              </summary>
              <ul className="mt-1 list-disc space-y-1 pb-1 pl-5 text-muted">
                {day.warmup.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </details>
          ) : null}
          <ol className="flex flex-col divide-y divide-border">
            {day.exercises.map((pe, i) => {
              const ex = getExercise(pe.exerciseId);
              const target = describeTarget(pe, ex);
              return (
                <li
                  key={`${pe.exerciseId}-${i}`}
                  className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:gap-4"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="tabular mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-surface-3 text-xs font-semibold text-muted">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onShowExercise(pe.exerciseId)}
                        className="inline-flex min-h-6 items-center gap-1 text-left font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        {ex?.name ?? pe.exerciseId}
                        <Info className="size-3.5 text-subtle" aria-hidden="true" />
                        <span className="sr-only">: details</span>
                      </button>
                      {ex ? (
                        <p className="text-xs text-subtle">{ex.primaryMuscles.map(muscleLabel).join(", ")}</p>
                      ) : null}
                      {pe.note ? <p className="mt-1 text-xs leading-relaxed text-muted">{pe.note}</p> : null}
                    </div>
                  </div>
                  <dl className="tabular ml-9 flex shrink-0 flex-wrap gap-x-4 gap-y-1 text-sm sm:ml-0 sm:justify-end">
                    <div className="flex gap-1">
                      <dt className="sr-only">Sets and reps</dt>
                      <dd className="font-semibold text-foreground">{target.volume}</dd>
                    </div>
                    {target.effort ? (
                      <div className="flex gap-1">
                        <dt className="sr-only">Effort</dt>
                        <dd className="text-muted">@ {target.effort}</dd>
                      </div>
                    ) : null}
                    {pe.restSeconds > 0 ? (
                      <div className="flex gap-1">
                        <dt className="text-subtle">Rest</dt>
                        <dd className="text-muted">{target.rest}</dd>
                      </div>
                    ) : null}
                  </dl>
                </li>
              );
            })}
          </ol>
          {canStart ? (
            <Link
              href={`/app/training/workout?day=${encodeURIComponent(day.key)}`}
              className={cn(
                buttonVariants({ variant: isToday ? "primary" : "secondary" }),
                "mt-3 w-full sm:w-auto",
              )}
            >
              <Play aria-hidden="true" />
              {day.kind === "active_recovery" ? "Start this session" : "Start this workout"}
            </Link>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
