"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldError, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CalculatedTargets } from "@/lib/domain/nutrition";
import { fromMl, unitLabels } from "@/lib/domain/units";
import {
  hasOverrides,
  parseTargetsForm,
  TARGET_FIELDS,
  type TargetField,
  type TargetsFormValues,
} from "@/lib/nutrition-ui/targets-form";
import type { NutritionOverrides, UnitSystem } from "@/lib/types";

export interface TargetsEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  calculated: CalculatedTargets;
  overrides: NutritionOverrides;
  units: UnitSystem;
  onSave: (overrides: NutritionOverrides) => Promise<void>;
}

export function TargetsEditorDialog(props: TargetsEditorDialogProps) {
  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title="Adjust targets"
      description="Leave a field empty to use the calculated estimate shown as the placeholder."
    >
      {props.open ? <TargetsForm {...props} /> : null}
    </Dialog>
  );
}

function initialValues(o: NutritionOverrides, units: UnitSystem): TargetsFormValues {
  const out = {} as TargetsFormValues;
  for (const f of TARGET_FIELDS) {
    const v = o[f];
    out[f] = typeof v === "number" ? String(f === "waterMl" ? fromMl(v, units) : v) : "";
  }
  return out;
}

function TargetsForm({ onOpenChange, calculated, overrides, units, onSave }: TargetsEditorDialogProps) {
  const id = React.useId();
  const [values, setValues] = React.useState(() => initialValues(overrides, units));
  const [errors, setErrors] = React.useState<Partial<Record<TargetField, string>>>({});
  const [saving, setSaving] = React.useState<"save" | "reset" | null>(null);

  const meta: Record<TargetField, { label: string; unit: string; placeholder: number }> = {
    calories: { label: "Calories", unit: "kcal", placeholder: calculated.calories },
    proteinG: { label: "Protein", unit: "g", placeholder: calculated.proteinG },
    carbsG: { label: "Carbohydrate", unit: "g", placeholder: calculated.carbsG },
    fatG: { label: "Fat", unit: "g", placeholder: calculated.fatG },
    fiberG: { label: "Fibre", unit: "g", placeholder: calculated.fiberG },
    waterMl: {
      label: "Water",
      unit: unitLabels(units).volume,
      placeholder: fromMl(calculated.waterMl, units),
    },
  };

  async function save(next: NutritionOverrides, which: "save" | "reset") {
    setSaving(which);
    try {
      await onSave(next);
      onOpenChange(false);
    } catch {
      // Caller reports the error.
    } finally {
      setSaving(null);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseTargetsForm(values, units);
    setErrors(parsed.errors);
    if (Object.keys(parsed.errors).length > 0) return;
    void save(parsed.overrides, "save");
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        {TARGET_FIELDS.map((f) => (
          <div key={f} className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-${f}`}>
              {meta[f].label} <span className="font-normal text-subtle">({meta[f].unit})</span>
            </Label>
            <Input
              id={`${id}-${f}`}
              inputMode="decimal"
              autoComplete="off"
              placeholder={String(meta[f].placeholder)}
              value={values[f]}
              onChange={(e) => setValues((v) => ({ ...v, [f]: e.target.value }))}
              aria-invalid={errors[f] ? true : undefined}
              aria-describedby={errors[f] ? `${id}-${f}-err` : undefined}
            />
            <FieldError id={`${id}-${f}-err`}>{errors[f]}</FieldError>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">
        If you change calories but not carbs or fibre, those are recalculated to fit. Targets remain
        estimates; adjust them gradually based on how your weight and training respond.
      </p>
      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
        <Button
          variant="ghost"
          onClick={() => void save({}, "reset")}
          loading={saving === "reset"}
          disabled={saving !== null || !hasOverrides(overrides)}
        >
          Reset to calculated
        </Button>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={saving === "save"} disabled={saving !== null}>
            Save targets
          </Button>
        </div>
      </div>
    </form>
  );
}
