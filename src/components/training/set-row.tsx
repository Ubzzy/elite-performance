"use client";

import { Check, CloudOff, CloudUpload, Trash2 } from "lucide-react";
import * as React from "react";

import { Stepper } from "@/components/ui/stepper";
import { fromKg, toKg, unitLabels } from "@/lib/domain/units";
import type { SaveStatus } from "@/lib/training/use-workout-sync";
import type { UnitSystem, WorkoutSet } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface SetRowProps {
  set: WorkoutSet;
  /** "1", "2"… for working sets, "W" for warm-ups. */
  label: string;
  /** Previous performance text, e.g. "80 kg × 8"; null = none; undefined = loading. */
  previous: string | null | undefined;
  units: UnitSystem;
  weightStep: number;
  showLoad: boolean;
  showRir: boolean;
  repsUnit: "reps" | "min";
  status: SaveStatus | undefined;
  exerciseName: string;
  onChange: (patch: Partial<Pick<WorkoutSet, "weightKg" | "reps" | "rir" | "isWarmup">>) => void;
  onToggleComplete: () => void;
  onRemove: () => void;
}

const RIR_OPTIONS = [0, 1, 2, 3, 4] as const;

function StatusIcon({ status }: { status: SaveStatus | undefined }) {
  if (status === "pending")
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted" title="Saving">
        <CloudUpload className="size-3.5 motion-safe:animate-pulse" aria-hidden="true" />
        <span className="sr-only">Saving</span>
      </span>
    );
  if (status === "failed")
    return (
      <span
        className="inline-flex items-center gap-1 text-xs text-warning"
        title="Not synced yet. Saved on this device and retrying."
      >
        <CloudOff className="size-3.5" aria-hidden="true" />
        <span>Retrying</span>
      </span>
    );
  if (status === "saved")
    return (
      <span className="inline-flex items-center text-xs text-subtle" title="Saved">
        <Check className="size-3.5" aria-hidden="true" />
        <span className="sr-only">Saved</span>
      </span>
    );
  return null;
}

export const SetRow = React.memo(function SetRow({
  set,
  label,
  previous,
  units,
  weightStep,
  showLoad,
  showRir,
  repsUnit,
  status,
  exerciseName,
  onChange,
  onToggleComplete,
  onRemove,
}: SetRowProps) {
  const weightUnit = unitLabels(units).weight;
  const setName = set.isWarmup ? "warm-up set" : `set ${label}`;
  const canComplete = set.reps !== null && set.reps > 0;

  return (
    <li
      className={cn(
        "rounded-xl border p-3 transition-colors",
        set.completed ? "border-accent/30 bg-accent-soft/40" : "border-border bg-surface-2/50",
      )}
    >
      <div className="mb-2 flex items-center gap-2">
        <button
          type="button"
          aria-pressed={set.isWarmup}
          onClick={() => onChange({ isWarmup: !set.isWarmup })}
          className={cn(
            "inline-flex h-9 min-w-9 items-center justify-center rounded-lg border px-2 text-sm font-bold tabular",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            "relative before:absolute before:-inset-1 before:content-['']",
            set.isWarmup
              ? "border-secondary/40 bg-secondary-soft text-secondary"
              : "border-border bg-surface-3 text-foreground",
          )}
          aria-label={`Warm-up set (${exerciseName} ${setName})`}
          title="Toggle warm-up"
        >
          {label}
        </button>
        <p className="min-w-0 flex-1 truncate text-xs text-muted">
          {set.isWarmup ? (
            <span className="text-secondary">Warm-up · not counted in volume</span>
          ) : previous === undefined ? (
            <span className="text-subtle">Last: …</span>
          ) : previous ? (
            <>
              Last: <span className="tabular font-medium text-foreground">{previous}</span>
            </>
          ) : (
            <span className="text-subtle">No previous set</span>
          )}
        </p>
        <StatusIcon status={status} />
        <button
          type="button"
          onClick={onRemove}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-subtle hover:bg-surface-3 hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          aria-label={`Remove ${setName} of ${exerciseName}`}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
        <div className={cn("grid gap-2", showLoad && "sm:grid-cols-2")}>
          {showLoad ? (
            <Stepper
              label={`Weight, ${exerciseName} ${setName}`}
              hideLabel
              size="md"
              value={set.weightKg === null ? null : fromKg(set.weightKg, units)}
              onValueChange={(v) => onChange({ weightKg: v === null ? null : toKg(v, units) })}
              step={weightStep}
              precision={1}
              min={0}
              max={units === "imperial" ? 2000 : 900}
              unit={weightUnit}
              placeholder="Weight"
            />
          ) : null}
          <Stepper
            label={`${repsUnit === "min" ? "Minutes" : "Reps"}, ${exerciseName} ${setName}`}
            hideLabel
            size="md"
            value={set.reps}
            onValueChange={(v) => onChange({ reps: v })}
            step={1}
            min={0}
            max={repsUnit === "min" ? 240 : 100}
            unit={repsUnit}
            placeholder={repsUnit === "min" ? "Min" : "Reps"}
          />
        </div>
        <button
          type="button"
          onClick={onToggleComplete}
          disabled={!canComplete && !set.completed}
          aria-pressed={set.completed}
          aria-label={
            set.completed
              ? `Mark ${setName} of ${exerciseName} as not done`
              : `Complete ${setName} of ${exerciseName}`
          }
          className={cn(
            "inline-flex size-14 items-center justify-center rounded-xl border-2 transition-[background-color,border-color,transform] duration-150 active:scale-95",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-40",
            set.completed
              ? "border-accent bg-accent text-accent-foreground"
              : "border-border-strong bg-surface-3 text-muted hover:border-accent/60 hover:text-foreground",
          )}
        >
          <Check className="size-7" strokeWidth={3} aria-hidden="true" />
        </button>
      </div>

      {showRir && set.completed && !set.isWarmup ? (
        <div
          className="mt-2 flex flex-wrap items-center gap-2"
          role="group"
          aria-label={`Reps in reserve for ${setName}`}
        >
          <span className="text-xs text-muted">Reps left in the tank?</span>
          <div className="flex gap-1">
            {RIR_OPTIONS.map((n) => {
              const selected = n === 4 ? (set.rir ?? -1) >= 4 : set.rir === n;
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onChange({ rir: selected ? null : n })}
                  className={cn(
                    "tabular inline-flex h-11 min-w-11 items-center justify-center rounded-lg border text-sm font-semibold",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    selected
                      ? "border-accent bg-accent text-accent-foreground"
                      : "border-border bg-surface-3 text-muted hover:text-foreground",
                  )}
                >
                  {n === 4 ? "4+" : n}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </li>
  );
});
