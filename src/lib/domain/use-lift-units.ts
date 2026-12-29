"use client";

import * as React from "react";

import type { UnitSystem } from "@/lib/types";

import {
  DEFAULT_LIFT_UNITS,
  readLiftUnitsChoice,
  resolveLiftUnits,
  subscribeLiftUnits,
  type LiftUnitsChoice,
} from "./lift-units";

/** This device's lifting-units choice, live. */
export function useLiftUnitsChoice(): LiftUnitsChoice {
  return React.useSyncExternalStore(subscribeLiftUnits, readLiftUnitsChoice, () => DEFAULT_LIFT_UNITS);
}

/** Units for lifting weights: this device's choice, or lb. The general setting doesn't apply. */
export function useLiftUnits(): UnitSystem {
  return resolveLiftUnits(useLiftUnitsChoice());
}
