/**
 * Units for lifting weights, chosen per device and separate from the general
 * unit setting (body weight, food, water). Someone who uses metric for
 * everything else can log their gym's pound plates in pounds.
 *
 * Stored in localStorage ("ep-lift-units"); no value means "same as the
 * general setting". Weights are always stored in kg; this only changes how
 * they're shown and entered.
 */
import type { UnitSystem } from "@/lib/types";

export const LIFT_UNITS_KEY = "ep-lift-units";
export type LiftUnitsChoice = UnitSystem | "same";

const listeners = new Set<() => void>();

export function readLiftUnitsChoice(): LiftUnitsChoice {
  try {
    if (typeof window === "undefined") return "same";
    const v = window.localStorage.getItem(LIFT_UNITS_KEY);
    return v === "metric" || v === "imperial" ? v : "same";
  } catch {
    return "same";
  }
}

export function setLiftUnitsChoice(choice: LiftUnitsChoice): void {
  try {
    if (choice === "same") window.localStorage.removeItem(LIFT_UNITS_KEY);
    else window.localStorage.setItem(LIFT_UNITS_KEY, choice);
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

/** Units for lifting weights given the general setting and this device's choice. */
export function resolveLiftUnits(
  general: UnitSystem,
  choice: LiftUnitsChoice = readLiftUnitsChoice(),
): UnitSystem {
  return choice === "same" ? general : choice;
}

/** For code outside React (coach text): the profile's general units plus this device's choice. */
export function liftUnitsOf(profile: { units: UnitSystem }): UnitSystem {
  return resolveLiftUnits(profile.units);
}
