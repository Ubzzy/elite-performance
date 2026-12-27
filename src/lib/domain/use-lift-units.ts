"use client";

import * as React from "react";

import type { UnitSystem } from "@/lib/types";

import {
  readLiftUnitsChoice,
  resolveLiftUnits,
  subscribeLiftUnits,
  type LiftUnitsChoice,
} from "./lift-units";

/** This device's lifting-units choice, live. */
export function useLiftUnitsChoice(): LiftUnitsChoice {
  return React.useSyncExternalStore(subscribeLiftUnits, readLiftUnitsChoice, () => "same" as const);
}

/** Units for lifting weights: this device's choice, or the general setting. */
export function useLiftUnits(general: UnitSystem | undefined): UnitSystem {
  const choice = useLiftUnitsChoice();
  return resolveLiftUnits(general ?? "metric", choice);
}
