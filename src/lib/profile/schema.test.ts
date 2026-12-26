import { describe, expect, it } from "vitest";

import { DEFAULT_HIDDEN_MODULES, type ProfileInput } from "@/lib/types";

import {
  defaultProfileInput,
  formFieldsEqual,
  mergeFormFields,
  profileChangesAffectNutrition,
  profileChangesAffectPlan,
  profileInputSchema,
  profileToInput,
} from "./schema";

const valid = (patch: Partial<ProfileInput> = {}): ProfileInput => ({ ...defaultProfileInput(), ...patch });

const errorPaths = (input: unknown) => {
  const r = profileInputSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => String(i.path[0]));
};

describe("profileInputSchema", () => {
  it("accepts the defaults (every optional field empty)", () => {
    expect(profileInputSchema.safeParse(defaultProfileInput()).success).toBe(true);
  });

  it("accepts a fully filled profile", () => {
    const r = profileInputSchema.safeParse(
      valid({
        displayName: "Sam",
        age: 29,
        sex: "female",
        heightCm: 168.5,
        weightKg: 64.2,
        bodyFatPct: 24,
        trainingDays: [0, 2, 4, 6],
        sessionMinutes: 75,
        limitations: ["avoid_jumping"],
        limitationNotes: "Old ankle sprain",
        dietPreferences: ["vegetarian"],
        allergies: ["peanuts"],
        typicalSleepHours: 7.5,
        units: "imperial",
      }),
    );
    expect(r.success).toBe(true);
  });

  it.each([
    ["age", { age: 12 }],
    ["age", { age: 101 }],
    ["age", { age: 30.5 }],
    ["heightCm", { heightCm: 99.9 }],
    ["heightCm", { heightCm: 250.1 }],
    ["weightKg", { weightKg: 29.9 }],
    ["weightKg", { weightKg: 300.1 }],
    ["bodyFatPct", { bodyFatPct: 1.9 }],
    ["bodyFatPct", { bodyFatPct: 71 }],
    ["sessionMinutes", { sessionMinutes: 14 }],
    ["sessionMinutes", { sessionMinutes: 181 }],
    ["typicalSleepHours", { typicalSleepHours: -1 }],
    ["typicalSleepHours", { typicalSleepHours: 24.5 }],
  ] as const)("rejects out-of-range %s %o", (field, patch) => {
    expect(errorPaths(valid(patch as Partial<ProfileInput>))).toContain(field);
  });

  it("accepts the range boundaries", () => {
    for (const patch of [
      { age: 13, heightCm: 100, weightKg: 30, bodyFatPct: 2, sessionMinutes: 15, typicalSleepHours: 0 },
      { age: 100, heightCm: 250, weightKg: 300, bodyFatPct: 70, sessionMinutes: 180, typicalSleepHours: 24 },
    ]) {
      expect(profileInputSchema.safeParse(valid(patch)).success).toBe(true);
    }
  });

  it("requires at least one training day", () => {
    expect(errorPaths(valid({ trainingDays: [] }))).toContain("trainingDays");
  });

  it("rejects duplicate or invalid weekdays", () => {
    expect(errorPaths(valid({ trainingDays: [1, 1] }))).toContain("trainingDays");
    expect(errorPaths({ ...valid(), trainingDays: [7] })).toContain("trainingDays");
  });

  it("rejects unknown enum values", () => {
    expect(errorPaths({ ...valid(), equipment: ["treadmill"] })).toContain("equipment");
    expect(errorPaths({ ...valid(), goal: "bulk" })).toContain("goal");
    expect(errorPaths({ ...valid(), hiddenModules: ["weather"] })).toContain("hiddenModules");
  });

  it("accepts the strength and general fitness goals", () => {
    for (const goal of ["strength", "general_fitness"] as const) {
      expect(profileInputSchema.safeParse(valid({ goal })).success).toBe(true);
    }
  });

  it("accepts up to four unique priority muscles", () => {
    expect(profileInputSchema.safeParse(valid({ priorityMuscles: [] })).success).toBe(true);
    expect(
      profileInputSchema.safeParse(
        valid({ priorityMuscles: ["side_delts", "upper_chest", "lats", "glutes"] }),
      ).success,
    ).toBe(true);
  });

  it("rejects more than four, duplicate or unknown priority muscles", () => {
    expect(
      errorPaths(valid({ priorityMuscles: ["side_delts", "upper_chest", "lats", "glutes", "calves"] })),
    ).toContain("priorityMuscles");
    expect(errorPaths(valid({ priorityMuscles: ["biceps", "biceps"] }))).toContain("priorityMuscles");
    expect(errorPaths({ ...valid(), priorityMuscles: ["neck"] })).toContain("priorityMuscles");
    expect(errorPaths({ ...valid(), priorityMuscles: undefined })).toContain("priorityMuscles");
  });

  it("limits free-text lengths", () => {
    expect(errorPaths(valid({ displayName: "x".repeat(81) }))).toContain("displayName");
    expect(errorPaths(valid({ limitationNotes: "x".repeat(501) }))).toContain("limitationNotes");
  });
});

describe("defaultProfileInput", () => {
  it("assumes nothing personal and keeps AI sharing off", () => {
    const d = defaultProfileInput();
    expect(d.age).toBeNull();
    expect(d.heightCm).toBeNull();
    expect(d.weightKg).toBeNull();
    expect(d.sex).toBe("unspecified");
    expect(d.aiConsent).toBe(false);
    expect(d.onboardingComplete).toBe(false);
    expect(d.priorityMuscles).toEqual([]);
  });

  it("returns a fresh object each call", () => {
    const a = defaultProfileInput();
    a.trainingDays.push(2);
    expect(defaultProfileInput().trainingDays).toEqual([1, 3, 5]);
  });

  it("starts new profiles on the focused default dashboard", () => {
    const d = defaultProfileInput();
    expect(d.hiddenModules).toEqual([...DEFAULT_HIDDEN_MODULES]);
    expect(d.dashboardOrder).toEqual([]);
    d.hiddenModules.push("insight");
    expect(defaultProfileInput().hiddenModules).not.toContain("insight");
  });
});

describe("profileToInput", () => {
  it("fills priority muscles for profiles stored before they existed", () => {
    const legacy = { ...valid(), id: "u1", createdAt: "x", updatedAt: "x" } as Partial<ProfileInput>;
    delete legacy.priorityMuscles;
    const input = profileToInput(legacy as Parameters<typeof profileToInput>[0]);
    expect(input.priorityMuscles).toEqual([]);
    expect(profileInputSchema.safeParse(input).success).toBe(true);
  });

  it("drops row metadata", () => {
    const input = profileToInput({
      ...valid({ age: 30 }),
      id: "u1",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-02T00:00:00Z",
    });
    expect(input).not.toHaveProperty("id");
    expect(input).not.toHaveProperty("createdAt");
    expect(input.age).toBe(30);
  });
});

describe("profileChangesAffectPlan", () => {
  const base = valid();

  it("is true with no previous profile", () => {
    expect(profileChangesAffectPlan(null, base)).toBe(true);
  });

  it("ignores order of days, equipment and limitations", () => {
    expect(
      profileChangesAffectPlan(
        { ...base, trainingDays: [1, 3, 5], equipment: ["dumbbell", "bench"] },
        { ...base, trainingDays: [5, 1, 3], equipment: ["bench", "dumbbell"] },
      ),
    ).toBe(false);
  });

  it.each([
    { goal: "fat_loss" as const },
    { experience: "advanced" as const },
    { sessionMinutes: 45 },
    { trainingDays: [1, 3] as ProfileInput["trainingDays"] },
    { equipment: ["bodyweight"] as ProfileInput["equipment"] },
    { limitations: ["avoid_jumping"] as ProfileInput["limitations"] },
    { priorityMuscles: ["side_delts"] as ProfileInput["priorityMuscles"] },
    { goal: "general_fitness" as const },
  ])("is true when %o changes", (patch) => {
    expect(profileChangesAffectPlan(base, { ...base, ...patch })).toBe(true);
  });

  it("is false for changes that don't touch the plan", () => {
    const next: ProfileInput = { ...base, weightKg: 80, dietPreferences: ["vegan"], units: "imperial" };
    expect(profileChangesAffectPlan(base, next)).toBe(false);
  });
});

describe("profileChangesAffectNutrition", () => {
  const base = valid({ weightKg: 80, heightCm: 180, age: 30, sex: "male" });

  it("is true with no previous profile", () => {
    expect(profileChangesAffectNutrition(undefined, base)).toBe(true);
  });

  it.each([
    { weightKg: 81 },
    { heightCm: 181 },
    { age: 31 },
    { sex: "female" as const },
    { bodyFatPct: 15 },
    { activityLevel: "very_active" as const },
    { goal: "muscle_gain" as const },
  ])("is true when %o changes", (patch) => {
    expect(profileChangesAffectNutrition(base, { ...base, ...patch })).toBe(true);
  });

  it("is false for training-only changes", () => {
    const next: ProfileInput = { ...base, sessionMinutes: 90, trainingDays: [1] };
    expect(profileChangesAffectNutrition(base, next)).toBe(false);
  });
});

describe("mergeFormFields", () => {
  it("copies form fields and keeps settings fields from the base", () => {
    const base = valid({
      aiConsent: true,
      hiddenModules: ["trend"],
      nutritionEnabled: false,
      units: "imperial",
    });
    const edited = valid({ goal: "fat_loss", weightKg: 70, aiConsent: false, hiddenModules: [] });
    const merged = mergeFormFields(base, edited);
    expect(merged.goal).toBe("fat_loss");
    expect(merged.weightKg).toBe(70);
    expect(merged.aiConsent).toBe(true);
    expect(merged.hiddenModules).toEqual(["trend"]);
    expect(merged.nutritionEnabled).toBe(false);
    expect(merged.units).toBe("imperial");
  });
});

describe("formFieldsEqual", () => {
  it("ignores list order and non-form fields", () => {
    const a = valid({ trainingDays: [1, 3, 5], equipment: ["dumbbell", "bench"] });
    const b = valid({ trainingDays: [5, 1, 3], equipment: ["bench", "dumbbell"], aiConsent: true });
    expect(formFieldsEqual(a, b)).toBe(true);
  });

  it("detects a changed form field", () => {
    expect(formFieldsEqual(valid(), valid({ age: 30 }))).toBe(false);
    expect(formFieldsEqual(valid(), valid({ allergies: ["soy"] }))).toBe(false);
  });
});
