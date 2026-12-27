import { describe, expect, it } from "vitest";

import { getExercise } from "@/lib/domain/training";

import { blend, DEMOS, FLOOR_Y, midFoot, PATTERNS, SEG, solve, type Pattern } from "./demos";

const frames = (p: Pattern) => Array.from({ length: 11 }, (_, i) => solve(blend(p.start, p.end, i / 10)));
const angle = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  (Math.atan2(a.y - b.y, b.x - a.x) * 180) / Math.PI;

describe("exercise demonstrations", () => {
  it("only cover exercises that exist", () => {
    for (const id of Object.keys(DEMOS)) expect(getExercise(id), id).toBeTruthy();
  });

  it("bend the elbow the same way all through the movement", () => {
    for (const [key, p] of Object.entries(PATTERNS) as [string, Pattern][])
      expect(p.start.elbow, key).toBe(p.end.elbow);
  });

  it("keep the hands within arm's reach in every frame", () => {
    for (const [key, p] of Object.entries(PATTERNS) as [string, Pattern][]) {
      for (const pose of [p.start, p.end]) {
        const d = Math.hypot(pose.hand.x, pose.hand.y);
        expect(d, key).toBeLessThanOrEqual(SEG.upperArm * (pose.armView ?? 1) + SEG.forearm + 0.5);
      }
    }
  });

  it("keep feet on the floor and the body above it", () => {
    for (const [key, p] of Object.entries(PATTERNS) as [string, Pattern][]) {
      for (const j of frames(p)) {
        expect(j.ankle.y, key).toBeLessThanOrEqual(FLOOR_Y);
        for (const pt of [j.knee, j.hip, j.shoulder, j.head]) expect(pt.y, key).toBeLessThan(FLOOR_Y);
      }
    }
  });

  it("squat and hinge keep the bar over the middle of the foot", () => {
    for (const key of ["squat", "gobletSquat", "hinge"] as const) {
      const p: Pattern = PATTERNS[key];
      for (const j of frames(p)) {
        const bar = p.scene.onBack ? j.shoulder : j.hand;
        expect(Math.abs(bar.x - midFoot(j)), key).toBeLessThan(key === "gobletSquat" ? 16 : 9);
      }
    }
  });

  it("squat reaches about parallel; the knees travel forward over the foot", () => {
    const j = solve(PATTERNS.squat.end);
    expect(Math.abs(j.hip.y - j.knee.y)).toBeLessThan(10);
    expect(j.knee.x).toBeGreaterThan(j.ankle.x);
    expect(j.knee.x).toBeLessThan(j.toe.x + 8);
  });

  it("hinge bends mostly at the hips, with only a small knee bend", () => {
    const j = solve(PATTERNS.hinge.end);
    const torsoFromVertical = 90 - PATTERNS.hinge.end.torso;
    expect(torsoFromVertical).toBeGreaterThan(40);
    expect(Math.abs(angle(j.ankle, j.knee) - 90)).toBeLessThan(15);
    expect(j.hip.x).toBeLessThan(j.ankle.x);
  });

  it("bench press: straight-ish arms at the top, forearm near vertical at the bottom", () => {
    const top = solve(PATTERNS.bench.start);
    expect(Math.abs(top.hand.x - top.shoulder.x)).toBeLessThan(8);
    const bottom = solve(PATTERNS.bench.end);
    const forearm = Math.abs(angle(bottom.elbow, bottom.hand));
    expect(Math.abs(forearm - 90)).toBeLessThan(15);
    expect(bottom.elbow.y).toBeGreaterThan(bottom.shoulder.y);
  });

  it("overhead press keeps the bar clear of the face on the way up", () => {
    for (const j of frames(PATTERNS.overheadPress)) {
      if (j.hand.y < j.head.y + 10 && j.hand.y > j.head.y - 12) expect(j.hand.x - j.head.x).toBeGreaterThan(10);
    }
  });

  it("overhead press locks out over the middle of the foot", () => {
    const j = solve(PATTERNS.overheadPress.end);
    expect(j.hand.y).toBeLessThan(j.head.y - 10);
    expect(Math.abs(j.hand.x - midFoot(j))).toBeLessThan(10);
  });

  it("curl keeps the elbows near the sides all the way", () => {
    for (const j of frames(PATTERNS.curl)) expect(Math.abs(j.elbow.x - j.shoulder.x)).toBeLessThan(9);
    const top = solve(PATTERNS.curl.end);
    expect(top.hand.y).toBeLessThan(top.elbow.y);
  });

  it("bent-over row keeps the bar near the mid-foot and pulls it to the torso", () => {
    for (const j of frames(PATTERNS.bentRow)) expect(Math.abs(j.hand.x - midFoot(j))).toBeLessThan(14);
    const top = solve(PATTERNS.bentRow.end);
    expect(top.elbow.y).toBeLessThan(top.hand.y);
  });

  it("row finishes with the hand at the torso and the elbow behind it", () => {
    const j = solve(PATTERNS.row.end);
    expect(j.elbow.x).toBeLessThan(j.shoulder.x + 4);
    expect(j.hand.y).toBeGreaterThan(j.shoulder.y);
  });

  it("pulldown starts with the arms overhead and ends at the upper chest", () => {
    const s = solve(PATTERNS.pulldown.start);
    expect(s.hand.y).toBeLessThan(s.head.y);
    const e = solve(PATTERNS.pulldown.end);
    expect(e.hand.y).toBeGreaterThan(e.shoulder.y - 4);
    expect(e.hand.y).toBeLessThan(e.shoulder.y + 16);
    expect(e.elbow.y).toBeGreaterThan(e.hand.y);
  });
});
