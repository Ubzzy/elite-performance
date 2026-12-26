import { describe, expect, it } from "vitest";

import type { Food } from "@/lib/domain/nutrition/foods";

import { buildEntry } from "./entries";
import {
  databaseEntryData,
  gramsForChoice,
  GRAMS_PORTION,
  missingNutrientsText,
  provenanceOf,
  PROVENANCE_CATEGORY,
  PROVENANCE_HINT,
  PROVENANCE_LABEL,
  PROVENANCE_PARTS,
} from "./food-log";

// Synthetic test food; the numbers are made up and are not nutrition data.
const food: Food = {
  id: "test:42",
  name: "Test food",
  group: "other",
  per100g: { calories: 200, proteinG: 20, carbsG: 10, fatG: 8, fiberG: null },
  portions: [
    { label: "1 piece", grams: 30 },
    { label: "100 g", grams: 100 },
  ],
};

const ctx = {
  id: "e",
  userId: "u",
  eatenOn: "2026-12-26",
  meal: "lunch" as const,
  createdAt: "2026-12-26T12:00:00.000Z",
};

describe("provenance", () => {
  it("uses source, falling back to isEstimate for older entries", () => {
    expect(provenanceOf({ source: "database", isEstimate: false })).toBe("database");
    expect(provenanceOf({ source: null, isEstimate: true })).toBe("estimate");
    expect(provenanceOf({ source: null, isEstimate: false })).toBe("user");
    expect(Object.values(PROVENANCE_LABEL)).toEqual([
      "Verified · database",
      "Verified · label",
      "Estimate",
      "User-entered",
    ]);
  });

  it("names the provenance category first and keeps parts, label and hint in step", () => {
    expect(PROVENANCE_CATEGORY).toEqual({
      database: "verified",
      label: "verified",
      estimate: "estimate",
      user: "user",
    });
    const hintStart = { verified: "Verified:", estimate: "Estimated:", user: "User-entered:" } as const;
    for (const src of ["database", "label", "estimate", "user"] as const) {
      const { category, detail } = PROVENANCE_PARTS[src];
      expect(PROVENANCE_LABEL[src]).toBe(detail ? `${category} · ${detail}` : category);
      expect(PROVENANCE_HINT[src].startsWith(hintStart[PROVENANCE_CATEGORY[src]])).toBe(true);
    }
  });
});

describe("gramsForChoice", () => {
  it("multiplies portion grams by quantity, or takes grams directly", () => {
    expect(gramsForChoice(food, { portion: "0", quantity: 2.5 })).toBe(75);
    expect(gramsForChoice(food, { portion: GRAMS_PORTION, quantity: 42.26 })).toBe(42.3);
    expect(gramsForChoice(food, { portion: "0", quantity: null })).toBe(0);
    expect(gramsForChoice(food, { portion: "9", quantity: 1 })).toBe(0);
    expect(gramsForChoice(food, { portion: "0", quantity: -1 })).toBe(0);
  });
});

describe("databaseEntryData", () => {
  it("builds a database-sourced entry with foodRef and portion grams", () => {
    const { data, macros } = databaseEntryData(food, 150);
    expect(macros.incomplete).toBe(true);
    const entry = buildEntry(ctx, data);
    expect(entry).toMatchObject({
      name: "Test food",
      source: "database",
      isEstimate: false,
      foodRef: "test:42",
      portionGrams: 150,
      calories: 300,
      proteinG: 30,
      carbsG: 15,
      fatG: 12,
      fiberG: 0,
    });
  });

  it("describes missing nutrients", () => {
    expect(missingNutrientsText(["fiberG"])).toBe("fibre");
    expect(missingNutrientsText(["carbsG", "fatG", "fiberG"])).toBe("carbs, fat and fibre");
  });
});
