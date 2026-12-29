/**
 * Unit conversion and display formatting.
 *
 * Everything is stored metric (kg, cm, ml). Convert only at the edges: parse
 * user input with `toKg` / `toCm` / `toMl`, and format for display with the
 * `format*` helpers. Pure and deterministic; no locale-dependent formatting.
 */
import type { UnitSystem } from "@/lib/types";

/** Exact by international definition (1959). */
export const KG_PER_LB = 0.45359237;
/** Exact by definition. */
export const CM_PER_IN = 2.54;
/** US customary fluid ounce, exact by definition. */
export const ML_PER_FL_OZ = 29.5735295625;

const EMPTY = "—";

function isNum(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/** Round to `decimals` places, avoiding -0 and binary noise (e.g. 1.005). */
export function roundTo(value: number, decimals = 0): number {
  const f = 10 ** decimals;
  // toPrecision(12) strips binary representation error (e.g. 1.005 × 100 = 100.49999…).
  const r = Math.round(Number((value * f).toPrecision(12))) / f;
  return Object.is(r, -0) ? 0 : r;
}

/** Number → string with at most `decimals` places and no trailing zeros. */
function trim(value: number, decimals: number): string {
  // Thousands separators keep large totals readable ("32,190 kg").
  return roundTo(value, decimals).toLocaleString("en-US", { maximumFractionDigits: decimals });
}

// --- raw conversions --------------------------------------------------------

export const kgToLb = (kg: number): number => kg / KG_PER_LB;
export const lbToKg = (lb: number): number => lb * KG_PER_LB;
export const cmToIn = (cm: number): number => cm / CM_PER_IN;
export const inToCm = (inches: number): number => inches * CM_PER_IN;
export const mlToFlOz = (ml: number): number => ml / ML_PER_FL_OZ;
export const flOzToMl = (flOz: number): number => flOz * ML_PER_FL_OZ;

// --- input → stored metric -------------------------------------------------

/** Convert a weight entered in the user's units to kg (rounded to 0.01 kg). */
export function toKg(value: number, units: UnitSystem): number {
  return roundTo(units === "imperial" ? lbToKg(value) : value, 2);
}

/**
 * A weight from a field back to kg, keeping the stored kg when the field still
 * shows it. Leaving a field untouched (or tabbing through it) never changes a
 * saved set: 60 kg shows as 132.3 lb, and 132.3 lb would otherwise save as 60.01 kg.
 */
export function weightToKg(shown: number, units: UnitSystem, storedKg: number | null): number {
  if (storedKg !== null && fromKg(storedKg, units) === roundTo(shown, 1)) return storedKg;
  return toKg(shown, units);
}

/** Convert a length entered in the user's units to cm (rounded to 0.1 cm). */
export function toCm(value: number, units: UnitSystem): number {
  return roundTo(units === "imperial" ? inToCm(value) : value, 1);
}

/** Convert a volume entered in the user's units to ml (rounded to whole ml). */
export function toMl(value: number, units: UnitSystem): number {
  return roundTo(units === "imperial" ? flOzToMl(value) : value, 0);
}

/** Stored kg → number in the user's units (rounded to 0.1). */
export function fromKg(kg: number, units: UnitSystem): number {
  return roundTo(units === "imperial" ? kgToLb(kg) : kg, 1);
}

/** Stored cm → number in the user's units (rounded to 0.1). */
export function fromCm(cm: number, units: UnitSystem): number {
  return roundTo(units === "imperial" ? cmToIn(cm) : cm, 1);
}

/** Stored ml → number in the user's units (ml whole, fl oz to 0.1). */
export function fromMl(ml: number, units: UnitSystem): number {
  return units === "imperial" ? roundTo(mlToFlOz(ml), 1) : roundTo(ml, 0);
}

// --- display ----------------------------------------------------------------

/** e.g. formatWeight(80, "metric") → "80 kg"; formatWeight(80, "imperial") → "176.4 lb". */
export function formatWeight(kg: number | null | undefined, units: UnitSystem): string {
  if (!isNum(kg)) return EMPTY;
  return units === "imperial" ? `${trim(kgToLb(kg), 1)} lb` : `${trim(kg, 1)} kg`;
}

/** e.g. formatLength(81.5, "metric") → "81.5 cm"; imperial → "32.1 in". */
export function formatLength(cm: number | null | undefined, units: UnitSystem): string {
  if (!isNum(cm)) return EMPTY;
  return units === "imperial" ? `${trim(cmToIn(cm), 1)} in` : `${trim(cm, 1)} cm`;
}

/**
 * Height reads better as feet and inches in imperial: formatHeight(180, "imperial") → "5′ 11″".
 * Metric: "180 cm".
 */
export function formatHeight(cm: number | null | undefined, units: UnitSystem): string {
  if (!isNum(cm)) return EMPTY;
  if (units !== "imperial") return `${trim(cm, 0)} cm`;
  let totalIn = Math.round(cmToIn(cm));
  if (totalIn < 0) totalIn = 0;
  return `${Math.floor(totalIn / 12)}′ ${totalIn % 12}″`;
}

/**
 * Metric: under 1000 ml → "750 ml", otherwise litres to 0.1 → "2.5 L".
 * Imperial: whole fluid ounces → "85 fl oz".
 */
export function formatVolume(ml: number | null | undefined, units: UnitSystem): string {
  if (!isNum(ml)) return EMPTY;
  if (units === "imperial") return `${trim(mlToFlOz(ml), 0)} fl oz`;
  if (Math.abs(ml) < 1000) return `${trim(ml, 0)} ml`;
  return `${trim(ml / 1000, 1)} L`;
}

/** Short unit labels for form fields. */
export function unitLabels(units: UnitSystem): { weight: string; length: string; volume: string } {
  return units === "imperial"
    ? { weight: "lb", length: "in", volume: "fl oz" }
    : { weight: "kg", length: "cm", volume: "ml" };
}
