/**
 * Units for lifting weights, chosen per device and separate from the general
 * unit setting (body weight, food, water). Someone who uses metric for
 * everything else can log their gym's pound plates in pounds.
 *
 * Stored in localStorage ("ep-lift-units"). No stored value means pounds, on
 * every device, whatever the general setting is: most gyms here load in lb.
 * A stored "metric" or "imperial" wins. Weights are always stored in kg; this
 * only changes how they're shown and entered.
 */
import type { UnitSystem } from "@/lib/types";

export const LIFT_UNITS_KEY = "ep-lift-units";
export type LiftUnitsChoice = UnitSystem;

/** Lifting units when this device has no saved choice. */
export const DEFAULT_LIFT_UNITS: UnitSystem = "imperial";

const listeners = new Set<() => void>();

export function readLiftUnitsChoice(): LiftUnitsChoice {
  try {
    if (typeof window === "undefined") return DEFAULT_LIFT_UNITS;
    const v = window.localStorage.getItem(LIFT_UNITS_KEY);
    return v === "metric" || v === "imperial" ? v : DEFAULT_LIFT_UNITS;
  } catch {
    return DEFAULT_LIFT_UNITS;
  }
}

export function setLiftUnitsChoice(choice: LiftUnitsChoice): void {
  try {
    window.localStorage.setItem(LIFT_UNITS_KEY, choice);
  } catch {
    /* storage blocked: the choice lasts until reload */
  }
  for (const l of listeners) l();
}

export function subscribeLiftUnits(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === LIFT_UNITS_KEY) listener();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

/** Units for lifting weights: this device's choice, or lb. The general setting doesn't apply. */
export function resolveLiftUnits(choice: LiftUnitsChoice = readLiftUnitsChoice()): UnitSystem {
  return choice;
}

/** For code outside React (coach text). */
export function liftUnitsOf(): UnitSystem {
  return resolveLiftUnits();
}
