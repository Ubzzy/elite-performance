import { describe, expect, it } from "vitest";

import type { ProfileInput } from "@/lib/types";

import {
  changeDraftUnits,
  clearFields,
  draftFromInput,
  parseNumber,
  pickErrors,
  resolveDraft,
  type ProfileDraft,
} from "./draft";
import { defaultProfileInput } from "./schema";

const draftOf = (patch: Partial<ProfileInput> = {}) => draftFromInput({ ...defaultProfileInput(), ...patch });

const withText = (d: ProfileDraft, text: Partial<ProfileDraft["text"]>): ProfileDraft => ({
  ...d,
  text: { ...d.text, ...text },
});

describe("parseNumber", () => {
  it("treats empty as null and accepts comma decimals", () => {
    expect(parseNumber("  ")).toEqual({ value: null });
    expect(parseNumber("72,5")).toEqual({ value: 72.5 });
    expect(parseNumber(".5")).toEqual({ value: 0.5 });
  });

  it("rejects non-numbers", () => {
    expect(parseNumber("abc")).toHaveProperty("error");
    expect(parseNumber("1e3")).toHaveProperty("error");
    expect(parseNumber("1.2.3")).toHaveProperty("error");
  });
});

describe("draftFromInput", () => {
  it("shows stored metric values in imperial when the user prefers it", () => {
    const d = draftOf({ units: "imperial", heightCm: 180, weightKg: 80 });
    expect(d.text.heightFt).toBe("5");
    expect(d.text.heightIn).toBe("11");
    expect(d.text.weight).toBe("176.4");
  });

  it("marks non-preset session lengths as custom", () => {
    expect(draftOf({ sessionMinutes: 60 }).customSession).toBe(false);
    expect(draftOf({ sessionMinutes: 50 }).customSession).toBe(true);
  });
});

describe("resolveDraft", () => {
  it("resolves an untouched default draft (all optional fields empty)", () => {
    const r = resolveDraft(draftOf());
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.input.age).toBeNull();
      expect(r.input.weightKg).toBeNull();
      expect(r.input.displayName).toBeNull();
    }
  });

  it("converts imperial entries to metric", () => {
    const d = withText(draftOf({ units: "imperial" }), { heightFt: "5", heightIn: "10", weight: "180" });
    const r = resolveDraft(d);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.input.heightCm).toBe(177.8);
      expect(r.input.weightKg).toBe(81.65);
    }
  });

  it("round-trips metric values exactly", () => {
    const r = resolveDraft(draftOf({ heightCm: 172.5, weightKg: 68.4, age: 41, bodyFatPct: 19.5 }));
    expect(r.ok && r.input).toMatchObject({ heightCm: 172.5, weightKg: 68.4, age: 41, bodyFatPct: 19.5 });
  });

  it("trims names and notes, and stores blanks as null", () => {
    const r = resolveDraft(withText(draftOf(), { displayName: "  Alex ", limitationNotes: "   " }));
    expect(r.ok && r.input.displayName).toBe("Alex");
    expect(r.ok && r.input.limitationNotes).toBeNull();
  });

  it("reports range errors in the user's units", () => {
    const imperial = resolveDraft(withText(draftOf({ units: "imperial" }), { weight: "50" }));
    expect(imperial.ok).toBe(false);
    if (!imperial.ok) expect(imperial.errors.weight).toMatch(/lb/);

    const metric = resolveDraft(withText(draftOf(), { heightCm: "300" }));
    if (!metric.ok) expect(metric.errors.height).toMatch(/100 and 250 cm/);
    else expect.unreachable();
  });

  it("keeps priority muscles and reports too many on their own field", () => {
    const ok = resolveDraft(draftOf({ priorityMuscles: ["side_delts", "upper_chest"] }));
    expect(ok.ok && ok.input.priorityMuscles).toEqual(["side_delts", "upper_chest"]);
    const tooMany = resolveDraft(
      draftOf({ priorityMuscles: ["side_delts", "upper_chest", "lats", "glutes", "biceps"] }),
    );
    expect(!tooMany.ok && tooMany.errors.priorityMuscles).toMatch(/up to 4/);
  });

  it("flags text that isn't a number", () => {
    const r = resolveDraft(withText(draftOf(), { age: "twenty", sleep: "lots" }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.age).toBeTruthy();
      expect(r.errors.sleep).toBeTruthy();
    }
  });

  it("validates a custom session length", () => {
    const base = { ...draftOf(), customSession: true };
    const ok = resolveDraft(withText(base, { sessionMinutes: "50" }));
    expect(ok.ok && ok.input.sessionMinutes).toBe(50);
    const tooShort = resolveDraft(withText(base, { sessionMinutes: "10" }));
    expect(!tooShort.ok && tooShort.errors.sessionMinutes).toBeTruthy();
    const empty = resolveDraft(withText(base, { sessionMinutes: "" }));
    expect(!empty.ok && empty.errors.sessionMinutes).toBeTruthy();
  });

  it("requires a training day", () => {
    const r = resolveDraft(draftOf({ trainingDays: [] }));
    expect(!r.ok && r.errors.trainingDays).toBeTruthy();
  });

  it("rejects fractional ages", () => {
    const r = resolveDraft(withText(draftOf(), { age: "30.5" }));
    expect(!r.ok && r.errors.age).toBeTruthy();
  });
});

describe("changeDraftUnits", () => {
  it("carries valid height and weight across units", () => {
    const metric = withText(draftOf(), { heightCm: "180", weight: "80" });
    const imperial = changeDraftUnits(metric, "imperial");
    expect(imperial.input.units).toBe("imperial");
    expect(imperial.text).toMatchObject({ heightFt: "5", heightIn: "11", weight: "176.4" });

    const back = changeDraftUnits(imperial, "metric");
    expect(back.text.weight).toBe("80");
    // 5'11" = 71 in = 180.3 cm (whole-inch precision in imperial).
    expect(back.text.heightCm).toBe("180.3");
  });

  it("keeps invalid text as typed", () => {
    const d = changeDraftUnits(withText(draftOf(), { weight: "abc" }), "imperial");
    expect(d.text.weight).toBe("abc");
  });

  it("is a no-op for the same units", () => {
    const d = draftOf();
    expect(changeDraftUnits(d, "metric")).toBe(d);
  });
});

describe("pickErrors / clearFields", () => {
  it("limits errors to a step's fields", () => {
    expect(pickErrors({ age: "a", trainingDays: "b" }, ["age"])).toEqual({ age: "a" });
  });

  it("clears skipped body fields so they can't block saving", () => {
    const d = withText(draftOf(), { age: "5", weight: "9999" });
    const cleared = clearFields(d, ["age", "weight"]);
    expect(cleared.text.age).toBe("");
    expect(cleared.text.weight).toBe("");
    expect(resolveDraft(cleared).ok).toBe(true);
  });
});
