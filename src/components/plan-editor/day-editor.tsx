"use client";

import { AlertTriangle, ChevronDown, Clock, Plus } from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { getExercise } from "@/lib/domain/training";
import { DAY_KIND_LABELS, WEEK_ORDER, weekdayLabel } from "@/lib/training/labels";
import {
  MAX_EXERCISES_PER_DAY,
  type PrescriptionErrors,
  type PrescriptionPatch,
} from "@/lib/training/plan-edits";
import { formatMinutes } from "@/lib/training/workout";
import type { PlanDay, TrainingPlan, Weekday } from "@/lib/types";
import { cn } from "@/lib/utils";

import { ExerciseEditorRow } from "./exercise-editor-row";

export interface DayEditorProps {
  day: PlanDay;
  plan: TrainingPlan;
  /** Profile session length, for the over-time warning. */
  sessionMinutes: number | null;
  overrunLimit: number;
  errors: Record<number, PrescriptionErrors>;
  /** Start expanded (the editor opens the first training day). */
  defaultOpen?: boolean;
  onMoveDay: (dayKey: string, weekday: Weekday) => void;
  onMoveExercise: (dayKey: string, index: number, direction: -1 | 1) => void;
  onSwap: (dayKey: string, index: number) => void;
  onRemove: (dayKey: string, index: number) => void;
  onAdd: (dayKey: string) => void;
  onChange: (dayKey: string, index: number, patch: PrescriptionPatch) => void;
}

export function addButtonId(dayKey: string): string {
  return `plan-edit-${dayKey}-add`;
}

function occupant(plan: TrainingPlan, weekday: Weekday, self: string): string {
  const d = plan.days.find((x) => x.weekday === weekday && x.key !== self);
  if (!d) return "";
  return d.kind === "training"
    ? ` (swap with ${d.title})`
    : d.kind === "rest"
      ? " (rest day)"
      : " (recovery day)";
}

/** One day of the plan editor: weekday picker and its exercises. Rest/recovery days are compact. */
export function DayEditor({
  day,
  plan,
  sessionMinutes,
  overrunLimit,
  errors,
  defaultOpen = false,
  onMoveDay,
  onMoveExercise,
  onSwap,
  onRemove,
  onAdd,
  onChange,
}: DayEditorProps) {
  const selectId = React.useId();
  const headingId = React.useId();
  const panelId = React.useId();
  const [open, setOpen] = React.useState(defaultOpen);
  const training = day.kind === "training";
  const long = training && !!sessionMinutes && day.estimatedMinutes > sessionMinutes + overrunLimit;

  if (!training) {
    return (
      <li className="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-surface/60 px-4 py-3">
        <span className="w-12 shrink-0 text-xs font-semibold uppercase tracking-wider text-muted">
          {weekdayLabel(day.weekday, "short")}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm text-muted">{day.title}</span>
        <Badge variant={day.kind === "active_recovery" ? "secondary" : "neutral"}>
          {DAY_KIND_LABELS[day.kind]}
        </Badge>
      </li>
    );
  }

  return (
    <li>
      <section
        aria-labelledby={headingId}
        className={cn(
          "rounded-2xl border bg-surface p-4 shadow-card sm:p-5",
          long ? "border-warning/40" : "border-border",
        )}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              {weekdayLabel(day.weekday)}
            </p>
            <h3 id={headingId} className="text-lg font-semibold tracking-tight">
              {day.title}
            </h3>
            <p className="mt-0.5 flex items-center gap-1 text-sm text-muted">
              <Clock className="size-4" aria-hidden="true" />
              <span className="tabular">About {formatMinutes(day.estimatedMinutes)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {day.exercises.length} {day.exercises.length === 1 ? "exercise" : "exercises"}
              </span>
            </p>
          </div>
          <div className="flex flex-col gap-1 sm:w-56">
            <label htmlFor={selectId} className="text-xs font-medium text-muted">
              Training day for {day.title}
            </label>
            <Select
              id={selectId}
              value={String(day.weekday)}
              onChange={(e) => onMoveDay(day.key, Number(e.target.value) as Weekday)}
            >
              {WEEK_ORDER.map((wd) => (
                <option key={wd} value={wd}>
                  {weekdayLabel(wd)}
                  {wd === day.weekday ? "" : occupant(plan, wd, day.key)}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {long ? (
          <p className="mt-3 flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-foreground">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            About {formatMinutes(day.estimatedMinutes)}, longer than your usual{" "}
            {formatMinutes(sessionMinutes ?? 0)}. Fewer sets or shorter rests will bring it down.
          </p>
        ) : null}

        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className="mt-3 flex min-h-11 w-full items-center justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span className="min-w-0 truncate text-muted">
            <span className="font-medium text-foreground">{open ? "Hide exercises" : "Edit exercises"}</span>
            {!open && day.exercises.length > 0 ? (
              <span className="hidden sm:inline">
                {" "}
                · {day.exercises.map((pe) => getExercise(pe.exerciseId)?.name ?? pe.exerciseId).join(", ")}
              </span>
            ) : null}
            <span className="sr-only"> for {day.title}</span>
          </span>
          <ChevronDown
            className={cn(
              "size-5 shrink-0 text-muted motion-safe:transition-transform",
              open && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>

        {open ? (
          <div id={panelId}>
            {day.exercises.length > 0 ? (
              <ol className="mt-4 flex flex-col gap-3">
                {day.exercises.map((pe, i) => (
                  <ExerciseEditorRow
                    key={`${day.key}-${i}-${pe.exerciseId}`}
                    dayKey={day.key}
                    index={i}
                    count={day.exercises.length}
                    planned={pe}
                    errors={errors[i]}
                    onMove={(index, dir) => onMoveExercise(day.key, index, dir)}
                    onSwap={(index) => onSwap(day.key, index)}
                    onRemove={(index) => onRemove(day.key, index)}
                    onChange={(index, patch) => onChange(day.key, index, patch)}
                  />
                ))}
              </ol>
            ) : (
              <p className="mt-4 rounded-lg border border-dashed border-border-strong px-4 py-6 text-center text-sm text-muted">
                No exercises on this day yet. Add at least one, or move the day.
              </p>
            )}

            <Button
              id={addButtonId(day.key)}
              variant="outline"
              size="md"
              className="mt-3 w-full sm:w-auto"
              onClick={() => onAdd(day.key)}
              disabled={day.exercises.length >= MAX_EXERCISES_PER_DAY}
            >
              <Plus aria-hidden="true" />
              Add exercise
              <span className="sr-only"> to {day.title}</span>
            </Button>
          </div>
        ) : null}
      </section>
    </li>
  );
}
