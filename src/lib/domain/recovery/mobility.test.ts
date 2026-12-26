import { describe, expect, it } from "vitest";
import { MOBILITY_AREAS, MOBILITY_ROUTINES, areasForFocus, suggestMobility } from "./mobility";

describe("MOBILITY_ROUTINES", () => {
  it("covers every area with 2–4 drills and 5–10 minutes", () => {
    for (const area of MOBILITY_AREAS) {
      const r = MOBILITY_ROUTINES[area];
      expect(r.area).toBe(area);
      expect(r.drills.length).toBeGreaterThanOrEqual(2);
      expect(r.drills.length).toBeLessThanOrEqual(4);
      expect(r.totalMinutes).toBeGreaterThanOrEqual(5);
      expect(r.totalMinutes).toBeLessThanOrEqual(10);
      expect(r.totalMinutes).toBe(r.drills.reduce((s, d) => s + d.minutes, 0));
      for (const d of r.drills) {
        expect(d.instructions.length).toBeGreaterThanOrEqual(2);
        expect(d.dose).not.toBe("");
      }
    }
  });
  it("uses unique drill ids", () => {
    const ids = MOBILITY_AREAS.flatMap((a) => MOBILITY_ROUTINES[a].drills.map((d) => d.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("areasForFocus", () => {
  it("maps common focus words", () => {
    expect(areasForFocus("Lower body")).toEqual(["hips", "ankles", "hip_flexors"]);
    expect(areasForFocus("push day")).toEqual(["shoulders", "thoracic_spine"]);
    expect(areasForFocus("Deadlifts")).toEqual(["hamstrings", "hips"]);
    expect(areasForFocus("easy run")).toEqual(["ankles", "hip_flexors", "hamstrings"]);
    expect(areasForFocus("hip flexors")).toEqual(["hip_flexors"]);
    expect(areasForFocus("thoracic_spine")).toEqual(["thoracic_spine"]);
  });
  it("matches at word starts only and falls back to defaults", () => {
    expect(areasForFocus("tomorrow")).toEqual(["thoracic_spine", "hips"]);
    expect(areasForFocus("")).toEqual(["thoracic_spine", "hips"]);
    expect(areasForFocus(undefined)).toEqual(["thoracic_spine", "hips"]);
  });
});

describe("suggestMobility", () => {
  it("returns a short default routine picked round-robin", () => {
    const s = suggestMobility();
    expect(s.drills.map((d) => d.id)).toEqual(["open-book", "ninety-ninety", "cat-cow", "deep-squat-hold"]);
    expect(s.areas).toEqual(["thoracic_spine", "hips"]);
    expect(s.title).toBe("Mobility: upper back & hips");
    expect(s.totalMinutes).toBe(7); // 2 + 2 + 1 + 2
    expect(s.note).toMatch(/comfortable range/);
  });
  it("follows the next-day focus and the limit", () => {
    const s = suggestMobility({ nextDayFocus: "legs", limit: 3 });
    expect(s.drills.map((d) => d.area)).toEqual(["hips", "ankles", "hip_flexors"]);
    expect(s.title).toBe("Mobility: hips, ankles & hip flexors");
  });
  it("keeps it gentler and shorter when very sore", () => {
    const s = suggestMobility({ soreness: 5, limit: 6 });
    expect(s.drills).toHaveLength(3);
    expect(s.note).toMatch(/sore/);
  });
  it("clamps silly limits and stays within ~10 minutes", () => {
    expect(suggestMobility({ limit: 0 }).drills).toHaveLength(1);
    const big = suggestMobility({ limit: 99, nextDayFocus: "full body" });
    expect(big.drills).toHaveLength(6);
    expect(big.totalMinutes).toBeLessThanOrEqual(12);
  });
  it("only lists areas that actually have drills", () => {
    const s = suggestMobility({ nextDayFocus: "full body", limit: 2 });
    expect(s.areas).toEqual(["hips", "thoracic_spine"]);
  });
});
