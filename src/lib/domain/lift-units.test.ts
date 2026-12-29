import { describe, expect, it } from "vitest";

import { weightStep, weightStart } from "@/lib/training/workout";

import { DEFAULT_LIFT_UNITS, readLiftUnitsChoice, resolveLiftUnits } from "./lift-units";
import { formatWeight, fromKg, toKg, weightToKg } from "./units";

describe("lifting units", () => {
  it("are pounds when this device has no saved choice, and a saved choice wins", () => {
    expect(DEFAULT_LIFT_UNITS).toBe("imperial");
    // No window here, like the server render: pounds, so nothing shows kg first.
    expect(readLiftUnitsChoice()).toBe("imperial");
    expect(resolveLiftUnits()).toBe("imperial");
    expect(resolveLiftUnits("metric")).toBe("metric");
    expect(resolveLiftUnits("imperial")).toBe("imperial");
  });

  it("a saved kg weight is unchanged after it's shown in lb and saved untouched", () => {
    for (const kg of [60, 61.23, 100, 22.5, 32.5, 142.5, 20, 7.5, 0.5]) {
      for (const units of ["imperial", "metric"] as const) {
        const shown = fromKg(kg, units);
        expect(weightToKg(shown, units, kg)).toBe(kg);
      }
    }
    // Without the guard, 60 kg would come back as 60.01 kg.
    expect(toKg(fromKg(60, "imperial"), "imperial")).toBe(60.01);
    // A changed weight is converted as typed.
    expect(weightToKg(135, "imperial", 60)).toBe(toKg(135, "imperial"));
    expect(weightToKg(135, "imperial", null)).toBe(toKg(135, "imperial"));
  });

  it("135 lb is stored in kg and shows as 135 lb again", () => {
    const kg = toKg(135, "imperial");
    expect(kg).toBeCloseTo(61.23, 2);
    expect(fromKg(kg, "imperial")).toBe(135);
    expect(formatWeight(kg, "imperial")).toBe("135 lb");
  });

  it("common plate totals survive the round trip in pounds", () => {
    for (const lb of [45, 95, 135, 185, 225, 275, 315, 405, 2.5, 47.5]) {
      expect(fromKg(toKg(lb, "imperial"), "imperial")).toBe(lb);
    }
  });

  it("steppers move in pound steps for pounds and kg steps for kg", () => {
    const barbell = { loadIncrementKg: 2.5, equipment: ["barbell"] } as const;
    const machine = { loadIncrementKg: 5, equipment: ["machine"] } as const;
    expect(weightStep(barbell, "imperial")).toBe(5);
    expect(weightStep(machine, "imperial")).toBe(10);
    expect(weightStep(barbell, "metric")).toBe(2.5);
    expect(weightStart(barbell as never, "imperial")).toBe(45);
    expect(weightStart(barbell as never, "metric")).toBe(20);
  });
});
