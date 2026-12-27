import { describe, expect, it } from "vitest";

import { isKnownSourceId } from "@/lib/research/sources";

import { NUTRIENT_AGE_NOTE, NUTRIENTS } from "./nutrients";

describe("vitamin and mineral cards", () => {
  it("has the eight cards, each complete and backed by registry sources", () => {
    expect(NUTRIENTS.map((n) => n.id)).toEqual([
      "vitamin_d",
      "vitamin_b12",
      "iron",
      "magnesium",
      "zinc",
      "calcium",
      "iodine",
      "multivitamin",
    ]);
    for (const n of NUTRIENTS) {
      expect(n.purpose.length).toBeGreaterThan(20);
      expect(n.claim.length).toBeGreaterThan(20);
      expect(n.benefit.length).toBeGreaterThan(40);
      expect(n.usage.length).toBeGreaterThan(0);
      expect(n.careful.length).toBeGreaterThan(0);
      expect(n.canada.length).toBeGreaterThan(30);
      expect(n.sourceIds.length).toBeGreaterThan(0);
      for (const id of n.sourceIds) expect(isKnownSourceId(id)).toBe(true);
      // Every card cites a Health Canada page and a US government (NIH) page or Canadian guidance.
      expect(n.sourceIds.some((id) => id.startsWith("health-canada"))).toBe(true);
    }
  });

  it("states an upper limit wherever one exists, and B12's lack of one", () => {
    for (const n of NUTRIENTS.filter((x) => x.id !== "multivitamin")) {
      expect(n.usage.join(" ")).toMatch(/upper limit/i);
    }
  });

  it("says which ages the values are for, and what changes from 51", () => {
    expect(NUTRIENT_AGE_NOTE).toMatch(/adults 19 to 50/);
    expect(NUTRIENT_AGE_NOTE).toMatch(/from age 51/i);
    expect(NUTRIENT_AGE_NOTE).toMatch(/not a suggested dose/);
    for (const n of NUTRIENTS.filter((x) => x.usage.join(" ").match(/Daily need:/))) {
      expect(n.from51, n.id).toBeTruthy();
    }
    const calcium = NUTRIENTS.find((n) => n.id === "calcium")!;
    expect(calcium.from51).toMatch(/2,000 mg/);
  });

  it("never suggests iron without a test, and warns about children", () => {
    const iron = NUTRIENTS.find((n) => n.id === "iron")!;
    const text = [iron.benefit, ...iron.usage, ...iron.careful].join(" ");
    expect(text).toMatch(/blood test/);
    expect(text).toMatch(/Don't take iron without a test/);
    expect(text).toMatch(/children under 6/);
  });

  it("names medicine interactions and pregnancy where the sources do", () => {
    for (const id of ["iron", "iodine", "vitamin_b12", "multivitamin"] as const) {
      const n = NUTRIENTS.find((x) => x.id === id)!;
      expect([n.benefit, ...n.usage, ...n.careful, n.canada].join(" ")).toMatch(/pregnan/i);
    }
    for (const n of NUTRIENTS.filter((x) => x.id !== "vitamin_b12")) {
      expect(n.careful.join(" ")).toMatch(/interact|weaken|interfere|lower/i);
    }
  });
});
