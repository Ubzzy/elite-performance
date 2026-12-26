/**
 * Daily nutrition targets: an evidence-informed starting estimate, never a
 * prescription. Every number here is shown to the user as an estimate they
 * can adjust (see `applyOverrides`).
 *
 * Method
 * - BMR: Mifflin–St Jeor (1990): 10·kg + 6.25·cm − 5·age + s, where s = +5
 *   (male), −161 (female), −78 (unspecified: the mean of the two constants).
 * - TDEE: BMR × activity factor (1.2 / 1.375 / 1.55 / 1.725).
 * - Goal adjustment of TDEE: fat_loss −20%, muscle_gain +10%,
 *   recomposition −5%, strength +5%, performance 0%, general_fitness 0%. Any deficit is floored at
 *   max(BMR, 1200 kcal); when the floor applies the effective adjustment is
 *   reported in `basis.adjustmentPct` and explained in `basis.notes`.
 * - Protein: 2.0 g/kg for fat_loss / recomposition, 1.8 g/kg for
 *   muscle_gain / strength / performance, 1.6 g/kg for general_fitness
 *   (all inside the commonly cited 1.6–2.2 g/kg range).
 * - Reference weight: protein, fat and water are computed per kg of a
 *   reference weight. It is the bodyweight, except when BMI is above 30, where
 *   the weight that corresponds to BMI 30 at the user's height is used, so
 *   g/kg targets don't scale with body fat. With no height, bodyweight is
 *   capped at 120 kg.
 * - Fat: the larger of 0.7 g/kg and 20% of calories.
 * - Carbohydrate: the remaining calories ÷ 4, never below 0.
 * - Fibre: 14 g per 1000 kcal. Water: ~35 ml/kg, rounded to 250 ml.
 * - Calories round to the nearest 10 kcal (up, when a floor applies); grams
 *   round to whole numbers.
 * - With weight, height or age missing, generic defaults are returned with
 *   `basis.method = "default"` (BMR reported as 0 = not calculated).
 */
import type {
  ActivityLevel,
  Goal,
  Macros,
  NutritionOverrides,
  NutritionTargets,
  Profile,
  Sex,
} from "@/lib/types";
import { roundTo } from "../units";

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very_active: 1.725,
};

/** Fractional change applied to TDEE per goal. */
export const GOAL_ADJUSTMENTS: Record<Goal, number> = {
  fat_loss: -0.2,
  muscle_gain: 0.1,
  recomposition: -0.05,
  // Strength: a small +5% surplus rather than maintenance. Heavy, low-rep
  // training progresses best when recovery isn't limited by an energy deficit,
  // and +5% is half the muscle-gain surplus, so fat gain stays slow. Users
  // who want to hold weight can override calories.
  strength: 0.05,
  performance: 0,
  general_fitness: 0,
};

/** Protein in grams per kg of reference weight. */
export const PROTEIN_G_PER_KG: Record<Goal, number> = {
  fat_loss: 2.0,
  recomposition: 2.0,
  muscle_gain: 1.8,
  strength: 1.8,
  performance: 1.8,
  general_fitness: 1.6,
};

export const MIN_CALORIES = 1200;
export const FAT_MIN_G_PER_KG = 0.7;
export const FAT_MIN_PCT_KCAL = 0.2;
export const FIBER_G_PER_1000_KCAL = 14;
export const WATER_ML_PER_KG = 35;
/** BMI above which protein/fat/water use a capped reference weight. */
export const REFERENCE_BMI_CAP = 30;
/** Reference-weight cap when height is unknown. */
export const REFERENCE_WEIGHT_CAP_NO_HEIGHT_KG = 120;
/** Generic fallbacks when the profile is incomplete. */
export const DEFAULT_TDEE = 2000;
export const DEFAULT_WEIGHT_KG = 70;

const SEX_CONSTANT: Record<Sex, number> = { male: 5, female: -161, unspecified: -78 };

export type TargetsInput = Pick<
  Profile,
  "sex" | "age" | "heightCm" | "weightKg" | "activityLevel" | "goal" | "bodyFatPct"
>;

/** NutritionTargets plus a plain-language explanation of how they were made. */
export interface CalculatedTargets extends NutritionTargets {
  basis: NutritionTargets["basis"] & {
    /** Weight (kg) that protein, fat and water were calculated from. */
    referenceWeightKg: number;
    /** True when the minimum-calorie floor raised the target. */
    floorApplied: boolean;
    /** Short sentences explaining defaults, floors and caps. Always shown as estimates. */
    notes: string[];
  };
}

const isPositive = (v: number | null | undefined): v is number =>
  typeof v === "number" && Number.isFinite(v) && v > 0;

/** Whole-number rounding that is safe against binary noise (0.7 × 45 = 31.4999…). */
const r0 = (n: number) => roundTo(n, 0);
const round10 = (n: number) => r0(n / 10) * 10;

/** Mifflin–St Jeor resting energy estimate in kcal/day (unrounded). */
export function calculateBmr(input: { sex: Sex; weightKg: number; heightCm: number; age: number }): number {
  const { sex, weightKg, heightCm, age } = input;
  return 10 * weightKg + 6.25 * heightCm - 5 * age + SEX_CONSTANT[sex];
}

function referenceWeight(weightKg: number, heightCm: number | null): number {
  if (isPositive(heightCm)) {
    const m = heightCm / 100;
    return Math.min(weightKg, REFERENCE_BMI_CAP * m * m);
  }
  return Math.min(weightKg, REFERENCE_WEIGHT_CAP_NO_HEIGHT_KG);
}

/** Split calories into protein / fat / carbs / fibre / water given a reference weight. */
function buildMacros(calories: number, goal: Goal, refKg: number) {
  const proteinG = r0(PROTEIN_G_PER_KG[goal] * refKg);
  const fatG = r0(Math.max(FAT_MIN_G_PER_KG * refKg, (FAT_MIN_PCT_KCAL * calories) / 9));
  const carbsG = Math.max(0, r0((calories - proteinG * 4 - fatG * 9) / 4));
  const fiberG = r0((FIBER_G_PER_1000_KCAL * calories) / 1000);
  const waterMl = r0((WATER_ML_PER_KG * refKg) / 250) * 250;
  return { proteinG, fatG, carbsG, fiberG, waterMl };
}

/**
 * Estimate daily targets from the profile. Never throws: an incomplete profile
 * yields generic defaults (`basis.method = "default"`).
 */
export function calculateTargets(profile: TargetsInput): CalculatedTargets {
  const { sex, age, heightCm, weightKg, activityLevel, goal } = profile;
  const adjustment = GOAL_ADJUSTMENTS[goal] ?? 0;
  const factor = ACTIVITY_FACTORS[activityLevel] ?? ACTIVITY_FACTORS.moderate;
  const notes: string[] = [];

  const complete = isPositive(weightKg) && isPositive(heightCm) && isPositive(age);

  let bmr = 0;
  let tdee: number;
  let refKg: number;
  if (complete) {
    bmr = calculateBmr({ sex, weightKg, heightCm, age });
    tdee = bmr * factor;
    refKg = referenceWeight(weightKg, heightCm);
    if (refKg < weightKg) {
      notes.push(
        `Protein, fat and water are based on a reference weight of ${r0(refKg)} kg rather than full bodyweight, which keeps per-kg targets realistic at higher body weights.`,
      );
    }
    if (age < 18) notes.push("These formulas are designed for adults; treat the numbers as a rough guide.");
  } else {
    tdee = DEFAULT_TDEE;
    refKg = isPositive(weightKg) ? referenceWeight(weightKg, null) : DEFAULT_WEIGHT_KG;
    notes.push(
      "Some profile details (age, height or weight) are missing, so these are generic starting values. Add them for a personal estimate.",
    );
  }

  let calories = round10(tdee * (1 + adjustment));
  let floorApplied = false;
  if (adjustment < 0) {
    const floor = Math.max(bmr, MIN_CALORIES);
    if (calories < floor) {
      calories = Math.ceil(floor / 10) * 10;
      floorApplied = true;
      notes.push(
        `The usual ${r0(-adjustment * 100)}% deficit would fall below a sensible minimum, so calories are set to ${calories} kcal instead.`,
      );
    }
  }

  const effectivePct = tdee > 0 ? r0((calories / tdee - 1) * 100) : 0;
  const macros = buildMacros(calories, goal, refKg);
  if (calories - macros.proteinG * 4 - macros.fatG * 9 < 0) {
    notes.push(
      "Protein and fat minimums use all available calories, so there is no room left for carbohydrates.",
    );
  }

  return {
    calories,
    ...macros,
    basis: {
      bmr: r0(bmr),
      tdee: r0(tdee),
      method: complete ? "mifflin_st_jeor" : "default",
      adjustmentPct: floorApplied ? effectivePct : r0(adjustment * 100),
      referenceWeightKg: roundTo(refKg, 1),
      floorApplied,
      notes,
    },
  };
}

const validOverride = (v: number | undefined): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;

/**
 * Apply user-set targets on top of calculated ones. Only finite, non-negative
 * values are applied (rounded to whole numbers). When calories are overridden
 * but carbs/fibre are not, carbs are recomputed as the remainder after protein
 * and fat (≥ 0) and fibre as 14 g per 1000 kcal, so the plan stays consistent.
 * `basis` is left as calculated.
 */
export function applyOverrides<T extends NutritionTargets>(
  targets: T,
  overrides: NutritionOverrides | null | undefined,
): T {
  if (!overrides) return targets;
  const out = { ...targets };
  const o = overrides;
  if (validOverride(o.calories)) out.calories = r0(o.calories);
  if (validOverride(o.proteinG)) out.proteinG = r0(o.proteinG);
  if (validOverride(o.fatG)) out.fatG = r0(o.fatG);
  if (validOverride(o.waterMl)) out.waterMl = r0(o.waterMl);

  if (validOverride(o.carbsG)) out.carbsG = r0(o.carbsG);
  else if (validOverride(o.calories)) {
    out.carbsG = Math.max(0, r0((out.calories - out.proteinG * 4 - out.fatG * 9) / 4));
  }
  if (validOverride(o.fiberG)) out.fiberG = r0(o.fiberG);
  else if (validOverride(o.calories)) out.fiberG = r0((FIBER_G_PER_1000_KCAL * out.calories) / 1000);
  return out;
}

const round1 = (n: number) => roundTo(n, 1);

export const ZERO_MACROS: Macros = { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 };

/** Sum macros (rounded to 0.1 to avoid floating-point noise). Non-finite values count as 0. */
export function sumMacros(entries: readonly Macros[]): Macros {
  const total = { ...ZERO_MACROS };
  const n = (v: number) => (Number.isFinite(v) ? v : 0);
  for (const e of entries) {
    total.calories += n(e.calories);
    total.proteinG += n(e.proteinG);
    total.carbsG += n(e.carbsG);
    total.fatG += n(e.fatG);
    total.fiberG += n(e.fiberG);
  }
  return {
    calories: round1(total.calories),
    proteinG: round1(total.proteinG),
    carbsG: round1(total.carbsG),
    fatG: round1(total.fatG),
    fiberG: round1(total.fiberG),
  };
}

/** Target minus consumed. Negative values mean the target has been exceeded. */
export function remainingMacros(targets: Macros, consumed: Macros): Macros {
  return {
    calories: round1(targets.calories - consumed.calories),
    proteinG: round1(targets.proteinG - consumed.proteinG),
    carbsG: round1(targets.carbsG - consumed.carbsG),
    fatG: round1(targets.fatG - consumed.fatG),
    fiberG: round1(targets.fiberG - consumed.fiberG),
  };
}

export interface MacroCaloriesCheck {
  /** protein×4 + carbs×4 + fat×9 (fibre not counted separately). */
  computedCalories: number;
  /** stated − computed. */
  difference: number;
  /** Allowed gap: the larger of 25 kcal and 10% of the larger value (labels round). */
  tolerance: number;
  consistent: boolean;
}

/** Check that stated calories roughly match the 4/4/9 Atwater estimate. */
export function macroCaloriesCheck(m: Macros): MacroCaloriesCheck {
  const computedCalories = r0(m.proteinG * 4 + m.carbsG * 4 + m.fatG * 9);
  const difference = r0(m.calories - computedCalories);
  const tolerance = Math.max(25, r0(0.1 * Math.max(m.calories, computedCalories)));
  return { computedCalories, difference, tolerance, consistent: Math.abs(difference) <= tolerance };
}
