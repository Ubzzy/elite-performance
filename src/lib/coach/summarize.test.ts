import { describe, expect, it } from "vitest";

import type { SessionWithSets, WorkoutSet } from "@/lib/types";

import { capText, summarizeContext, SUMMARY_MAX_CHARS } from "./summarize";
import { demoContext, emptyContext, SECRET_NAME, SECRET_NOTE } from "./test-fixtures";

describe("summarizeContext", () => {
  it("summarizes the demo data under the cap without names or notes", async () => {
    const { data } = await demoContext();
    expect(data.profile.displayName).toBe(SECRET_NAME);
    const s = summarizeContext(data);
    expect(s.length).toBeLessThanOrEqual(SUMMARY_MAX_CHARS);
    expect(s).not.toContain(SECRET_NAME);
    expect(s).not.toContain("Zebediah");
    expect(s).not.toContain(SECRET_NOTE);
    expect(s).not.toContain(data.profile.id);
    for (const heading of [
      "PROFILE",
      "ACTIVE PLAN",
      "TRAINING, LAST 14 DAYS",
      "WEEKLY VOLUME",
      "READINESS",
      "NUTRITION",
      "BODYWEIGHT",
    ]) {
      expect(s).toContain(heading);
    }
    expect(s).toContain("goal recomposition");
    expect(s).toContain("Barbell Bench Press");
    // The demo has a deliberate bench plateau.
    expect(s).toMatch(/Stalled: [^\n]*Barbell Bench Press/);
    expect(s).toContain(`protein ${Math.round(data.targets!.proteinG)} g`);
  });

  it("stays under the hard cap with an oversized history", async () => {
    const { data } = await demoContext();
    const template = data.sessions[0];
    const many: SessionWithSets[] = Array.from({ length: 200 }, (_, i) => ({
      session: { ...template.session, id: `s${i}`, title: "X".repeat(200) },
      sets: Array.from({ length: 60 }, (_, j): WorkoutSet => ({
        ...template.sets[0],
        id: `s${i}-${j}`,
        exerciseId: [
          "barbell-bench-press",
          "lat-pulldown",
          "leg-press",
          "goblet-squat",
          "dumbbell-curl",
          "plank",
          "push-up",
          "pull-up",
        ][j % 8],
      })),
    }));
    const s = summarizeContext({ ...data, sessions: many });
    expect(s.length).toBeLessThanOrEqual(SUMMARY_MAX_CHARS);
  });

  it("says when data is missing instead of inventing it", () => {
    const s = summarizeContext(
      emptyContext({ profile: { ...emptyContext().profile, nutritionEnabled: false } }),
    );
    expect(s).toContain("No active plan.");
    expect(s).toContain("No completed sessions logged in the last 14 days.");
    expect(s).toContain("No recovery check-ins");
    expect(s).toContain("Nutrition tracking is off.");
    expect(s).toContain("No weigh-ins");
  });
});

describe("capText", () => {
  it("cuts on a line boundary and marks the truncation", () => {
    const text = Array.from({ length: 100 }, (_, i) => `line ${i} ${"x".repeat(50)}`).join("\n");
    const out = capText(text, 500);
    expect(out.length).toBeLessThanOrEqual(500);
    expect(out.endsWith("[summary truncated]")).toBe(true);
    expect(capText("short", 500)).toBe("short");
  });
});
