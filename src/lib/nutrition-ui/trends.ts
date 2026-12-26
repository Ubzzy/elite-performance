/**
 * Pure helpers for nutrition trend visuals: per-day totals over a date
 * window, adherence averages against targets, and the macro share of
 * calories. Days with no entries are marked "not logged", never treated as
 * zero intake, so charts and averages don't invent data.
 */
import type { FoodEntry, Macros } from "@/lib/types";

import { addDays } from "./dates";

export interface DayTotal {
  date: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  entries: number;
  /** True when at least one entry was logged that day. */
  logged: boolean;
}

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Totals for every day from `from` to `to` (inclusive), oldest first. */
export function dailyTotals(entries: readonly FoodEntry[], from: string, to: string): DayTotal[] {
  const byDay = new Map<string, DayTotal>();
  const out: DayTotal[] = [];
  for (let d = from, guard = 0; d <= to && guard < 400; d = addDays(d, 1), guard++) {
    const row: DayTotal = {
      date: d,
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
      entries: 0,
      logged: false,
    };
    byDay.set(d, row);
    out.push(row);
  }
  for (const e of entries) {
    const row = byDay.get(e.eatenOn);
    if (!row) continue;
    row.calories += num(e.calories);
    row.proteinG += num(e.proteinG);
    row.carbsG += num(e.carbsG);
    row.fatG += num(e.fatG);
    row.fiberG += num(e.fiberG);
    row.entries += 1;
    row.logged = true;
  }
  for (const row of out) {
    row.calories = Math.round(row.calories);
    row.proteinG = r1(row.proteinG);
    row.carbsG = r1(row.carbsG);
    row.fatG = r1(row.fatG);
    row.fiberG = r1(row.fiberG);
  }
  return out;
}

export interface Adherence {
  /** Logged days counted (excluding the excluded day). */
  days: number;
  avgCalories: number | null;
  avgProteinG: number | null;
  /** Average as a percentage of target (rounded), null without days or target. */
  caloriesPct: number | null;
  proteinPct: number | null;
  /** Days with protein at or above 90% of target. */
  proteinHitDays: number;
  /** Days with calories within ±10% of target. */
  caloriesOnTargetDays: number;
}

/** Protein days count as "hit" at 90% of target or more. */
export const PROTEIN_HIT_RATIO = 0.9;
/** Calorie days count as "on target" within ±10%. */
export const CALORIE_BAND = 0.1;

/**
 * Averages and hit counts over logged days only. `exclude` drops a day that
 * is still in progress (usually today).
 */
export function weekAdherence(
  days: readonly Pick<DayTotal, "date" | "calories" | "proteinG" | "logged">[],
  targets: Pick<Macros, "calories" | "proteinG">,
  opts: { exclude?: string } = {},
): Adherence {
  const counted = days.filter((d) => d.logged && d.date !== opts.exclude);
  const n = counted.length;
  const avg = (k: "calories" | "proteinG") => (n === 0 ? null : counted.reduce((s, d) => s + d[k], 0) / n);
  const avgCalories = avg("calories");
  const avgProtein = avg("proteinG");
  const pct = (v: number | null, t: number) => (v === null || !(t > 0) ? null : Math.round((v / t) * 100));
  return {
    days: n,
    avgCalories: avgCalories === null ? null : Math.round(avgCalories),
    avgProteinG: avgProtein === null ? null : Math.round(avgProtein),
    caloriesPct: pct(avgCalories, targets.calories),
    proteinPct: pct(avgProtein, targets.proteinG),
    proteinHitDays:
      targets.proteinG > 0
        ? counted.filter((d) => d.proteinG >= targets.proteinG * PROTEIN_HIT_RATIO).length
        : 0,
    caloriesOnTargetDays:
      targets.calories > 0
        ? counted.filter((d) => Math.abs(d.calories - targets.calories) <= targets.calories * CALORIE_BAND)
            .length
        : 0,
  };
}

export interface MacroShare {
  /** Calories from each macro (4 / 4 / 9 kcal per gram). */
  proteinKcal: number;
  carbsKcal: number;
  fatKcal: number;
  /** Whole-number percentages that add up to 100. */
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
}

/**
 * Share of calories from protein, carbs and fat. Uses the macros themselves
 * (not the logged calorie total), so the shares always add up to 100%.
 * Null when nothing with macros has been logged.
 */
export function macroShare(m: Pick<Macros, "proteinG" | "carbsG" | "fatG">): MacroShare | null {
  const proteinKcal = num(m.proteinG) * 4;
  const carbsKcal = num(m.carbsG) * 4;
  const fatKcal = num(m.fatG) * 9;
  const total = proteinKcal + carbsKcal + fatKcal;
  if (!(total > 0)) return null;
  // Largest-remainder rounding so the three percentages sum to exactly 100.
  const raw = [proteinKcal, carbsKcal, fatKcal].map((k) => (k / total) * 100);
  const floors = raw.map(Math.floor);
  let left = 100 - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, rem: r - Math.floor(r) })).sort((a, b) => b.rem - a.rem);
  for (const { i } of order) {
    if (left <= 0) break;
    floors[i] += 1;
    left -= 1;
  }
  return {
    proteinKcal: Math.round(proteinKcal),
    carbsKcal: Math.round(carbsKcal),
    fatKcal: Math.round(fatKcal),
    proteinPct: floors[0],
    carbsPct: floors[1],
    fatPct: floors[2],
  };
}
