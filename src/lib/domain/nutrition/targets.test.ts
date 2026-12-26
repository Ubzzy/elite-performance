import { describe, expect, it } from "vitest";
import {
  ACTIVITY_FACTORS,
  applyOverrides,
  calculateBmr,
  calculateTargets,
  macroCaloriesCheck,
  remainingMacros,
  sumMacros,
  type TargetsInput,
} from "./targets";

const base: TargetsInput = {
  sex: "male",
  age: 30,
  heightCm: 180,
  weightKg: 80,
  activityLevel: "moderate",
  goal: "muscle_gain",
  bodyFatPct: null,
};

describe("calculateBmr (Mifflin–St Jeor)", () => {
  it("male: 10·80 + 6.25·180 − 5·30 + 5 = 800 + 1125 − 150 + 5 = 1780", () => {
    expect(calculateBmr({ sex: "male", weightKg: 80, heightCm: 180, age: 30 })).toBe(1780);
  });
  it("female: 10·65 + 6.25·165 − 5·28 − 161 = 650 + 1031.25 − 140 − 161 = 1380.25", () => {
    expect(calculateBmr({ sex: "female", weightKg: 65, heightCm: 165, age: 28 })).toBeCloseTo(1380.25, 6);
  });
  it("unspecified uses the mean constant (−78): 700 + 1062.5 − 175 − 78 = 1509.5", () => {
    const u = calculateBmr({ sex: "unspecified", weightKg: 70, heightCm: 170, age: 35 });
    const m = calculateBmr({ sex: "male", weightKg: 70, heightCm: 170, age: 35 });
    const f = calculateBmr({ sex: "female", weightKg: 70, heightCm: 170, age: 35 });
    expect(u).toBe(1509.5);
    expect(u).toBe((m + f) / 2);
  });
  it("exposes the standard activity factors", () => {
    expect(ACTIVITY_FACTORS).toEqual({ sedentary: 1.2, light: 1.375, moderate: 1.55, very_active: 1.725 });
  });
});

describe("calculateTargets", () => {
  it("male 80 kg / 180 cm / 30 y, moderate, muscle gain", () => {
    // BMR 1780; TDEE 1780 × 1.55 = 2759; +10% = 3034.9 → 3030 kcal
    // protein 1.8 × 80 = 144 g; fat max(0.7×80 = 56, 0.2×3030/9 = 67.3) → 67 g
    // carbs (3030 − 144×4 − 67×9)/4 = (3030 − 576 − 603)/4 = 462.75 → 463 g
    // fibre 14 × 3.03 = 42.4 → 42 g; water 35 × 80 = 2800 → nearest 250 = 2750 ml
    const t = calculateTargets(base);
    expect(t.calories).toBe(3030);
    expect(t.proteinG).toBe(144);
    expect(t.fatG).toBe(67);
    expect(t.carbsG).toBe(463);
    expect(t.fiberG).toBe(42);
    expect(t.waterMl).toBe(2750);
    expect(t.basis).toMatchObject({
      bmr: 1780,
      tdee: 2759,
      method: "mifflin_st_jeor",
      adjustmentPct: 10,
      referenceWeightKg: 80,
      floorApplied: false,
    });
  });

  it("female 65 kg / 165 cm / 28 y, light, fat loss", () => {
    // BMR 1380.25; TDEE × 1.375 = 1897.84; −20% = 1518.3 → 1520 kcal (above floor 1380.25)
    // protein 2.0 × 65 = 130; fat max(45.5, 33.8) = 45.5 → 46
    // carbs (1520 − 520 − 414)/4 = 146.5 → 147; fibre 21.28 → 21; water 2275 → 2250
    const t = calculateTargets({
      ...base,
      sex: "female",
      weightKg: 65,
      heightCm: 165,
      age: 28,
      activityLevel: "light",
      goal: "fat_loss",
    });
    expect(t).toMatchObject({
      calories: 1520,
      proteinG: 130,
      fatG: 46,
      carbsG: 147,
      fiberG: 21,
      waterMl: 2250,
    });
    expect(t.basis).toMatchObject({ bmr: 1380, tdee: 1898, adjustmentPct: -20, floorApplied: false });
  });

  it("recomposition −5% and performance 0%", () => {
    // TDEE 2759: × 0.95 = 2621.05 → 2620; × 1.0 → 2760
    expect(calculateTargets({ ...base, goal: "recomposition" }).calories).toBe(2620);
    expect(calculateTargets({ ...base, goal: "recomposition" }).proteinG).toBe(160); // 2.0 × 80
    expect(calculateTargets({ ...base, goal: "performance" }).calories).toBe(2760);
  });

  it("strength +5% with 1.8 g/kg protein, general fitness at maintenance with 1.6 g/kg", () => {
    // TDEE 2759: × 1.05 = 2896.95 → 2900; × 1.0 → 2760
    const strength = calculateTargets({ ...base, goal: "strength" });
    expect(strength.calories).toBe(2900);
    expect(strength.proteinG).toBe(144); // 1.8 × 80
    expect(strength.basis.adjustmentPct).toBe(5);
    const general = calculateTargets({ ...base, goal: "general_fitness" });
    expect(general.calories).toBe(2760);
    expect(general.proteinG).toBe(128); // 1.6 × 80
    expect(general.basis.adjustmentPct).toBe(0);
    expect(general.basis.floorApplied).toBe(false);
  });

  it("keeps protein for the new goals inside 1.6–1.8 g/kg", () => {
    for (const goal of ["strength", "general_fitness"] as const) {
      const t = calculateTargets({ ...base, goal });
      expect(t.proteinG / 80).toBeGreaterThanOrEqual(1.6);
      expect(t.proteinG / 80).toBeLessThanOrEqual(1.8);
    }
  });

  it("floors a deficit at BMR when BMR > 1200", () => {
    // male 100 kg / 190 cm / 25 y sedentary: BMR = 1000 + 1187.5 − 125 + 5 = 2067.5
    // TDEE 2481; −20% = 1984.8 → 1980 < 2067.5 → floor, rounded up to 2070
    // effective adjustment (2070/2481 − 1) = −16.6% → −17
    const t = calculateTargets({
      ...base,
      weightKg: 100,
      heightCm: 190,
      age: 25,
      activityLevel: "sedentary",
      goal: "fat_loss",
    });
    expect(t.calories).toBe(2070);
    expect(t.basis.floorApplied).toBe(true);
    expect(t.basis.adjustmentPct).toBe(-17);
    expect(t.basis.notes.join(" ")).toMatch(/minimum/);
    // protein 200; fat max(70, 46) = 70; carbs (2070 − 800 − 630)/4 = 160
    expect(t).toMatchObject({ proteinG: 200, fatG: 70, carbsG: 160 });
  });

  it("floors a deficit at 1200 kcal when BMR is lower", () => {
    // female 45 kg / 150 cm / 70 y sedentary: BMR = 450 + 937.5 − 350 − 161 = 876.5
    // TDEE 1051.8; −20% = 841 → 840 < max(876.5, 1200) → 1200
    const t = calculateTargets({
      ...base,
      sex: "female",
      weightKg: 45,
      heightCm: 150,
      age: 70,
      activityLevel: "sedentary",
      goal: "fat_loss",
    });
    expect(t.calories).toBe(1200);
    expect(t.basis.floorApplied).toBe(true);
    // protein 90; fat max(31.5, 26.7) → 32; carbs (1200 − 360 − 288)/4 = 138
    expect(t).toMatchObject({ proteinG: 90, fatG: 32, carbsG: 138, fiberG: 17, waterMl: 1500 });
  });

  it("caps the reference weight at BMI 30 for very high bodyweight", () => {
    // 130 kg / 175 cm → BMI 42.4; reference = 30 × 1.75² = 91.875 kg
    // BMR = 1300 + 1093.75 − 200 + 5 = 2198.75; TDEE × 1.55 = 3408.06 → 3410
    // protein 1.8 × 91.875 = 165.4 → 165; fat max(64.3, 75.8) → 76
    // carbs (3410 − 660 − 684)/4 = 516.5 → 517; water 3215.6 → 3250
    const t = calculateTargets({ ...base, weightKg: 130, heightCm: 175, age: 40, goal: "performance" });
    expect(t).toMatchObject({ calories: 3410, proteinG: 165, fatG: 76, carbsG: 517, waterMl: 3250 });
    expect(t.basis.referenceWeightKg).toBe(91.9);
    expect(t.basis.notes.join(" ")).toMatch(/reference weight/);
  });

  it("returns generic defaults when data is missing (no throw)", () => {
    // 2000 kcal; ref 70 kg: protein 126; fat max(49, 44.4) = 49
    // carbs (2000 − 504 − 441)/4 = 263.75 → 264; fibre 28; water 2450 → 2500
    const t = calculateTargets({ ...base, weightKg: null, heightCm: null, age: null, goal: "performance" });
    expect(t).toMatchObject({
      calories: 2000,
      proteinG: 126,
      fatG: 49,
      carbsG: 264,
      fiberG: 28,
      waterMl: 2500,
    });
    expect(t.basis).toMatchObject({ method: "default", bmr: 0, tdee: 2000 });
    expect(t.basis.notes[0]).toMatch(/missing/);
  });

  it("defaults still use a known bodyweight and goal", () => {
    // 2000 × 0.8 = 1600; protein 2.0 × 90 = 180; fat max(63, 35.6) = 63
    // carbs (1600 − 720 − 567)/4 = 78.25 → 78
    const t = calculateTargets({ ...base, weightKg: 90, age: null, goal: "fat_loss" });
    expect(t).toMatchObject({ calories: 1600, proteinG: 180, fatG: 63, carbsG: 78 });
    expect(t.basis.method).toBe("default");
  });

  it("treats non-positive or non-finite inputs as missing", () => {
    expect(calculateTargets({ ...base, heightCm: 0 }).basis.method).toBe("default");
    expect(calculateTargets({ ...base, age: Number.NaN }).basis.method).toBe("default");
  });

  it("produces macros consistent with calories (4/4/9)", () => {
    for (const goal of ["fat_loss", "muscle_gain", "recomposition", "performance"] as const) {
      const t = calculateTargets({ ...base, goal });
      expect(macroCaloriesCheck(t).consistent).toBe(true);
      expect(t.calories % 10).toBe(0);
    }
  });
});

describe("applyOverrides", () => {
  const t = calculateTargets(base); // 3030 kcal, P144 F67 C463 fibre 42

  it("recomputes carbs and fibre when only calories change", () => {
    // carbs (2500 − 576 − 603)/4 = 330.25 → 330; fibre 14 × 2.5 = 35
    const o = applyOverrides(t, { calories: 2500 });
    expect(o).toMatchObject({ calories: 2500, proteinG: 144, fatG: 67, carbsG: 330, fiberG: 35 });
    expect(o.basis).toEqual(t.basis);
  });

  it("applies explicit values and leaves the rest", () => {
    const o = applyOverrides(t, { proteinG: 160.4, waterMl: 3000 });
    expect(o).toMatchObject({ calories: 3030, proteinG: 160, carbsG: 463, waterMl: 3000 });
  });

  it("respects an explicit carb override alongside calories", () => {
    expect(applyOverrides(t, { calories: 2500, carbsG: 300 }).carbsG).toBe(300);
  });

  it("ignores invalid values and empty overrides", () => {
    expect(applyOverrides(t, { calories: -5, fatG: Number.NaN })).toEqual(t);
    expect(applyOverrides(t, {})).toEqual(t);
    expect(applyOverrides(t, null)).toBe(t);
  });
});

describe("macro helpers", () => {
  const a = { calories: 410.1, proteinG: 30.2, carbsG: 40, fatG: 12, fiberG: 5 };
  const b = { calories: 220.2, proteinG: 25.1, carbsG: 10, fatG: 8, fiberG: 2 };

  it("sumMacros adds and rounds to 0.1", () => {
    expect(sumMacros([a, b])).toEqual({ calories: 630.3, proteinG: 55.3, carbsG: 50, fatG: 20, fiberG: 7 });
    expect(sumMacros([])).toEqual({ calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 });
  });

  it("remainingMacros may go negative when over target", () => {
    const r = remainingMacros(
      { calories: 500, proteinG: 50, carbsG: 40, fatG: 10, fiberG: 10 },
      sumMacros([a, b]),
    );
    expect(r).toEqual({ calories: -130.3, proteinG: -5.3, carbsG: -10, fatG: -10, fiberG: 3 });
  });

  it("macroCaloriesCheck flags inconsistent entries", () => {
    // 30×4 + 40×4 + 12×9 = 120 + 160 + 108 = 388; stated 410 → diff 22 ≤ max(25, 41)
    expect(macroCaloriesCheck({ calories: 410, proteinG: 30, carbsG: 40, fatG: 12, fiberG: 5 })).toEqual({
      computedCalories: 388,
      difference: 22,
      tolerance: 41,
      consistent: true,
    });
    expect(
      macroCaloriesCheck({ calories: 800, proteinG: 30, carbsG: 40, fatG: 12, fiberG: 5 }).consistent,
    ).toBe(false);
  });
});
