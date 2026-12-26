/**
 * Pure helpers for logging foods from the database and for showing where an
 * entry's numbers came from. Nothing here talks to the store.
 */
import {
  macrosForPortion,
  type Food,
  type FoodPortion,
  type PortionMacros,
} from "@/lib/domain/nutrition/foods";
import type { FoodEntry, FoodSource, Macros } from "@/lib/types";

export const PROVENANCE_LABEL: Record<FoodSource, string> = {
  database: "Database",
  label: "Label",
  estimate: "Estimate",
  user: "User",
};

export const PROVENANCE_HINT: Record<FoodSource, string> = {
  database: "Calculated from the food database and the portion you chose",
  label: "Copied from a food label",
  estimate: "A rough estimate",
  user: "Entered by you",
};

/** Where an entry's numbers came from. Older entries without `source` fall back to isEstimate. */
export function provenanceOf(entry: Pick<FoodEntry, "source" | "isEstimate">): FoodSource {
  return entry.source ?? (entry.isEstimate ? "estimate" : "user");
}

/** Sentinel portion value meaning "enter grams directly". */
export const GRAMS_PORTION = "__grams__";

export interface PortionChoice {
  /** Index into food.portions as a string, or GRAMS_PORTION. */
  portion: string;
  /** Number of portions, or grams when portion is GRAMS_PORTION. */
  quantity: number | null;
}

/** Grams for a portion choice; 0 when the quantity is missing or invalid. Rounded to 0.1 g. */
export function gramsForChoice(food: Food, choice: PortionChoice): number {
  const q = choice.quantity;
  if (q == null || !Number.isFinite(q) || q <= 0) return 0;
  if (choice.portion === GRAMS_PORTION) return Math.round(q * 10) / 10;
  const p: FoodPortion | undefined = food.portions[Number(choice.portion)];
  return p ? Math.round(p.grams * q * 10) / 10 : 0;
}

export type DatabaseEntryData = Macros & {
  name: string;
  isEstimate: false;
  source: "database";
  foodRef: string;
  portionGrams: number;
};

/** The values buildEntry needs for a database food. Missing nutrients count as 0. */
export function databaseEntryData(
  food: Food,
  grams: number,
): { data: DatabaseEntryData; macros: PortionMacros } {
  const macros = macrosForPortion(food, grams);
  return {
    macros,
    data: {
      ...macros.totals,
      name: food.name.slice(0, 120),
      isEstimate: false,
      source: "database",
      foodRef: food.id,
      portionGrams: macros.grams,
    },
  };
}

const NUTRIENT_LABEL: Record<keyof Macros, string> = {
  calories: "calories",
  proteinG: "protein",
  carbsG: "carbs",
  fatG: "fat",
  fiberG: "fibre",
};

/** "fibre" / "carbs and fibre" for an incomplete-data note. */
export function missingNutrientsText(keys: readonly (keyof Macros)[]): string {
  const names = keys.map((k) => NUTRIENT_LABEL[k]);
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
