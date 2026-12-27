import { describe, expect, it } from "vitest";

import { weightStep, weightStart } from "@/lib/training/workout";

import { resolveLiftUnits } from "./lift-units";
import { formatWeight, fromKg, toKg } from "./units";

describe("lifting units", () => {
  it("follow the general setting unless this device chose otherwise", () => {
    expect(resolveLiftUnits("metric", "same")).toBe("metric");
    expect(resolveLiftUnits("metric", "imperial")).toBe("imperial");
    expect(resolveLiftUnits("imperial", "metric")).toBe("metric");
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
