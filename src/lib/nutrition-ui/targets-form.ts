/** Parsing for the nutrition targets editor. */
import { toMl } from "@/lib/domain/units";
import type { NutritionOverrides, UnitSystem } from "@/lib/types";

export const TARGET_FIELDS = ["calories", "proteinG", "carbsG", "fatG", "fiberG", "waterMl"] as const;
export type TargetField = (typeof TARGET_FIELDS)[number];
export type TargetsFormValues = Record<TargetField, string>;

/** Upper bounds that catch typos without being prescriptive. */
export const TARGET_LIMITS: Record<TargetField, number> = {
  calories: 10000,
  proteinG: 600,
  carbsG: 1500,
  fatG: 500,
  fiberG: 150,
  waterMl: 10000,
};

export interface ParsedTargets {
  overrides: NutritionOverrides;
  errors: Partial<Record<TargetField, string>>;
}

/**
 * Empty fields mean "use the calculated value". Water is entered in the
 * user's units and stored in ml.
 */
export function parseTargetsForm(values: TargetsFormValues, units: UnitSystem): ParsedTargets {
  const overrides: NutritionOverrides = {};
  const errors: ParsedTargets["errors"] = {};
  for (const field of TARGET_FIELDS) {
    const raw = values[field].trim().replace(",", ".");
    if (raw === "") continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) {
      errors[field] = "Enter a number of 0 or more, or leave it empty.";
      continue;
    }
    const value = field === "waterMl" ? toMl(n, units) : Math.round(n);
    if (value > TARGET_LIMITS[field]) {
      errors[field] = "That looks too high. Please check the number.";
      continue;
    }
    overrides[field] = value;
  }
  return { overrides, errors };
}

export function hasOverrides(o: NutritionOverrides | null | undefined): boolean {
  return !!o && TARGET_FIELDS.some((f) => typeof o[f] === "number");
}
