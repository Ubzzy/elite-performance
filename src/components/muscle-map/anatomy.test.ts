import { describe, expect, it } from "vitest";

import { MUSCLE_GROUPS } from "@/lib/types";

import { ANATOMY, mirrorPath, VIEWBOX } from "./anatomy";

const allRegions = [...ANATOMY.front, ...ANATOMY.back];

/** Every coordinate pair in an absolute M/L/C/Q path. */
function points(d: string): [number, number][] {
  const nums = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) out.push([nums[i], nums[i + 1]]);
  return out;
}

describe("ANATOMY", () => {
  it("maps every muscle group to at least one region", () => {
    const covered = new Set(allRegions.map((r) => r.muscle));
    for (const m of MUSCLE_GROUPS) expect(covered.has(m), m).toBe(true);
  });

  it("only uses valid muscle groups", () => {
    const valid = new Set<string>(MUSCLE_GROUPS);
    for (const r of allRegions) expect(valid.has(r.muscle), r.id).toBe(true);
  });

  it("has unique region ids", () => {
    const ids = allRegions.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("uses non-empty path strings that start with M", () => {
    const paths = [
      ...allRegions.map((r) => r.d),
      ...ANATOMY.outline.front,
      ...ANATOMY.outline.back,
      ...ANATOMY.details.front,
      ...ANATOMY.details.back,
    ];
    for (const d of paths) {
      expect(d.length).toBeGreaterThan(10);
      expect(d.startsWith("M")).toBe(true);
      expect(d).toMatch(/^[MLCQZ0-9.,\s-]+$/);
    }
  });

  it("keeps every shape inside the viewBox", () => {
    for (const r of allRegions) {
      for (const [x, y] of points(r.d)) {
        expect(x, r.id).toBeGreaterThanOrEqual(0);
        expect(x, r.id).toBeLessThanOrEqual(VIEWBOX.width);
        expect(y, r.id).toBeGreaterThanOrEqual(0);
        expect(y, r.id).toBeLessThanOrEqual(VIEWBOX.height);
      }
    }
  });

  it("is symmetric: every left region has a mirrored right twin", () => {
    for (const view of ["front", "back"] as const) {
      const regions = ANATOMY[view];
      const lefts = regions.filter((r) => r.side === "left");
      const rights = regions.filter((r) => r.side === "right");
      expect(lefts.length).toBe(rights.length);
      for (const l of lefts) {
        const twin = rights.find((r) => r.id === l.id.replace(/-left$/, "-right"));
        expect(twin, l.id).toBeDefined();
        expect(twin!.muscle).toBe(l.muscle);
        expect(mirrorPath(l.d)).toBe(mirrorPath(mirrorPath(twin!.d)));
      }
    }
  });

  it("puts the figure's right on the viewer's left in the front view and the reverse on the back", () => {
    const frontRight = ANATOMY.front.find((r) => r.side === "right")!;
    const backLeft = ANATOMY.back.find((r) => r.side === "left")!;
    const avgX = (d: string) => {
      const p = points(d);
      return p.reduce((s, [x]) => s + x, 0) / p.length;
    };
    expect(avgX(frontRight.d)).toBeLessThan(100);
    expect(avgX(backLeft.d)).toBeLessThan(100);
  });

  it("draws back-only muscles on the back and front-only muscles on the front", () => {
    const front = new Set(ANATOMY.front.map((r) => r.muscle));
    const back = new Set(ANATOMY.back.map((r) => r.muscle));
    for (const m of ["chest", "upper_chest", "front_delts", "biceps", "abs", "quads", "adductors"] as const) {
      expect(front.has(m), m).toBe(true);
    }
    for (const m of [
      "rear_delts",
      "upper_back",
      "lats",
      "triceps",
      "lower_back",
      "glutes",
      "hamstrings",
    ] as const) {
      expect(back.has(m), m).toBe(true);
    }
    expect(back.has("calves")).toBe(true);
  });

  it("mirrors coordinates across the centre line", () => {
    expect(mirrorPath("M 10 20 C 30 40, 50 60, 70 80 Z")).toBe("M 190 20 C 170 40 150 60 130 80 Z");
  });
});
