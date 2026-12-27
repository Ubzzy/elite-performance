import { describe, expect, it } from "vitest";

import { fromKg, toKg } from "@/lib/domain/units";

import { DEFAULT_SETUPS, describeSide, loadSetup, platesFor, saveSetup } from "./plates";

const lb = DEFAULT_SETUPS.imperial;
const kg = DEFAULT_SETUPS.metric;

describe("plates in pounds", () => {
  it("loads common weights exactly with the fewest plates", () => {
    expect(platesFor(135, lb)).toEqual({ kind: "exact", load: { total: 135, perSide: [45] } });
    expect(platesFor(225, lb)).toEqual({ kind: "exact", load: { total: 225, perSide: [45, 45] } });
    expect(platesFor(185, lb)).toEqual({ kind: "exact", load: { total: 185, perSide: [45, 25] } });
    expect(platesFor(155, lb)).toEqual({ kind: "exact", load: { total: 155, perSide: [45, 10] } });
    expect(platesFor(50, lb)).toEqual({ kind: "exact", load: { total: 50, perSide: [2.5] } });
  });

  it("prefers fewer plates when two ways exist (35 + 5 over 25 + 10 + 5)", () => {
    const r = platesFor(125, lb);
    expect(r).toEqual({ kind: "exact", load: { total: 125, perSide: [35, 5] } });
  });

  it("says when the exact weight can't be loaded, and gives the nearest below and above", () => {
    const r = platesFor(137, lb);
    expect(r.kind).toBe("inexact");
    if (r.kind !== "inexact") return;
    expect(r.below).toEqual({ total: 135, perSide: [45] });
    expect(r.above).toEqual({ total: 140, perSide: [45, 2.5] });
  });

  it("handles the bar alone and weights below the bar", () => {
    expect(platesFor(45, lb)).toEqual({ kind: "bar-only", bar: 45 });
    expect(platesFor(30, lb)).toEqual({ kind: "below-bar", bar: 45 });
    expect(platesFor(null, lb)).toEqual({ kind: "empty" });
    expect(platesFor(0, lb)).toEqual({ kind: "empty" });
  });

  it("a weight logged in pounds and stored in kg gives the same plates after the round trip", () => {
    const shown = fromKg(toKg(315, "imperial"), "imperial");
    expect(platesFor(shown, lb)).toEqual({ kind: "exact", load: { total: 315, perSide: [45, 45, 45] } });
  });
});

describe("plates in kg", () => {
  it("loads common weights exactly", () => {
    expect(platesFor(100, kg)).toEqual({ kind: "exact", load: { total: 100, perSide: [25, 15] } });
    expect(platesFor(60, kg)).toEqual({ kind: "exact", load: { total: 60, perSide: [20] } });
    expect(platesFor(102.5, kg)).toEqual({ kind: "exact", load: { total: 102.5, perSide: [25, 15, 1.25] } });
    expect(platesFor(140, kg)).toEqual({ kind: "exact", load: { total: 140, perSide: [25, 25, 10] } });
  });

  it("an odd weight is inexact with the nearest loads", () => {
    const r = platesFor(101, kg);
    expect(r.kind).toBe("inexact");
    if (r.kind !== "inexact") return;
    expect(r.below?.total).toBe(100);
    expect(r.above?.total).toBe(102.5);
  });

  it("uses only the plates available", () => {
    const r = platesFor(100, { bar: 20, plates: [20, 10] });
    expect(r).toEqual({ kind: "exact", load: { total: 100, perSide: [20, 20] } });
    const none = platesFor(102.5, { bar: 20, plates: [20, 10] });
    expect(none.kind).toBe("inexact");
  });

  it("respects a limited number of pairs", () => {
    const r = platesFor(140, { bar: 20, plates: [20, 10], pairs: { "20": 1 } });
    expect(r.kind).toBe("exact");
    if (r.kind === "exact") expect(r.load.perSide).toEqual([20, 10, 10, 10, 10]);
  });

  it("a lighter bar changes the plates", () => {
    expect(platesFor(35, { ...kg, bar: 15 })).toEqual({ kind: "exact", load: { total: 35, perSide: [10] } });
  });
});

describe("text and the device setting", () => {
  it("groups repeated plates", () => {
    expect(describeSide([45, 45, 10, 2.5])).toBe("2 × 45, 10, 2.5");
  });

  it("remembers the bar and plates per unit, with sensible defaults", () => {
    const m = new Map<string, string>();
    const storage = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
    expect(loadSetup("imperial", storage).bar).toBe(45);
    expect(loadSetup("metric", storage).bar).toBe(20);
    saveSetup("imperial", { bar: 35, plates: [45, 25, 10] }, storage);
    expect(loadSetup("imperial", storage)).toEqual({ bar: 35, plates: [45, 25, 10] });
    expect(loadSetup("metric", storage).bar).toBe(20);
  });
});
