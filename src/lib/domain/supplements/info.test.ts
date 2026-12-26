import { describe, expect, it } from "vitest";
import type { SupplementKind } from "@/lib/types";
import { DEFAULT_SUPPLEMENT_DOSES, GENERAL_SUPPLEMENT_DISCLAIMER, SUPPLEMENT_INFO } from "./info";

const KINDS: SupplementKind[] = ["protein", "creatine", "electrolytes", "other"];

describe("SUPPLEMENT_INFO", () => {
  it("has complete entries with cautions for every kind", () => {
    for (const k of KINDS) {
      const info = SUPPLEMENT_INFO[k];
      expect(info.title).not.toBe("");
      expect(info.summary).not.toBe("");
      expect(info.typicalUse.length).toBeGreaterThan(0);
      expect(info.evidenceNotes.length).toBeGreaterThan(0);
      expect(info.cautions.length).toBeGreaterThan(0);
      expect(DEFAULT_SUPPLEMENT_DOSES[k]).not.toBe("");
    }
  });
  it("states the key guidance from the spec", () => {
    expect(SUPPLEMENT_INFO.creatine.typicalUse.join(" ")).toMatch(/3–5 g/);
    expect(SUPPLEMENT_INFO.creatine.typicalUse.join(" ")).toMatch(/Timing is not essential/);
    expect(SUPPLEMENT_INFO.creatine.cautions.join(" ")).toMatch(/kidney/);
    expect(SUPPLEMENT_INFO.protein.evidenceNotes.join(" ")).toMatch(/Total daily protein/);
    expect(SUPPLEMENT_INFO.electrolytes.summary).toMatch(/sweat.*long.*heat.*eat/);
    expect(SUPPLEMENT_INFO.other.cautions.join(" ")).toMatch(/third-party tested/);
    expect(GENERAL_SUPPLEMENT_DISCLAIMER).toMatch(/not medical advice/);
  });
});
