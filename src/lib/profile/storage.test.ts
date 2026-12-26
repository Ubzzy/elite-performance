import { describe, expect, it } from "vitest";

import { draftFromInput } from "./draft";
import { defaultProfileInput } from "./schema";
import { onboardingStorageKey, parseStoredOnboarding, serializeOnboarding } from "./storage";

const base = defaultProfileInput();

describe("onboarding storage", () => {
  it("scopes the key to the user", () => {
    expect(onboardingStorageKey("a")).not.toBe(onboardingStorageKey("b"));
  });

  it("round-trips a draft and step", () => {
    const draft = draftFromInput({ ...base, goal: "fat_loss", trainingDays: [2, 4] });
    draft.text.weight = "8"; // half-typed
    const restored = parseStoredOnboarding(serializeOnboarding({ step: 3, draft }), base, 4);
    expect(restored?.step).toBe(3);
    expect(restored?.draft.input.goal).toBe("fat_loss");
    expect(restored?.draft.input.trainingDays).toEqual([2, 4]);
    expect(restored?.draft.text.weight).toBe("8");
  });

  it("ignores missing, malformed or foreign data", () => {
    expect(parseStoredOnboarding(null, base, 4)).toBeNull();
    expect(parseStoredOnboarding("{not json", base, 4)).toBeNull();
    expect(parseStoredOnboarding(JSON.stringify({ version: 99 }), base, 4)).toBeNull();
  });

  it("drops invalid fields and keeps the base value", () => {
    const raw = JSON.stringify({
      version: 1,
      step: 1,
      draft: {
        input: { goal: "bulk", sessionMinutes: 75, equipment: ["laser"], extra: 1 },
        text: { age: 42 },
        customSession: false,
      },
    });
    const restored = parseStoredOnboarding(raw, base, 4);
    expect(restored?.draft.input.goal).toBe(base.goal);
    expect(restored?.draft.input.sessionMinutes).toBe(75);
    expect(restored?.draft.input.equipment).toEqual(base.equipment);
    expect(restored?.draft.input).not.toHaveProperty("extra");
    expect(restored?.draft.text.age).toBe("");
  });

  it("never restores consent or completion from storage", () => {
    const draft = draftFromInput({ ...base, aiConsent: true, onboardingComplete: true });
    const restored = parseStoredOnboarding(serializeOnboarding({ step: 0, draft }), base, 4);
    expect(restored?.draft.input.aiConsent).toBe(false);
    expect(restored?.draft.input.onboardingComplete).toBe(false);
  });

  it("clamps the step", () => {
    const raw = serializeOnboarding({ step: 9, draft: draftFromInput(base) });
    expect(parseStoredOnboarding(raw, base, 4)?.step).toBe(4);
  });
});
