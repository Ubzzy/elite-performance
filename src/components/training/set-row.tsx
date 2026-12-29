"use client";

import { AlertTriangle, Check, CloudOff, CloudUpload, Trash2, Trophy } from "lucide-react";
import * as React from "react";

import { Stepper } from "@/components/ui/stepper";
import { formatWeight, fromKg, kgToLb, lbToKg, toKg, unitLabels, weightToKg } from "@/lib/domain/units";
import { loadableLb } from "@/lib/domain/training/progression";
import { MEASURES, setMeasure } from "@/lib/domain/training/measures";
import type { LivePr } from "@/lib/training/live-pr";
import { missingLoad } from "@/lib/training/workout";
import type { SaveStatus } from "@/lib/training/use-workout-sync";
import type { ExerciseMeasure, UnitSystem, WorkoutSet } from "@/lib/types";
import { cn } from "@/lib/utils";

import { PlateLine } from "./plate-calculator";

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
  repsUnit: ExerciseMeasure;
  /** Logged values below this read as reps (sets from before the exercise became a hold). */
  legacyRepsBelow?: number;
  status: SaveStatus | undefined;
  exerciseName: string;
  /** This is the next set to do in the workout. */
  active?: boolean;
  /** Set beats the user's previous best (live, from history loaded before the session). */
  record?: LivePr;
  onChange: (patch: Partial<Pick<WorkoutSet, "weightKg" | "reps" | "rir" | "isWarmup">>) => void;
  onToggleComplete: () => void;
  onRemove: () => void;
  /** Show as one slim row (weight × reps and the done toggle); tapping it calls onExpand. */
  compact?: boolean;
  onExpand?: () => void;
  /** In compact mode, show the reps-in-reserve picker under the row (the set just logged). */
  rirInline?: boolean;
  /** Barbell exercise: show the plates per side under the weight field. */
  plates?: boolean;
  /** A dumbbell in each hand: the weight is logged per dumbbell. */
  perDumbbell?: boolean;
}

const RIR_OPTIONS = [0, 1, 2, 3, 4] as const;

/**
 * Last time's weight as a loadable one in pounds: a weight logged in pounds
 * stays (12.5, 132.5), an odd one from kg becomes the nearest step (176.4 → 175).
 */
function loadableInLb(weightKg: number | null, units: UnitSystem, stepLb: number): number | null {
  if (weightKg === null || units !== "imperial" || !(stepLb > 0)) return weightKg;
  return Math.round(lbToKg(loadableLb(kgToLb(weightKg), stepLb)) * 100) / 100;
}

function StatusIcon({ status }: { status: SaveStatus | undefined }) {
  if (status === "pending")
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted" title="Saving">
        <CloudUpload className="size-3.5 motion-safe:animate-pulse" aria-hidden="true" />
        <span className="sr-only">Saving</span>
      </span>
    );
  if (status === "refused")
    return (
      <span
        className="inline-flex items-center gap-1 text-xs text-danger"
        title="Not saved: a number here is outside what can be stored. Change it to save."
      >
        <CloudOff className="size-3.5" aria-hidden="true" />
        <span>Not saved</span>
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
  legacyRepsBelow,
  status,
  exerciseName,
  active = false,
  record,
  onChange,
  onToggleComplete,
  onRemove,
  compact = false,
  onExpand,
  rirInline = false,
  plates = false,
  perDumbbell = false,
}: SetRowProps) {
  const weightUnit = unitLabels(units).weight;
  const each = perDumbbell ? " each" : "";
  // On a phone, last time's weight × reps must read in full: the row already says
  // "Per dumbbell", so "each" is dropped from what's shown and kept for screen readers.
  const previousShown = previous && perDumbbell ? previous.replace(" each ×", " ×") : previous;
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
  const toggleLabel = set.completed
    ? `Mark ${setName} of ${exerciseName} as not done`
    : `Log ${setName} of ${exerciseName}`;

  const rirPicker =
    showRir && set.completed && !set.isWarmup ? (
      <div className="mt-2 flex items-center gap-2">
        <span id={rirLabelId} className="w-14 shrink-0 text-xs leading-tight text-muted">
          Reps left
          <span className="block text-xs uppercase tracking-[0.1em] text-subtle">RIR</span>
          <span className="sr-only">
            {" "}
            in reserve, {exerciseName} {setName}
          </span>
        </span>
        <div
          role="group"
          aria-labelledby={rirLabelId}
          className="grid flex-1 grid-cols-5 gap-0.5 rounded-lg border border-transparent bg-surface-3 p-0.5"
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
    ) : null;

  if (compact) {
    const weightText =
      showLoad && set.weightKg !== null
        ? `${fromKg(set.weightKg, units)} ${weightUnit}${each}`
        : showLoad
          ? "–"
          : null;
    const shown = setMeasure({ measure: repsUnit, legacyRepsBelow }, set.reps);
    const repsText =
      set.reps !== null ? `${set.reps}${shown === "reps" ? "" : ` ${MEASURES[shown].unit}`}` : "–";
    return (
      <li
        id={`set-${set.id}`}
        className={cn(
          "rounded-md pl-1 pr-1.5",
          rirInline && rirPicker && "pb-2",
          set.completed ? (record ? "bg-accent-soft" : "bg-success-soft") : "bg-surface-2/70",
        )}
      >
        <div className="flex min-h-14 items-center gap-2">
          <button
            type="button"
            onClick={onExpand}
            className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-md px-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span
              aria-hidden="true"
              className={cn(
                "tabular w-6 shrink-0 font-display text-lg font-bold",
                set.isWarmup ? "text-secondary" : "text-subtle",
              )}
            >
              {label}
            </span>
            <span className="sr-only">
              Edit {setName} of {exerciseName}:{" "}
            </span>
            <span className="flex min-w-0 flex-col gap-1 py-1">
              <span className="tabular font-display text-xl leading-none font-semibold text-foreground">
                {weightText ? `${weightText} × ${repsText}` : repsText}
              </span>
              {!set.completed && previous ? (
                <span className="tabular text-xs leading-tight text-subtle">
                  <span aria-hidden="true">last {previousShown}</span>
                  <span className="sr-only">, last time {previous}</span>
                </span>
              ) : null}
            </span>
            {record ? <Trophy className="size-4 shrink-0 text-accent-ink" aria-hidden="true" /> : null}
            {record ? <span className="sr-only">, new best: {liveRecordText(record, units)}</span> : null}
          </button>
          <StatusIcon status={status} />
          <button
            type="button"
            onClick={onToggleComplete}
            disabled={!canComplete && !set.completed}
            aria-pressed={set.completed}
            aria-label={toggleLabel}
            className={cn(
              "inline-flex size-11 shrink-0 items-center justify-center rounded-md transition-colors",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-40",
              set.completed ? "bg-success text-background" : "bg-surface-3 text-muted hover:text-foreground",
            )}
          >
            <Check className="size-5" strokeWidth={3} aria-hidden="true" />
          </button>
        </div>
        {rirInline ? <div className="pl-2">{rirPicker}</div> : null}
      </li>
    );
  }

  return (
    <li
      id={`set-${set.id}`}
      data-active={active || undefined}
      className={cn(
        "scroll-mt-40 rounded-lg p-3 transition-[background-color,box-shadow] duration-200",
        set.completed
          ? record
            ? "bg-accent-soft"
            : "bg-success-soft"
          : active
            ? "bg-surface-3"
            : "bg-surface-2",
      )}
    >
      <div className="mb-2 flex items-center gap-2">
        <button
          type="button"
          aria-pressed={set.isWarmup}
          onClick={() => onChange({ isWarmup: !set.isWarmup })}
          className={cn(
            "inline-flex h-9 min-w-9 items-center justify-center rounded-md px-2 font-display text-base font-bold tabular",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            "relative before:absolute before:-inset-1 before:content-['']",
            set.isWarmup
              ? "bg-secondary-soft text-secondary"
              : active && !set.completed
                ? "bg-accent-soft text-accent-ink"
                : "bg-background/40 text-foreground",
          )}
          aria-label={`${label}: warm-up toggle for ${setName} of ${exerciseName}`}
          title="Toggle warm-up"
        >
          {label}
        </button>
        <div className="min-w-0 flex-1">
          {set.isWarmup ? (
            <p className="truncate text-xs text-secondary">Warm-up · not counted in volume</p>
          ) : previous === undefined ? (
            <p className="text-xs text-subtle">
              <span className="font-medium uppercase tracking-[0.1em]">Last time</span> …
            </p>
          ) : previous ? (
            canUseLast ? (
              <button
                type="button"
                onClick={() =>
                  previousSet &&
                  onChange({
                    reps: previousSet.reps,
                    ...(showLoad ? { weightKg: loadableInLb(previousSet.weightKg, units, weightStep) } : {}),
                  })
                }
                className="group -my-1 flex min-h-11 max-w-full flex-col items-start justify-center gap-0.5 rounded-lg px-1 text-left text-xs hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span className="font-medium uppercase tracking-[0.1em] text-subtle">Last time</span>
                <span className="flex flex-wrap items-baseline gap-x-1.5">
                  <span className="tabular font-semibold text-foreground">
                    <span aria-hidden="true">{previousShown}</span>
                    <span className="sr-only">{previous}</span>
                  </span>
                  <span className="font-semibold text-foreground underline decoration-accent decoration-2 underline-offset-2">
                    Use
                  </span>
                </span>
                <span className="sr-only">
                  {" "}
                  for {setName} of {exerciseName}
                </span>
              </button>
            ) : (
              <p className="flex min-w-0 flex-col gap-0.5 text-xs">
                <span className="font-medium uppercase tracking-[0.1em] text-subtle">Last time</span>
                <span className="tabular font-semibold text-foreground">
                  <span aria-hidden="true">{previousShown}</span>
                  <span className="sr-only">{previous}</span>
                </span>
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

      <div className="flex flex-col gap-2">
        <div className={cn("grid gap-2", showLoad && "sm:grid-cols-2")}>
          {showLoad ? (
            <div className="flex flex-col gap-1">
              <Stepper
                label={`Weight${perDumbbell ? " per dumbbell" : ""}, ${exerciseName} ${setName}`}
                hideLabel
                size="lg"
                value={set.weightKg === null ? null : fromKg(set.weightKg, units)}
                onValueChange={(v) =>
                  onChange({ weightKg: v === null ? null : weightToKg(v, units, set.weightKg) })
                }
                step={weightStep}
                emptyStart={weightStart}
                precision={1}
                min={0}
                max={units === "imperial" ? 2000 : 900}
                unit={weightUnit}
                placeholder="Weight"
              />
              {perDumbbell ? (
                // The field's label already says it for screen readers.
                <p className="px-1 text-xs font-medium text-muted" aria-hidden="true">
                  Per dumbbell
                </p>
              ) : null}
            </div>
          ) : null}
          <Stepper
            label={`${MEASURES[repsUnit].label}, ${exerciseName} ${setName}`}
            hideLabel
            size="lg"
            value={set.reps}
            onValueChange={(v) => onChange({ reps: v })}
            step={1}
            min={0}
            max={MEASURES[repsUnit].logMax}
            unit={MEASURES[repsUnit].unit}
            placeholder={MEASURES[repsUnit].placeholder}
          />
        </div>
        {showLoad && plates ? (
          <PlateLine
            weight={set.weightKg === null ? null : fromKg(set.weightKg, units)}
            units={units}
            exerciseName={exerciseName}
            onUseWeight={(w) => onChange({ weightKg: toKg(w, units) })}
          />
        ) : null}
        <button
          type="button"
          onClick={onToggleComplete}
          disabled={!canComplete && !set.completed}
          aria-pressed={set.completed}
          aria-label={toggleLabel}
          className={cn(
            // One wide, tall target under the numbers.
            "inline-flex h-14 w-full items-center justify-center gap-2 rounded-lg border-2 font-display text-xl font-bold uppercase",
            "transition-[background-color,border-color,box-shadow,transform] duration-150 active:scale-95",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-40",
            set.completed
              ? "border-success bg-success text-background"
              : active
                ? "border-accent bg-accent text-accent-foreground hover:bg-accent-hover"
                : "border-border-strong bg-background/40 text-muted hover:border-accent/60 hover:text-foreground",
          )}
        >
          {/* Remounts on toggle so the check pops in; global CSS turns animations off under reduced motion. */}
          <Check
            key={set.completed ? "done" : "todo"}
            className={cn("size-6", set.completed && "animate-pop")}
            strokeWidth={3}
            aria-hidden="true"
          />
          <span aria-hidden="true">{set.completed ? "Done" : `Log ${setName}`}</span>
        </button>
      </div>

      {noWeight ? (
        <p role="status" className="mt-2 flex items-center gap-1.5 text-xs text-warning">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
          No weight logged for {setName}. Enter it above if you used one.
        </p>
      ) : null}

      {rirPicker}
    </li>
  );
});
