import { describe, expect, it } from "vitest";
import type { SupplementKind } from "@/lib/types";
import { DEFAULT_SUPPLEMENT_DOSES, GENERAL_SUPPLEMENT_DISCLAIMER, SUPPLEMENT_INFO } from "./info";

const KINDS: SupplementKind[] = [
  "protein",
  "creatine",
  "electrolytes",
  "caffeine",
  "vitamin_mineral",
  "other",
];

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
  it("gives conservative caffeine guidance with Health Canada limits", () => {
    const c = SUPPLEMENT_INFO.caffeine;
    const all = [c.summary, ...c.typicalUse, ...c.evidenceNotes, ...c.cautions].join(" ");
    expect(all).toMatch(/Health Canada/);
    expect(all).toMatch(/400 mg/);
    expect(all).toMatch(/300 mg/);
    expect(all).toMatch(/body weight/);
    expect(all).toMatch(/sleep/);
    expect(all).toMatch(/anxiety/);
    expect(all).toMatch(/heart/);
    expect(all).toMatch(/medication/);
    expect(c.evidenceNotes.join(" ")).toMatch(/may modestly improve endurance/);
  });
  it("frames vitamins and minerals as food first and professional-led", () => {
    const v = SUPPLEMENT_INFO.vitamin_mineral;
    const all = [v.summary, ...v.typicalUse, ...v.evidenceNotes, ...v.cautions].join(" ");
    expect(v.summary).toMatch(/shortfall/);
    expect(all).toMatch(/[Ff]ood first/);
    expect(all).toMatch(/[Vv]itamin D.*Canada.*winter/);
    expect(all).toMatch(/fat-soluble/);
    expect(all).toMatch(/iron/i);
    expect(all).toMatch(/eight-digit NPN/);
    expect(all).toMatch(/healthcare provider/);
  });
});

describe("supplement sources", () => {
  it("cites only sources from the verified registry", async () => {
    const { isKnownSourceId } = await import("@/lib/research/sources");
    for (const k of KINDS) {
      const ids = SUPPLEMENT_INFO[k].sourceIds;
      expect(ids.length).toBeGreaterThan(0);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(isKnownSourceId(id)).toBe(true);
    }
  });
});
