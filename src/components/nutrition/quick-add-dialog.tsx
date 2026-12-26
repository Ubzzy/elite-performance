"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldError, FieldHint, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Segmented } from "@/components/ui/segmented";
import { macroCaloriesCheck } from "@/lib/domain/nutrition";
import { MEAL_SLOT_LABEL, MEAL_SLOTS } from "@/lib/nutrition-ui/entries";
import type { Macros, MealSlot } from "@/lib/types";

export interface QuickAddValues extends Macros {
  name: string;
  meal: MealSlot;
}

/** "estimate" = rough quick add; "label" = numbers copied from a Nutrition Facts table. */
export type QuickAddMode = "estimate" | "label";

export interface QuickAddDialogProps {
  open: boolean;
  /** Defaults to "estimate". */
  mode?: QuickAddMode;
  onOpenChange: (open: boolean) => void;
  defaultSlot: MealSlot;
  onSubmit: (values: QuickAddValues) => Promise<void>;
}

type Field = "calories" | "proteinG" | "carbsG" | "fatG" | "fiberG";
const EMPTY: Record<Field, string> = { calories: "", proteinG: "", carbsG: "", fatG: "", fiberG: "" };
const LIMIT: Record<Field, number> = { calories: 5000, proteinG: 400, carbsG: 800, fatG: 400, fiberG: 150 };

function parse(raw: string): number | null {
  const t = raw.trim().replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : Number.NaN;
}

const COPY: Record<QuickAddMode, { title: string; description: string; namePlaceholder: string }> = {
  estimate: {
    title: "Quick add",
    description: "A rough estimate is fine. It will be marked as an estimate.",
    namePlaceholder: "e.g. Chicken wrap",
  },
  label: {
    title: "From a label",
    description:
      "Copy the numbers from the Nutrition Facts table for the amount you ate (multiply by servings). It will be marked as from a label.",
    namePlaceholder: "e.g. Protein bar",
  },
};

/**
 * Logging without the food database: calories and protein are required;
 * everything else is optional. In "estimate" mode entries are marked as
 * estimates; in "label" mode as copied from a food label.
 */
export function QuickAddDialog(props: QuickAddDialogProps) {
  const copy = COPY[props.mode ?? "estimate"];
  // Remount the form each time the dialog opens so it starts clean.
  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={copy.title}
      description={copy.description}
    >
      {props.open ? <QuickAddForm {...props} /> : null}
    </Dialog>
  );
}

function QuickAddForm({ onOpenChange, defaultSlot, onSubmit, mode = "estimate" }: QuickAddDialogProps) {
  const id = React.useId();
  const [name, setName] = React.useState("");
  const [meal, setMeal] = React.useState<MealSlot>(defaultSlot);
  const [values, setValues] = React.useState(EMPTY);
  const [errors, setErrors] = React.useState<Partial<Record<Field, string>>>({});
  const [saving, setSaving] = React.useState(false);

  const parsed = Object.fromEntries(
    (Object.keys(values) as Field[]).map((k) => [k, parse(values[k])]),
  ) as Record<Field, number | null>;

  const check =
    parsed.calories && parsed.carbsG != null && parsed.fatG != null && parsed.proteinG != null
      ? macroCaloriesCheck({
          calories: parsed.calories,
          proteinG: parsed.proteinG,
          carbsG: parsed.carbsG,
          fatG: parsed.fatG,
          fiberG: parsed.fiberG ?? 0,
        })
      : null;

  function validate(): boolean {
    const next: Partial<Record<Field, string>> = {};
    for (const k of Object.keys(values) as Field[]) {
      const v = parsed[k];
      const required = k === "calories" || k === "proteinG";
      if (v == null) {
        if (required) next[k] = "Required.";
      } else if (Number.isNaN(v) || v < 0) next[k] = "Enter a number of 0 or more.";
      else if (v > LIMIT[k]) next[k] = "That looks too high for one entry.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setSaving(true);
    try {
      await onSubmit({
        name,
        meal,
        calories: parsed.calories ?? 0,
        proteinG: parsed.proteinG ?? 0,
        carbsG: parsed.carbsG ?? 0,
        fatG: parsed.fatG ?? 0,
        fiberG: parsed.fiberG ?? 0,
      });
      onOpenChange(false);
    } catch {
      // The caller shows the error toast; keep the form so nothing is lost.
    } finally {
      setSaving(false);
    }
  }

  const field = (k: Field, label: string, unit: string, required: boolean) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-${k}`} optional={!required}>
        {label} <span className="font-normal text-subtle">({unit})</span>
      </Label>
      <Input
        id={`${id}-${k}`}
        inputMode="decimal"
        autoComplete="off"
        value={values[k]}
        onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))}
        aria-invalid={errors[k] ? true : undefined}
        aria-describedby={errors[k] ? `${id}-${k}-err` : undefined}
        aria-required={required || undefined}
        data-autofocus={k === "calories" ? true : undefined}
      />
      <FieldError id={`${id}-${k}-err`}>{errors[k]}</FieldError>
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        {field("calories", "Calories", "kcal", true)}
        {field("proteinG", "Protein", "g", true)}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {field("carbsG", "Carbs", "g", false)}
        {field("fatG", "Fat", "g", false)}
        {field("fiberG", "Fibre", "g", false)}
      </div>
      {check && !check.consistent ? (
        <FieldHint>
          Heads up: those macros add up to about {check.computedCalories} kcal.{" "}
          {mode === "label"
            ? "Labels round their numbers, so a small gap is normal; check for a typo if it's large."
            : "That's fine for an estimate; adjust if it was a typo."}
        </FieldHint>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-name`} optional>
          Name
        </Label>
        <Input
          id={`${id}-name`}
          value={name}
          maxLength={120}
          placeholder={COPY[mode].namePlaceholder}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium" aria-hidden="true">
          Meal
        </span>
        <Segmented
          label="Meal"
          block
          size="md"
          value={meal}
          onValueChange={setMeal}
          options={MEAL_SLOTS.map((s) => ({ value: s, label: MEAL_SLOT_LABEL[s] }))}
        />
      </div>
      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          Add entry
        </Button>
      </div>
    </form>
  );
}
