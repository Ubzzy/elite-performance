/**
 * Pure helpers for building and grouping food entries, so the nutrition UI
 * stays thin. Nothing here talks to the store.
 */
import type { FoodEntry, FoodSource, Macros, MealSlot, SavedMeal } from "@/lib/types";

export const MEAL_SLOTS: readonly MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];

export const MEAL_SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snacks",
};

/** A sensible default slot for "now" so quick-add needs no extra tap. */
export function defaultSlotForTime(date: Date): MealSlot {
  const minutes = date.getHours() * 60 + date.getMinutes();
  if (minutes < 10 * 60 + 30) return "breakfast";
  if (minutes < 15 * 60) return "lunch";
  if (minutes < 17 * 60) return "snack";
  if (minutes < 21 * 60 + 30) return "dinner";
  return "snack";
}

/** Entries per slot, each slot oldest-first by createdAt. Every slot key is present. */
export function groupBySlot(entries: readonly FoodEntry[]): Record<MealSlot, FoodEntry[]> {
  const out: Record<MealSlot, FoodEntry[]> = { breakfast: [], lunch: [], dinner: [], snack: [] };
  for (const e of entries) (out[e.meal] ?? out.snack).push(e);
  for (const slot of MEAL_SLOTS) out[slot].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return out;
}

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Clean macros: non-finite or negative values become 0, rounded to 0.1. */
export function cleanMacros(m: Partial<Macros>): Macros {
  return {
    calories: Math.round(num(m.calories)),
    proteinG: r1(num(m.proteinG)),
    carbsG: r1(num(m.carbsG)),
    fatG: r1(num(m.fatG)),
    fiberG: r1(num(m.fiberG)),
  };
}

export interface EntryContext {
  id: string;
  userId: string;
  eatenOn: string;
  meal: MealSlot;
  createdAt: string;
}

export function buildEntry(
  ctx: EntryContext,
  data: Partial<Macros> & {
    name?: string;
    isEstimate: boolean;
    savedMealId?: string | null;
    source?: FoodSource | null;
    foodRef?: string | null;
    portionGrams?: number | null;
  },
): FoodEntry {
  // Without an explicit source: a rough quick-add is an estimate, anything else
  // was entered by the user without saying where the numbers came from.
  const source: FoodSource = data.source ?? (data.isEstimate ? "estimate" : "user");
  const name = data.name?.trim();
  return {
    ...cleanMacros(data),
    id: ctx.id,
    userId: ctx.userId,
    eatenOn: ctx.eatenOn,
    meal: ctx.meal,
    createdAt: ctx.createdAt,
    name: name ? name.slice(0, 120) : "Quick add",
    savedMealId: data.savedMealId ?? null,
    isEstimate: data.isEstimate,
    source,
    foodRef: source === "database" ? (data.foodRef ?? null) : null,
    portionGrams: source === "database" ? (data.portionGrams ?? null) : null,
  };
}

/** A saved meal is treated as measured/labelled by the user, so not an estimate. */
export function entryFromSavedMeal(ctx: EntryContext, meal: SavedMeal): FoodEntry {
  return buildEntry(ctx, { ...meal, savedMealId: meal.id, isEstimate: false });
}

export function savedMealFromEntry(entry: FoodEntry, id: string): SavedMeal {
  return { ...cleanMacros(entry), id, userId: entry.userId, name: entry.name };
}

/**
 * Copies of entries for another day, with fresh ids. When `slot` is given
 * only that slot is copied. Estimate flags and saved-meal links are kept.
 */
export function copyEntries(
  source: readonly FoodEntry[],
  opts: { toDate: string; slot?: MealSlot; newId: () => string; now: string },
): FoodEntry[] {
  return source
    .filter((e) => !opts.slot || e.meal === opts.slot)
    .map((e, i) => ({
      ...e,
      id: opts.newId(),
      eatenOn: opts.toDate,
      // Keep relative order within the copied set.
      createdAt: new Date(Date.parse(opts.now) + i).toISOString(),
    }));
}

/** Calories rounded for display, e.g. 512.4 → "512". */
export function kcal(n: number): string {
  return Math.round(n).toLocaleString();
}

/** Grams for display: whole numbers, one decimal under 10 g. */
export function grams(n: number): string {
  const v = Math.abs(n) < 10 ? Math.round(n * 10) / 10 : Math.round(n);
  return `${v}`;
}
