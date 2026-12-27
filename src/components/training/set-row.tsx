"use client";

import { AlertTriangle, Check, CloudOff, CloudUpload, Trash2, Trophy } from "lucide-react";
import * as React from "react";

import { Stepper } from "@/components/ui/stepper";
import { formatWeight, fromKg, toKg, unitLabels } from "@/lib/domain/units";
import type { LivePr } from "@/lib/training/live-pr";
import { missingLoad } from "@/lib/training/workout";
import type { SaveStatus } from "@/lib/training/use-workout-sync";
import type { UnitSystem, WorkoutSet } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface SetRowProps {
  set: WorkoutSet;
  /** "1", "2"… for working sets, "W" for warm-ups. */
  label: string;
  /** Previous performance text, e.g. "80 kg × 8"; null = none; undefined = loading. */
  previous: string | null | undefined;
  /** Raw previous set, used by "Use last time". */
  previousSet?: Pick<WorkoutSet, "weightKg" | "reps"> | null;
  units: UnitSystem;
  weightStep: number;
  /** Where an empty weight field starts on its first +. */
  weightStart?: number;
  showLoad: boolean;
  showRir: boolean;
  repsUnit: "reps" | "min";
  status: SaveStatus | undefined;
  exerciseName: string;
  /** This is the next set to do in the workout. */
  active?: boolean;
  /** Set beats the user's previous best (live, from history loaded before the session). */
  record?: LivePr;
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

/** Plain-language description of a live record, in the user's units. */
export function liveRecordText(record: LivePr, units: UnitSystem): string {
  const parts: string[] = [];
  const was = (v: number | undefined, f: (n: number) => string) =>
    v === undefined ? "" : ` (previous best ${f(v)})`;
  const w = (n: number) => formatWeight(n, units);
  if (record.kinds.includes("e1rm") && record.value.e1rm !== undefined)
    parts.push(`estimated 1RM ${w(record.value.e1rm)}${was(record.previous.e1rm, w)}`);
  if (record.kinds.includes("weight") && record.value.weight !== undefined)
    parts.push(`heaviest weight ${w(record.value.weight)}${was(record.previous.weight, w)}`);
  if (record.kinds.includes("reps") && record.value.reps !== undefined)
    parts.push(`${record.value.reps} reps${was(record.previous.reps, String)}`);
  return parts.join("; ");
}

export const SetRow = React.memo(function SetRow({
  set,
  label,
  previous,
  previousSet,
  units,
  weightStep,
  weightStart,
  showLoad,
  showRir,
  repsUnit,
  status,
  exerciseName,
  active = false,
  record,
  onChange,
  onToggleComplete,
  onRemove,
}: SetRowProps) {
  const weightUnit = unitLabels(units).weight;
  const setName = set.isWarmup ? "warm-up set" : `set ${label}`;
  const canComplete = set.reps !== null && set.reps > 0;
  const canUseLast =
    !set.completed &&
    !set.isWarmup &&
    !!previousSet &&
    previousSet.reps !== null &&
    (previousSet.reps !== set.reps || (showLoad && previousSet.weightKg !== set.weightKg));
  const rirLabelId = `rir-${set.id}`;
  const noWeight = missingLoad(set, showLoad);

  return (
    <li
      id={`set-${set.id}`}
      data-active={active || undefined}
      className={cn(
        "scroll-mt-40 rounded-xl border p-3 transition-[background-color,border-color,box-shadow] duration-200",
        set.completed
          ? record
            ? "border-accent/50 bg-accent-soft/60"
            : "border-accent/30 bg-accent-soft/40"
          : active
            ? "border-accent/60 bg-surface-2 shadow-[0_0_0_3px_var(--accent-soft)]"
            : "border-border bg-surface-2/50",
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
              : active && !set.completed
                ? "border-accent/50 bg-accent-soft text-accent"
                : "border-border bg-surface-3 text-foreground",
          )}
          aria-label={`Warm-up set (${exerciseName} ${setName})`}
          title="Toggle warm-up"
        >
          {label}
        </button>
        <div className="min-w-0 flex-1">
          {set.isWarmup ? (
            <p className="truncate text-xs text-secondary">Warm-up · not counted in volume</p>
          ) : previous === undefined ? (
            <p className="text-xs text-subtle">
              <span className="font-medium uppercase tracking-wider">Last time</span> …
            </p>
          ) : previous ? (
            canUseLast ? (
              <button
                type="button"
                onClick={() =>
                  previousSet &&
                  onChange({
                    reps: previousSet.reps,
                    ...(showLoad ? { weightKg: previousSet.weightKg } : {}),
                  })
                }
                className="group -my-1 flex min-h-11 max-w-full items-center gap-1.5 rounded-lg px-1 text-left text-xs hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                aria-label={`Use last time's ${previous} for ${setName} of ${exerciseName}`}
              >
                <span className="shrink-0 font-medium uppercase tracking-wider text-subtle">Last time</span>
                <span className="tabular truncate font-semibold text-foreground">{previous}</span>
                <span className="shrink-0 font-semibold text-accent group-hover:underline">Use</span>
              </button>
            ) : (
              <p className="flex min-w-0 items-center gap-1.5 text-xs">
                <span className="shrink-0 font-medium uppercase tracking-wider text-subtle">Last time</span>
                <span className="tabular truncate font-semibold text-foreground">{previous}</span>
              </p>
            )
          ) : (
            <p className="truncate text-xs text-subtle">No previous set</p>
          )}
        </div>
        {record ? (
          <span
            className="inline-flex shrink-0 animate-pop items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-accent-foreground"
            title={liveRecordText(record, units)}
          >
            <Trophy className="size-3" aria-hidden="true" />
            New best
            <span className="sr-only">: {liveRecordText(record, units)}</span>
          </span>
        ) : null}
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

      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-stretch gap-2">
        <div className={cn("grid gap-2", showLoad && "sm:grid-cols-2")}>
          {showLoad ? (
            <Stepper
              label={`Weight, ${exerciseName} ${setName}`}
              hideLabel
              size="md"
              value={set.weightKg === null ? null : fromKg(set.weightKg, units)}
              onValueChange={(v) => onChange({ weightKg: v === null ? null : toKg(v, units) })}
              step={weightStep}
              emptyStart={weightStart}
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
            // Spans both stepper rows on phones (a big, easy target); 56px square from sm up.
            "inline-flex min-h-14 w-16 items-center justify-center self-stretch rounded-xl border-2 sm:w-14 sm:self-end",
            "transition-[background-color,border-color,box-shadow,transform] duration-150 active:scale-95",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-40",
            set.completed
              ? "border-accent bg-accent text-accent-foreground shadow-[0_0_0_4px_var(--accent-soft)]"
              : active
                ? "border-accent/70 bg-surface-3 text-accent hover:bg-accent-soft"
                : "border-border-strong bg-surface-3 text-muted hover:border-accent/60 hover:text-foreground",
          )}
        >
          {/* Remounts on toggle so the check pops in; global CSS turns animations off under reduced motion. */}
          <Check
            key={set.completed ? "done" : "todo"}
            className={cn("size-7", set.completed && "animate-pop")}
            strokeWidth={3}
            aria-hidden="true"
          />
        </button>
      </div>

      {noWeight ? (
        <p role="status" className="mt-2 flex items-center gap-1.5 text-xs text-warning">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
          No weight logged for {setName}. Enter it above if you used one.
        </p>
      ) : null}

      {showRir && set.completed && !set.isWarmup ? (
        <div className="mt-2 flex items-center gap-2">
          <span id={rirLabelId} className="w-14 shrink-0 text-xs leading-tight text-muted">
            Reps left
            <span className="block text-xs uppercase tracking-wider text-subtle">RIR</span>
            <span className="sr-only">
              {" "}
              in reserve, {exerciseName} {setName}
            </span>
          </span>
          <div
            role="group"
            aria-labelledby={rirLabelId}
            className="grid flex-1 grid-cols-5 gap-0.5 rounded-lg border border-border bg-surface-3 p-0.5"
          >
            {RIR_OPTIONS.map((n) => {
              const selected = n === 4 ? (set.rir ?? -1) >= 4 : set.rir === n;
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={selected}
                  aria-label={n === 4 ? "4 or more" : String(n)}
                  onClick={() => onChange({ rir: selected ? null : n })}
                  className={cn(
                    "tabular inline-flex h-11 items-center justify-center rounded-md text-sm font-semibold transition-colors duration-150",
                    "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                    selected
                      ? "bg-accent text-accent-foreground shadow-sm"
                      : "text-muted hover:bg-surface-2 hover:text-foreground",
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
