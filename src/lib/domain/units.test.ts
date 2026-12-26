import { describe, expect, it } from "vitest";
import {
  formatHeight,
  formatLength,
  formatVolume,
  formatWeight,
  fromCm,
  fromKg,
  fromMl,
  kgToLb,
  lbToKg,
  roundTo,
  toCm,
  toKg,
  toMl,
  unitLabels,
} from "./units";

describe("raw conversions", () => {
  it("converts kg and lb both ways", () => {
    expect(kgToLb(1)).toBeCloseTo(2.20462, 5);
    expect(lbToKg(100)).toBeCloseTo(45.359237, 6);
    expect(lbToKg(kgToLb(83.4))).toBeCloseTo(83.4, 10);
  });
});

describe("input → metric", () => {
  it("toKg", () => {
    expect(toKg(80, "metric")).toBe(80);
    expect(toKg(225, "imperial")).toBe(102.06); // 225 × 0.45359237 = 102.058...
  });
  it("toCm", () => {
    expect(toCm(180, "metric")).toBe(180);
    expect(toCm(70, "imperial")).toBe(177.8); // 70 × 2.54
  });
  it("toMl", () => {
    expect(toMl(500, "metric")).toBe(500);
    expect(toMl(16, "imperial")).toBe(473); // 16 × 29.5735 = 473.18
  });
});

describe("metric → user units", () => {
  it("fromKg / fromCm / fromMl", () => {
    expect(fromKg(100, "imperial")).toBe(220.5); // 220.462
    expect(fromKg(100, "metric")).toBe(100);
    expect(fromCm(2.54, "imperial")).toBe(1);
    expect(fromMl(1000, "imperial")).toBe(33.8); // 33.814
    expect(fromMl(999.6, "metric")).toBe(1000);
  });
});

describe("formatting", () => {
  it("formatWeight", () => {
    expect(formatWeight(80, "metric")).toBe("80 kg");
    expect(formatWeight(82.25, "metric")).toBe("82.3 kg");
    expect(formatWeight(80, "imperial")).toBe("176.4 lb"); // 176.37
    expect(formatWeight(null, "metric")).toBe("—");
    expect(formatWeight(Number.NaN, "imperial")).toBe("—");
  });
  it("formatLength", () => {
    expect(formatLength(81.5, "metric")).toBe("81.5 cm");
    expect(formatLength(81.5, "imperial")).toBe("32.1 in"); // 32.087
    expect(formatLength(undefined, "metric")).toBe("—");
  });
  it("formatHeight", () => {
    expect(formatHeight(180, "metric")).toBe("180 cm");
    expect(formatHeight(180, "imperial")).toBe("5′ 11″"); // 70.87 in → 71 in
    expect(formatHeight(182.88, "imperial")).toBe("6′ 0″");
  });
  it("formatVolume", () => {
    expect(formatVolume(750, "metric")).toBe("750 ml");
    expect(formatVolume(2500, "metric")).toBe("2.5 L");
    expect(formatVolume(3000, "metric")).toBe("3 L");
    expect(formatVolume(2500, "imperial")).toBe("85 fl oz"); // 84.5 → 85
    expect(formatVolume(null, "imperial")).toBe("—");
  });
  it("roundTo avoids negative zero and binary noise", () => {
    expect(Object.is(roundTo(-0.0001, 1), 0)).toBe(true);
    expect(roundTo(1.005, 2)).toBe(1.01);
  });
  it("unitLabels", () => {
    expect(unitLabels("imperial").weight).toBe("lb");
    expect(unitLabels("metric").volume).toBe("ml");
  });
});
