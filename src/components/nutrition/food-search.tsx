"use client";

import { Database, Search, X } from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldHint, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Stepper } from "@/components/ui/stepper";
import {
  defaultPortion,
  macrosForPortion,
  searchFoods,
  type Food,
  type FoodDatabase,
} from "@/lib/domain/nutrition/foods";
import { grams, kcal, MEAL_SLOT_LABEL, MEAL_SLOTS } from "@/lib/nutrition-ui/entries";
import {
  gramsForChoice,
  GRAMS_PORTION,
  missingNutrientsText,
  PROVENANCE_HINT,
  PROVENANCE_LABEL,
  type PortionChoice,
} from "@/lib/nutrition-ui/food-log";
import type { MealSlot } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface FoodSearchAdd {
  food: Food;
  grams: number;
  meal: MealSlot;
}

export interface FoodSearchProps {
  /** undefined while loading. */
  db: FoodDatabase | null | undefined;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  defaultSlot: MealSlot;
  onAdd: (values: FoodSearchAdd) => Promise<void>;
}

const RESULT_LIMIT = 8;

/** Shows a nutrient value, or a dash when the source does not report it. */
const show = (v: number | null, fmt: (n: number) => string) => (v == null ? "–" : fmt(v));

/** Small badge marking values as verified data from the food database. */
export function DatabaseBadge() {
  return (
    <Badge variant="secondary" title={PROVENANCE_HINT.database}>
      <Database aria-hidden="true" />
      {PROVENANCE_LABEL.database}
    </Badge>
  );
}

/**
 * Search the bundled food database and add a portion, without leaving the
 * logging card. Search runs in the browser on the lazily loaded dataset.
 */
export function FoodSearch({ db, loading, error, onRetry, defaultSlot, onAdd }: FoodSearchProps) {
  const id = React.useId();
  const [query, setQuery] = React.useState("");
  const [selected, setSelected] = React.useState<Food | null>(null);

  const foods = db?.foods;
  const results = React.useMemo(
    () => (foods && query.trim() ? searchFoods(query, { foods, limit: RESULT_LIMIT }) : []),
    [foods, query],
  );

  const unavailable = !!db && db.foods.length === 0;

  if (selected) {
    return (
      <PortionPicker
        key={selected.id}
        food={selected}
        defaultSlot={defaultSlot}
        onCancel={() => setSelected(null)}
        onAdd={async (v) => {
          await onAdd(v);
          setSelected(null);
          setQuery("");
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={`${id}-q`}>Search foods</Label>
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
        />
        <Input
          id={`${id}-q`}
          type="search"
          autoComplete="off"
          className="pl-9"
          placeholder={unavailable ? "Food database not available yet" : "e.g. oats, chicken breast, banana"}
          value={query}
          disabled={unavailable || error}
          onChange={(e) => setQuery(e.target.value)}
          aria-describedby={`${id}-status`}
          aria-controls={
            results.length > 0 && !(loading && !db && query.trim()) ? `${id}-results` : undefined
          }
        />
      </div>

      <div id={`${id}-status`} aria-live="polite" className="text-xs text-muted">
        {error ? (
          <span className="text-danger">
            Couldn&apos;t load the food database.{" "}
            <button type="button" className="inline-flex min-h-11 items-center underline" onClick={onRetry}>
              Retry
            </button>
          </span>
        ) : unavailable ? (
          "The food database isn't available yet. Use Quick add for an estimate, or From a label to copy a Nutrition Facts table."
        ) : query.trim() && db ? (
          results.length === 0 ? (
            "No matching foods. Try a simpler word, or use Quick add."
          ) : (
            `${results.length === RESULT_LIMIT ? "Top " : ""}${results.length} ${results.length === 1 ? "match" : "matches"}`
          )
        ) : null}
      </div>

      {loading && !db && query.trim() ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <span className="sr-only">Loading foods</span>
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : results.length > 0 ? (
        <ul id={`${id}-results`} aria-label="Food search results" className="flex flex-col gap-1">
          {results.map(({ food }) => {
            const portion = defaultPortion(food);
            const m = macrosForPortion(food, portion.grams);
            return (
              <li key={food.id}>
                <button
                  type="button"
                  onClick={() => setSelected(food)}
                  className={cn(
                    "flex min-h-12 w-full items-center gap-3 rounded-lg border border-transparent bg-surface-2/60 px-3 py-2 text-left",
                    "transition-colors hover:border-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{food.name}</span>
                    <span className="tabular block text-xs text-muted">
                      {show(m.values.calories, kcal)} kcal ·{" "}
                      <span className="font-semibold text-secondary">
                        {show(m.values.proteinG, grams)} g protein
                      </span>{" "}
                      · per {portion.label}
                      {portion.label === "100 g" ? "" : ` (${grams(portion.grams)} g)`}
                    </span>
                  </span>
                  <DatabaseBadge />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

export interface PortionPickerProps {
  food: Food;
  defaultSlot: MealSlot;
  onCancel: () => void;
  onAdd: (values: FoodSearchAdd) => Promise<void>;
}

export function PortionPicker({ food, defaultSlot, onCancel, onAdd }: PortionPickerProps) {
  const id = React.useId();
  const [choice, setChoice] = React.useState<PortionChoice>({ portion: "0", quantity: 1 });
  const [meal, setMeal] = React.useState<MealSlot>(defaultSlot);
  const [saving, setSaving] = React.useState(false);

  const inGrams = choice.portion === GRAMS_PORTION;
  const g = gramsForChoice(food, choice);
  const m = macrosForPortion(food, g);

  function changePortion(next: string) {
    // Switching to grams keeps the current weight so the preview doesn't jump.
    if (next === GRAMS_PORTION) setChoice({ portion: next, quantity: g > 0 ? g : 100 });
    else setChoice({ portion: next, quantity: inGrams ? 1 : choice.quantity });
  }

  async function add() {
    if (g <= 0) return;
    setSaving(true);
    try {
      await onAdd({ food, grams: g, meal });
    } catch {
      // The caller shows the error toast; keep the picker so nothing is lost.
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-4 rounded-xl border border-accent/30 bg-surface-2/40 p-4"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 id={`${id}-title`} className="text-sm font-semibold text-foreground">
            {food.name}
          </h3>
          <div className="mt-1">
            <DatabaseBadge />
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onCancel}
          aria-label="Back to search"
          title="Back to search"
        >
          <X aria-hidden="true" />
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-portion`}>Portion</Label>
          <Select id={`${id}-portion`} value={choice.portion} onChange={(e) => changePortion(e.target.value)}>
            {food.portions.map((p, i) => (
              <option key={`${p.label}-${i}`} value={String(i)}>
                {p.label === "100 g" ? "100 g" : `${p.label} (${grams(p.grams)} g)`}
              </option>
            ))}
            <option value={GRAMS_PORTION}>Grams</option>
          </Select>
        </div>
        <Stepper
          key={inGrams ? "grams" : "qty"}
          label={inGrams ? "Grams" : "Quantity"}
          value={choice.quantity}
          onValueChange={(q) => setChoice((c) => ({ ...c, quantity: q }))}
          step={inGrams ? 10 : 0.5}
          precision={inGrams ? 1 : 2}
          min={0}
          max={inGrams ? 2000 : 50}
          unit={inGrams ? "g" : undefined}
          size="md"
        />
      </div>

      <div aria-live="polite" className="rounded-lg bg-surface-2 px-3 py-2">
        <p className="tabular text-sm text-foreground">
          <span className="font-semibold">{grams(g)} g</span> · {show(m.values.calories, kcal)} kcal · P{" "}
          {show(m.values.proteinG, grams)} · C {show(m.values.carbsG, grams)} · F {show(m.values.fatG, grams)}{" "}
          · Fibre {show(m.values.fiberG, grams)}
        </p>
        {m.incomplete ? (
          <FieldHint>
            The source doesn&apos;t list {missingNutrientsText(m.missing)} for this food, so it counts as 0 in
            your totals.
          </FieldHint>
        ) : null}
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

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={() => void add()} loading={saving} disabled={g <= 0}>
          Add
        </Button>
      </div>
    </section>
  );
}
