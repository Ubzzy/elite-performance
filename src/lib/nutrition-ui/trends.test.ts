import { describe, expect, it } from "vitest";

import type { FoodEntry } from "@/lib/types";

import { dailyTotals, macroShare, weekAdherence } from "./trends";

function entry(eatenOn: string, patch: Partial<FoodEntry> = {}): FoodEntry {
  return {
    id: `${eatenOn}-${Math.random()}`,
    userId: "u",
    eatenOn,
    meal: "lunch",
    name: "Food",
    savedMealId: null,
    isEstimate: false,
    source: "user",
    foodRef: null,
    portionGrams: null,
    createdAt: `${eatenOn}T12:00:00.000Z`,
    calories: 500,
    proteinG: 40,
    carbsG: 50,
    fatG: 15,
    fiberG: 8,
    ...patch,
  };
}

describe("dailyTotals", () => {
  it("covers every day in the window and marks unlogged days instead of inventing zeros", () => {
    const days = dailyTotals(
      [
        entry("2026-12-20"),
        entry("2026-12-20", { calories: 250.6, proteinG: 10.04 }),
        entry("2026-12-22", { calories: Number.NaN, proteinG: -5 }),
        entry("2026-12-30"), // outside the window
      ],
      "2026-12-20",
      "2026-12-26",
    );
    expect(days).toHaveLength(7);
    expect(days[0]).toMatchObject({
      date: "2026-12-20",
      calories: 751,
      proteinG: 50,
      entries: 2,
      logged: true,
    });
    expect(days[1]).toMatchObject({ date: "2026-12-21", calories: 0, logged: false, entries: 0 });
    expect(days[2]).toMatchObject({ calories: 0, proteinG: 0, logged: true });
    expect(days[6].date).toBe("2026-12-26");
  });
});

describe("weekAdherence", () => {
  const days = [
    { date: "2026-12-20", calories: 2000, proteinG: 150, logged: true },
    { date: "2026-12-21", calories: 0, proteinG: 0, logged: false },
    { date: "2026-12-22", calories: 2600, proteinG: 120, logged: true },
    { date: "2026-12-26", calories: 600, proteinG: 30, logged: true },
  ];
  it("averages logged days only and can exclude a day in progress", () => {
    const a = weekAdherence(days, { calories: 2200, proteinG: 160 }, { exclude: "2026-12-26" });
    expect(a.days).toBe(2);
    expect(a.avgCalories).toBe(2300);
    expect(a.avgProteinG).toBe(135);
    expect(a.caloriesPct).toBe(105);
    expect(a.proteinPct).toBe(84);
    expect(a.proteinHitDays).toBe(1); // 150 >= 144
    expect(a.caloriesOnTargetDays).toBe(1); // 2000 within ±220
  });

  it("returns nulls with no logged days", () => {
    const a = weekAdherence([days[1]], { calories: 2200, proteinG: 160 });
    expect(a).toMatchObject({ days: 0, avgCalories: null, avgProteinG: null, caloriesPct: null });
  });
});

describe("macroShare", () => {
  it("splits calories 4/4/9 and always sums to 100", () => {
    const s = macroShare({ proteinG: 40, carbsG: 50, fatG: 15 });
    expect(s).not.toBeNull();
    expect(s!.proteinKcal).toBe(160);
    expect(s!.fatKcal).toBe(135);
    expect(s!.proteinPct + s!.carbsPct + s!.fatPct).toBe(100);
    const odd = macroShare({ proteinG: 1, carbsG: 1, fatG: 1 })!;
    expect(odd.proteinPct + odd.carbsPct + odd.fatPct).toBe(100);
  });

  it("is null when nothing is logged", () => {
    expect(macroShare({ proteinG: 0, carbsG: 0, fatG: 0 })).toBeNull();
    expect(macroShare({ proteinG: Number.NaN, carbsG: -1, fatG: 0 })).toBeNull();
  });
});
