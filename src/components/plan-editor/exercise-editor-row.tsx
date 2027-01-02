"use client";

import { ArrowDown, ArrowLeftRight, ArrowUp, Trash2 } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Stepper } from "@/components/ui/stepper";
import { getExercise, measureInfo, perSideSuffix } from "@/lib/domain/training";
import { muscleLabel } from "@/lib/training/labels";
import { PLAN_EDIT_LIMITS, type PrescriptionErrors, type PrescriptionPatch } from "@/lib/training/plan-edits";
import { tracksEffort } from "@/lib/training/workout";
import type { PlannedExercise } from "@/lib/types";

export function moveButtonId(dayKey: string, index: number, direction: "up" | "down"): string {
  return `plan-edit-${dayKey}-${index}-${direction}`;
}

export interface ExerciseEditorRowProps {
  dayKey: string;
  index: number;
  count: number;
  planned: PlannedExercise;
  errors?: PrescriptionErrors;
  onMove: (index: number, direction: -1 | 1) => void;
  onSwap: (index: number) => void;
  onRemove: (index: number) => void;
  onChange: (index: number, patch: PrescriptionPatch) => void;
}

function Field({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span aria-hidden="true" className="text-xs font-medium text-muted">
        {caption}
      </span>
      {children}
    </div>
  );
}

export function ExerciseEditorRow({
  dayKey,
  index,
  count,
  planned,
  errors,
  onMove,
  onSwap,
  onRemove,
  onChange,
}: ExerciseEditorRowProps) {
  const exercise = getExercise(planned.exerciseId);
  const name = exercise?.name ?? planned.exerciseId;
  const measure = measureInfo(exercise);
  const unit = `${measure.word}${perSideSuffix(exercise)}`;
  const repMax = measure.planMax;
  const effort = tracksEffort(exercise);
  const { sets, reps, rir, rest } = PLAN_EDIT_LIMITS;
  const allowsNoRest = exercise?.kind === "conditioning";
  const errorList = errors ? Object.values(errors).filter(Boolean) : [];
  const errorId = `${moveButtonId(dayKey, index, "up")}-errors`;
  const headingId = `${moveButtonId(dayKey, index, "up")}-name`;

  return (
    <li
      aria-labelledby={headingId}
      className="rounded-xl border border-transparent bg-surface-2/40 p-3 sm:p-4"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="tabular mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-surface-3 text-xs font-semibold text-muted"
        >
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <h4 id={headingId} className="font-semibold leading-tight text-foreground">
            <span className="sr-only">
              Exercise {index + 1} of {count}:{" "}
            </span>
            {name}
          </h4>
          <p className="mt-0.5 text-xs text-subtle">
            {exercise ? exercise.primaryMuscles.map(muscleLabel).join(", ") : "Unknown exercise"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            id={moveButtonId(dayKey, index, "up")}
            variant="ghost"
            size="icon"
            onClick={() => onMove(index, -1)}
            disabled={index === 0}
            aria-label={`Move ${name} up`}
          >
            <ArrowUp aria-hidden="true" />
          </Button>
          <Button
            id={moveButtonId(dayKey, index, "down")}
            variant="ghost"
            size="icon"
            onClick={() => onMove(index, 1)}
            disabled={index === count - 1}
            aria-label={`Move ${name} down`}
          >
            <ArrowDown aria-hidden="true" />
          </Button>
        </div>
      </div>

      {planned.note ? <p className="mt-2 text-xs leading-relaxed text-muted">{planned.note}</p> : null}

      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-3 xl:grid-cols-5">
        <Field caption="Sets">
          <Stepper
            size="md"
            hideLabel
            label={`Sets for ${name}`}
            value={planned.sets}
            min={sets.min}
            max={sets.max}
            onValueChange={(v) => v !== null && onChange(index, { sets: v })}
          />
        </Field>
        <Field caption={`Min ${measure.word}`}>
          <Stepper
            size="md"
            hideLabel
            label={`Minimum ${unit} for ${name}`}
            value={planned.repMin}
            min={reps.min}
            max={repMax}
            onValueChange={(v) =>
              v !== null && onChange(index, v > planned.repMax ? { repMin: v, repMax: v } : { repMin: v })
            }
          />
        </Field>
        <Field caption={`Max ${measure.word}`}>
          <Stepper
            size="md"
            hideLabel
            label={`Maximum ${unit} for ${name}`}
            value={planned.repMax}
            min={reps.min}
            max={repMax}
            onValueChange={(v) =>
              v !== null && onChange(index, v < planned.repMin ? { repMin: v, repMax: v } : { repMax: v })
            }
          />
        </Field>
        {effort ? (
          <Field caption="Target RIR">
            <Stepper
              size="md"
              hideLabel
              label={`Target reps in reserve for ${name}`}
              value={planned.targetRir}
              min={rir.min}
              max={rir.max}
              onValueChange={(v) => v !== null && onChange(index, { targetRir: v })}
            />
          </Field>
        ) : null}
        <Field caption="Rest (sec)">
          <Stepper
            size="md"
            hideLabel
            label={`Rest seconds for ${name}`}
            unit="s"
            value={planned.restSeconds}
            step={15}
            min={allowsNoRest ? 0 : rest.min}
            max={rest.max}
            onValueChange={(v) => {
              if (v === null) return;
              // Below the minimum only "no rest" makes sense (conditioning).
              const next =
                allowsNoRest && v > 0 && v < rest.min ? (v > planned.restSeconds ? rest.min : 0) : v;
              onChange(index, { restSeconds: next });
            }}
          />
        </Field>
      </div>

      {errorList.length > 0 ? (
        <ul id={errorId} role="alert" className="mt-2 flex flex-col gap-0.5 text-sm text-danger">
          {errorList.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="secondary" size="md" onClick={() => onSwap(index)} aria-label={`Swap ${name}`}>
          <ArrowLeftRight aria-hidden="true" />
          Swap
        </Button>
        <Button
          variant="ghost"
          size="md"
          onClick={() => onRemove(index)}
          aria-label={`Remove ${name}`}
          className="text-danger hover:text-danger"
        >
          <Trash2 aria-hidden="true" />
          Remove
        </Button>
      </div>
    </li>
  );
}
