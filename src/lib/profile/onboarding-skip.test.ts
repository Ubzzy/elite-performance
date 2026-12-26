import { describe, expect, it } from "vitest";

import { getExercise, generatePlan } from "@/lib/domain/training";
import { calculateTargets } from "@/lib/domain/nutrition";

import { draftFromInput, resolveDraft } from "./draft";
import { defaultProfileInput } from "./schema";

/**
 * Onboarding with every optional field left empty (no name, age, height,
 * weight, body fat, sleep, limitations, diet or allergies) must still save and
 * produce a usable plan and generic nutrition targets. This follows the same
 * path as the onboarding flow's finish step.
 */
describe("onboarding with every optional field skipped", () => {
  const resolved = resolveDraft(draftFromInput(defaultProfileInput()));

  it("passes validation", () => {
    expect(resolved.ok).toBe(true);
  });

  it("yields a valid training plan", () => {
    if (!resolved.ok) throw new Error("draft did not resolve");
    const input = { ...resolved.input, onboardingComplete: true };
    const plan = generatePlan(input);
    const training = plan.days.filter((d) => d.kind === "training");
    expect(training).toHaveLength(input.trainingDays.length);
    expect(plan.rationale.length).toBeGreaterThan(0);
    for (const day of training) {
      expect(day.exercises.length).toBeGreaterThan(0);
      for (const pe of day.exercises) {
        expect(getExercise(pe.exerciseId), pe.exerciseId).toBeDefined();
        expect(pe.sets).toBeGreaterThan(0);
        expect(pe.repMin).toBeGreaterThan(0);
        expect(pe.repMax).toBeGreaterThanOrEqual(pe.repMin);
        expect(pe.targetRir).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("yields generic but sensible nutrition targets", () => {
    if (!resolved.ok) throw new Error("draft did not resolve");
    const t = calculateTargets(resolved.input);
    expect(t.basis.method).not.toBe("mifflin_st_jeor");
    for (const v of [t.calories, t.proteinG, t.carbsG, t.fatG, t.waterMl]) {
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThan(0);
    }
  });
});
