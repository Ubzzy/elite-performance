import { describe, expect, it } from "vitest";

import rawDataset from "./foods.json";
import {
  attributionLine,
  defaultPortion,
  FOOD_SOURCE_INFO,
  FOOD_SOURCES,
  loadFoodDatabase,
  macrosForPortion,
  normalizeText,
  parseFoodDatabase,
  searchFoods,
  sourceInfoFor,
  type Food,
} from "./index";

/**
 * Synthetic fixtures for exercising search and maths. The numbers are made up
 * for the tests and are NOT nutrition data; real values only ever come from
 * the generated foods.json.
 */
function fixture(
  id: string,
  name: string,
  per100g: Partial<Food["per100g"]> = {},
  portions?: Food["portions"],
): Food {
  return {
    id: `test:${id}`,
    name,
    group: "other",
    per100g: { calories: 100, proteinG: 10, carbsG: 10, fatG: 2, fiberG: 1, ...per100g },
    portions: portions ?? [{ label: "100 g", grams: 100 }],
  };
}

const FOODS: Food[] = [
  fixture("1", "Egg"),
  fixture("2", "Egg, whole, boiled"),
  fixture("3", "Eggplant, raw"),
  fixture("4", "Bread, egg"),
  fixture("5", "Chicken, broiler, breast, meat only, roasted"),
  fixture("6", "Crème fraîche"),
  fixture("7", "Pâté de foie"),
  fixture("8", "Veggie burger"),
  fixture("9", "Blueberries, raw"),
];

const dataset = parseFoodDatabase(rawDataset);

describe("normalizeText", () => {
  it("lower-cases, strips accents and punctuation", () => {
    expect(normalizeText("  Crème Fraîche, (Lite)! ")).toBe("creme fraiche lite");
    expect(normalizeText("Œufs brouillés")).toBe("oeufs brouilles");
  });
});

describe("searchFoods", () => {
  it("ranks exact > prefix > word-prefix > contains", () => {
    const res = searchFoods("egg", { foods: FOODS });
    expect(res.map((r) => [r.food.id, r.rank])).toEqual([
      ["test:1", "exact"],
      ["test:3", "prefix"], // shorter name first within a rank
      ["test:2", "prefix"],
      ["test:4", "word"],
      ["test:8", "contains"], // "veggie" contains "egg"
    ]);
  });

  it("matches every word as a word prefix, in any order", () => {
    const res = searchFoods("breast chick", { foods: FOODS });
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({ food: { id: "test:5" }, rank: "word" });
  });

  it("is case- and diacritic-insensitive in both directions", () => {
    expect(searchFoods("CREME FRAICHE", { foods: FOODS })[0]?.food.id).toBe("test:6");
    expect(searchFoods("pâte", { foods: FOODS })[0]?.food.id).toBe("test:7");
    expect(searchFoods("pate", { foods: FOODS })[0]?.food.id).toBe("test:7");
  });

  it("folds plurals when nothing matches as typed", () => {
    expect(searchFoods("eggs", { foods: FOODS })[0]?.food.id).toBe("test:1");
    expect(searchFoods("blueberry", { foods: FOODS })[0]?.food.id).toBe("test:9");
  });

  it("respects limit and group, and handles empty input", () => {
    expect(searchFoods("egg", { foods: FOODS, limit: 2 })).toHaveLength(2);
    expect(searchFoods("egg", { foods: FOODS, group: "fruit" })).toEqual([]);
    expect(searchFoods("   ", { foods: FOODS })).toEqual([]);
    expect(searchFoods("zzz", { foods: FOODS })).toEqual([]);
    expect(searchFoods("egg", { foods: [] })).toEqual([]);
  });
});

describe("macrosForPortion", () => {
  const food = fixture("m", "Maths food", {
    calories: 155,
    proteinG: 12.6,
    carbsG: 1.12,
    fatG: 10.6,
    fiberG: 0,
  });

  it("scales per-100 g values and rounds (kcal whole, grams 0.1)", () => {
    const m = macrosForPortion(food, 150);
    expect(m.values).toEqual({ calories: 233, proteinG: 18.9, carbsG: 1.7, fatG: 15.9, fiberG: 0 });
    expect(m.totals).toEqual(m.values);
    expect(m.incomplete).toBe(false);
    expect(m.grams).toBe(150);
  });

  it("keeps missing nutrients null, counts them as 0 in totals and flags incomplete", () => {
    const partial = fixture("p", "Partial", { fiberG: null, carbsG: null });
    const m = macrosForPortion(partial, 50);
    expect(m.values.fiberG).toBeNull();
    expect(m.values.carbsG).toBeNull();
    expect(m.totals.fiberG).toBe(0);
    expect(m.totals.carbsG).toBe(0);
    expect(m.totals.calories).toBe(50);
    expect(m.incomplete).toBe(true);
    expect(m.missing).toEqual(["carbsG", "fiberG"]);
  });

  it("treats invalid grams as 0", () => {
    expect(macrosForPortion(food, -5).totals.calories).toBe(0);
    expect(macrosForPortion(food, Number.NaN).totals.proteinG).toBe(0);
  });
});

describe("defaultPortion", () => {
  it("uses the first source measure, else 100 g", () => {
    const f = fixture("d", "D", {}, [
      { label: "1 cup", grams: 240 },
      { label: "100 g", grams: 100 },
    ]);
    expect(defaultPortion(f)).toEqual({ label: "1 cup", grams: 240 });
    expect(defaultPortion({ ...f, portions: [] })).toEqual({ label: "100 g", grams: 100 });
  });
});

describe("provenance", () => {
  it("exports licence and attribution for each source", () => {
    expect(FOOD_SOURCE_INFO.licence).toBe("Open Government Licence – Canada");
    for (const info of Object.values(FOOD_SOURCES)) {
      expect(info.url).toMatch(/^https:\/\//);
      expect(info.licenceUrl).toMatch(/^https:\/\//);
      expect(info.attribution.length).toBeGreaterThan(20);
    }
  });

  it("attributes only a built dataset", () => {
    expect(attributionLine({ schemaVersion: 1, status: "empty", source: null })).toBeNull();
    expect(
      attributionLine({ schemaVersion: 1, status: "built", source: "cnf", sourceVersion: "CNF 2026" }),
    ).toBe("Food data: Canadian Nutrient File (CNF 2026), Open Government Licence – Canada");
    expect(sourceInfoFor({ schemaVersion: 1, status: "built", source: "fdc-sr" })?.licence).toBe(
      "U.S. Public Domain",
    );
  });

  it("rejects malformed datasets instead of guessing", () => {
    expect(() => parseFoodDatabase({})).toThrow();
    expect(() =>
      parseFoodDatabase({ meta: { schemaVersion: 1, status: "built", source: "nope" }, foods: [] }),
    ).toThrow(/source/);
    expect(() =>
      parseFoodDatabase({
        meta: { schemaVersion: 1, status: "built", source: "cnf" },
        foods: [{ ...FOODS[0], per100g: { ...FOODS[0].per100g, calories: "12" } }],
      }),
    ).toThrow(/malformed/);
  });
});

describe("bundled dataset (foods.json)", () => {
  const foods = dataset.foods;

  it("loads through the lazy loader", async () => {
    const db = await loadFoodDatabase();
    expect(db.foods.length).toBe(foods.length);
    expect(db.meta.status).toBe(foods.length > 0 ? "built" : "empty");
  });

  it("records where a built dataset came from", () => {
    if (dataset.meta.status !== "built") return;
    expect(dataset.meta.source).toBeTruthy();
    expect(dataset.meta.sourceVersion).toBeTruthy();
    expect(dataset.meta.retrievedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dataset.meta.count).toBe(foods.length);
    expect(dataset.meta.files?.length).toBeGreaterThan(0);
  });

  it("has unique ids traceable to the declared source", () => {
    const ids = foods.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id.startsWith(`${dataset.meta.source}:`)).toBe(true);
  });

  it("has plausible per-100 g values", () => {
    const bad: string[] = [];
    for (const f of foods) {
      const { calories, proteinG, carbsG, fatG, fiberG } = f.per100g;
      if (calories != null && (calories < 0 || calories > 900)) bad.push(`${f.id} calories ${calories}`);
      for (const [k, v] of Object.entries({ proteinG, carbsG, fatG, fiberG })) {
        if (v != null && v < 0) bad.push(`${f.id} ${k} ${v}`);
      }
      const sum = (proteinG ?? 0) + (carbsG ?? 0) + (fatG ?? 0);
      if (sum > 102) bad.push(`${f.id} P+C+F ${sum}`);
      if (!f.portions.some((p) => p.label === "100 g" && p.grams === 100)) bad.push(`${f.id} no 100 g`);
    }
    expect(bad).toEqual([]);
  });

  it("mostly agrees with 4/4/9 kcal per gram (outliers reported, not fixed)", () => {
    const checked = foods.filter((f) => hasCoreNutrients(f));
    const outliers = checked.filter((f) => {
      const { calories, proteinG, carbsG, fatG } = f.per100g as Record<string, number>;
      const est = 4 * proteinG + 4 * carbsG + 9 * fatG;
      return Math.abs(est - calories) > Math.max(25, calories * 0.2);
    });
    if (outliers.length > 0) {
      console.info(
        `4/4/9 outliers (source values kept as published):\n${outliers
          .map((f) => `  ${f.id} ${f.name}: ${f.per100g.calories} kcal`)
          .join("\n")}`,
      );
    }
    expect(outliers.length).toBeLessThanOrEqual(Math.floor(checked.length * 0.15));
  });

  it("stays reasonably small", async () => {
    const { readFileSync } = await import("node:fs");
    const size = readFileSync(new URL("./foods.json", import.meta.url)).length;
    expect(size).toBeLessThan(400 * 1024);
  });
});

function hasCoreNutrients(f: Food): boolean {
  const { calories, proteinG, carbsG, fatG } = f.per100g;
  return calories != null && proteinG != null && carbsG != null && fatG != null;
}
