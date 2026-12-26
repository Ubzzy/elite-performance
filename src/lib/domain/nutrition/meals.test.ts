import { describe, expect, it } from "vitest";
import { ALLERGENS } from "@/lib/types";
import { MEAL_IDEAS, WORKOUT_NUTRITION_GUIDANCE, fitsDiet, scoreMeal, suggestMeals } from "./meals";
import { macroCaloriesCheck } from "./targets";

const ANIMAL: readonly string[] = ["dairy", "eggs", "fish", "shellfish"];

describe("MEAL_IDEAS dataset", () => {
  it("has 30–40 ideas with unique ids", () => {
    expect(MEAL_IDEAS.length).toBeGreaterThanOrEqual(30);
    expect(MEAL_IDEAS.length).toBeLessThanOrEqual(40);
    expect(new Set(MEAL_IDEAS.map((m) => m.id)).size).toBe(MEAL_IDEAS.length);
  });

  it("has consistent tags and macros", () => {
    for (const m of MEAL_IDEAS) {
      expect(m.slots.length).toBeGreaterThan(0);
      expect(m.diets).toContain("omnivore");
      expect(m.allergens.every((a) => (ALLERGENS as readonly string[]).includes(a))).toBe(true);
      expect(m.diets.includes("dairy_free")).toBe(!m.allergens.includes("dairy"));
      expect(m.diets.includes("gluten_free")).toBe(!m.allergens.includes("gluten"));
      if (m.diets.includes("vegan")) {
        expect(m.allergens.filter((a) => ANIMAL.includes(a))).toEqual([]);
        expect(m.diets).toContain("vegetarian");
      }
      if (m.diets.includes("vegetarian")) expect(m.allergens).not.toContain("fish");
      if (m.diets.includes("halal")) expect(m.allergens).not.toContain("shellfish");
      expect(macroCaloriesCheck(m.macros).consistent).toBe(true);
      expect(m.prepMinutes).toBeGreaterThan(0);
    }
  });

  it("covers every diet preference, slot and workout timing", () => {
    for (const d of ["vegetarian", "vegan", "pescatarian", "halal", "dairy_free", "gluten_free"] as const) {
      expect(MEAL_IDEAS.filter((m) => m.diets.includes(d)).length).toBeGreaterThanOrEqual(5);
    }
    for (const s of ["breakfast", "lunch", "dinner", "snack"] as const) {
      expect(MEAL_IDEAS.some((m) => m.slots.includes(s))).toBe(true);
    }
    expect(MEAL_IDEAS.some((m) => m.timing.includes("pre_workout"))).toBe(true);
    expect(MEAL_IDEAS.some((m) => m.timing.includes("post_workout"))).toBe(true);
    expect(MEAL_IDEAS.filter((m) => m.budget === "low").length).toBeGreaterThan(MEAL_IDEAS.length / 2);
  });
});

describe("suggestMeals", () => {
  it("never suggests an idea containing a listed allergen", () => {
    const allergies = ["peanuts", "dairy", "gluten"] as const;
    const out = suggestMeals({ dietPreferences: ["omnivore"], allergies: [...allergies], limit: 100 });
    expect(out.length).toBeGreaterThan(0);
    for (const m of out) for (const a of allergies) expect(m.allergens).not.toContain(a);
    expect(out.map((m) => m.id)).not.toContain("peanut-banana-oatmeal");
  });

  it("vegan filter returns only vegan ideas", () => {
    const out = suggestMeals({ dietPreferences: ["vegan"], allergies: [], limit: 100 });
    expect(out.length).toBeGreaterThanOrEqual(10);
    expect(out.every((m) => m.diets.includes("vegan"))).toBe(true);
    expect(out.some((m) => m.allergens.includes("dairy") || m.allergens.includes("eggs"))).toBe(false);
  });

  it("halal filter excludes shellfish and keeps halal-friendly meat with a tip", () => {
    const out = suggestMeals({ dietPreferences: ["halal"], allergies: [], limit: 100 });
    const ids = out.map((m) => m.id);
    expect(ids).not.toContain("garlic-shrimp-rice-bowl");
    expect(ids).toContain("chicken-rice-veg-bowl");
    expect(out.find((m) => m.id === "chicken-rice-veg-bowl")?.tip).toMatch(/halal-certified/);
  });

  it("requires every selected preference at once", () => {
    const out = suggestMeals({ dietPreferences: ["vegan", "gluten_free"], allergies: ["soy"], limit: 100 });
    expect(out.length).toBeGreaterThan(0);
    for (const m of out) {
      expect(fitsDiet(m, ["vegan", "gluten_free"])).toBe(true);
      expect(m.allergens).not.toContain("soy");
    }
  });

  it("filters by slot and timing and respects limit", () => {
    const snacks = suggestMeals({ dietPreferences: [], allergies: [], slot: "snack", limit: 3 });
    expect(snacks).toHaveLength(3);
    expect(snacks.every((m) => m.slots.includes("snack"))).toBe(true);
    const pre = suggestMeals({ dietPreferences: [], allergies: [], timing: "pre_workout", limit: 50 });
    expect(pre.every((m) => m.timing.includes("pre_workout"))).toBe(true);
    expect(suggestMeals({ dietPreferences: [], allergies: [] })).toHaveLength(5);
    expect(suggestMeals({ dietPreferences: [], allergies: [], limit: 0 })).toEqual([]);
  });

  it("ranks by protein density without remaining macros", () => {
    const out = suggestMeals({ dietPreferences: [], allergies: [], limit: 100 });
    const scores = out.map((m) => scoreMeal(m));
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    // tuna on rice crackers: 27 g protein / 240 kcal → 112.5, the densest idea
    expect(out[0].id).toBe("tuna-rice-crackers");
    expect(scoreMeal(out[0])).toBe(112.5);
  });

  it("penalises ideas that overshoot the remaining calories", () => {
    const remaining = { calories: 200, proteinG: 15, carbsG: 20, fatG: 5, fiberG: 5 };
    // −1 point per 5 kcal over: the top three all fit within ~50 kcal of what is left
    const out = suggestMeals({ dietPreferences: [], allergies: [], remaining, limit: 3 });
    for (const m of out) expect(m.macros.calories).toBeLessThanOrEqual(250);
    // chicken bowl (490 kcal, 45 g): density 91.837 − overshoot 290/5 = 58 + protein min(45,15)/2 = 7.5
    expect(
      scoreMeal(
        MEAL_IDEAS.find((m) => m.id === "chicken-rice-veg-bowl")!,
        remaining,
      ),
    ).toBe(41.337);
    // With plenty left, full protein-rich meals move up the list
    const big = suggestMeals({
      dietPreferences: [],
      allergies: [],
      remaining: { ...remaining, calories: 900, proteinG: 60 },
    });
    expect(big.map((m) => m.id)).toContain("chicken-rice-veg-bowl");
  });

  it("is deterministic and stable (ties broken by id)", () => {
    const input = { dietPreferences: ["vegetarian"] as const, allergies: ["eggs"] as const, limit: 100 };
    const a = suggestMeals({
      ...input,
      dietPreferences: [...input.dietPreferences],
      allergies: [...input.allergies],
    });
    const b = suggestMeals({
      ...input,
      dietPreferences: [...input.dietPreferences],
      allergies: [...input.allergies],
    });
    expect(a.map((m) => m.id)).toEqual(b.map((m) => m.id));
    for (let i = 1; i < a.length; i++) {
      const prev = scoreMeal(a[i - 1]);
      const cur = scoreMeal(a[i]);
      expect(prev > cur || (prev === cur && a[i - 1].id < a[i].id)).toBe(true);
    }
  });
});

describe("WORKOUT_NUTRITION_GUIDANCE", () => {
  it("has non-empty pre, post and general guidance with a medical caveat", () => {
    expect(WORKOUT_NUTRITION_GUIDANCE.pre.length).toBeGreaterThan(0);
    expect(WORKOUT_NUTRITION_GUIDANCE.post.length).toBeGreaterThan(0);
    expect(WORKOUT_NUTRITION_GUIDANCE.general.join(" ")).toMatch(/not medical advice/);
  });
});
