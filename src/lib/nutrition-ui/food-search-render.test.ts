/**
 * Server-render smoke tests for the food search UI and provenance badges.
 * The food below is a synthetic fixture; its numbers are not nutrition data.
 */
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FoodSearch, PortionPicker } from "@/components/nutrition/food-search";
import { MealList } from "@/components/nutrition/meal-list";
import type { Food } from "@/lib/domain/nutrition/foods";
import type { FoodEntry } from "@/lib/types";

import { groupBySlot } from "./entries";

const food: Food = {
  id: "test:1",
  name: "Test oats",
  group: "grains",
  per100g: { calories: 400, proteinG: 12, carbsG: 60, fatG: 7, fiberG: null },
  portions: [
    { label: "1 cup", grams: 80 },
    { label: "100 g", grams: 100 },
  ],
};

const noop = () => undefined;
const asyncNoop = async () => undefined;

const base: Omit<FoodEntry, "id" | "source" | "isEstimate" | "name"> = {
  userId: "u",
  eatenOn: "2026-12-26",
  meal: "breakfast",
  savedMealId: null,
  foodRef: null,
  portionGrams: null,
  createdAt: "2026-12-26T08:00:00.000Z",
  calories: 100,
  proteinG: 5,
  carbsG: 10,
  fatG: 2,
  fiberG: 1,
};

describe("food search render", () => {
  it("shows a clean empty-database state", () => {
    const html = renderToStaticMarkup(
      h(FoodSearch, {
        db: { meta: { schemaVersion: 1, status: "empty", source: null }, foods: [] },
        loading: false,
        error: false,
        onRetry: noop,
        defaultSlot: "lunch",
        onAdd: asyncNoop,
      }),
    );
    expect(html).toContain("Search foods");
    expect(html).toContain("isn&#x27;t available yet");
    expect(html).toContain("disabled");
  });

  it("previews macros for the default portion and flags missing nutrients", () => {
    const html = renderToStaticMarkup(
      h(PortionPicker, { food, defaultSlot: "breakfast", onCancel: noop, onAdd: asyncNoop }),
    );
    expect(html).toContain("Test oats");
    expect(html).toContain("Verified · database");
    expect(html).toContain("1 cup (80 g)");
    expect(html).toContain("320 kcal");
    expect(html).toContain("Fibre –");
    expect(html).toContain("doesn&#x27;t list fibre");
    expect(html).not.toMatch(/NaN|undefined/);
  });

  it("badges every entry with where its numbers came from", () => {
    const entries: FoodEntry[] = [
      {
        ...base,
        id: "a",
        name: "From db",
        source: "database",
        isEstimate: false,
        foodRef: "test:1",
        portionGrams: 80,
      },
      { ...base, id: "b", name: "From label", source: "label", isEstimate: false },
      { ...base, id: "c", name: "Guess", source: "estimate", isEstimate: true },
      { ...base, id: "d", name: "Typed", source: "user", isEstimate: false },
      { ...base, id: "e", name: "Legacy", source: null, isEstimate: true },
    ];
    const html = renderToStaticMarkup(
      h(MealList, {
        bySlot: groupBySlot(entries),
        yesterdayBySlot: groupBySlot([]),
        busyId: null,
        onDelete: noop,
        onSaveAsMeal: noop,
        onCopySlot: noop,
        copyingSlot: null,
      }),
    );
    for (const label of ["Verified · database", "Verified · label", "User-entered"]) {
      expect(html).toContain(`Source: </span>${label}`);
    }
    expect(html.match(/Source: <\/span>Estimate/g)).toHaveLength(2);
    expect(html).toContain("80 g · 100 kcal");
  });
});
