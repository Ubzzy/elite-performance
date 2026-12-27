import { describe, expect, it } from "vitest";

import { generatePlan, type PlanInput } from "@/lib/domain/training/program";
import type { Equipment, PlanDay, Weekday } from "@/lib/types";

import { photoForDay, sceneFor } from "./scene";

const FULL_GYM: Equipment[] = [
  "barbell",
  "dumbbell",
  "cable",
  "machine",
  "bench",
  "pullup_bar",
  "kettlebell",
  "bands",
];
const NOW = new Date("2026-03-02T12:00:00.000Z");

function planFor(trainingDays: Weekday[]) {
  const input: PlanInput = {
    experience: "intermediate",
    goal: "muscle_gain",
    trainingDays,
    sessionMinutes: 60,
    equipment: FULL_GYM,
    limitations: [],
  };
  return generatePlan(input, NOW);
}

const photos = (days: Weekday[]) =>
  Object.fromEntries(
    planFor(days)
      .days.filter((d) => d.kind === "training")
      .map((d) => [d.key, photoForDay(d)]),
  );

describe("photoForDay", () => {
  it("matches the body-part days by name", () => {
    expect(photos([1, 2, 3, 5, 6])).toMatchObject({
      "chest-delts-triceps": "push",
      "back-reardelts-biceps": "pull",
      "legs-abs": "legs",
      "lower-core-conditioning": "legs",
    });
  });

  it("matches push, pull and legs days by name", () => {
    expect(photos([1, 2, 3, 4, 5, 6])).toMatchObject({
      "push-a": "push",
      "pull-a": "pull",
      "legs-a": "legs",
    });
  });

  it("gives every built-in day a training photo, never the rest photo", () => {
    for (const n of [[3], [1, 4], [1, 3, 5], [1, 2, 4, 5]] as Weekday[][])
      for (const photo of Object.values(photos(n))) expect(["push", "pull", "legs"]).toContain(photo);
  });

  it("goes by where most working sets land for other days", () => {
    const day = (exerciseIds: string[]): PlanDay => ({
      key: "my-day",
      weekday: 1,
      kind: "training",
      title: "My day",
      focus: "",
      warmup: [],
      estimatedMinutes: 45,
      exercises: exerciseIds.map((exerciseId) => ({
        exerciseId,
        sets: 3,
        repMin: 8,
        repMax: 12,
        targetRir: 2,
        restSeconds: 90,
      })),
    });
    const plan = planFor([1, 2, 3, 5, 6]);
    const byKey = (key: string) => plan.days.find((d) => d.key === key)!;
    expect(photoForDay({ ...byKey("back-reardelts-biceps"), key: "custom" })).toBe("pull");
    expect(photoForDay({ ...byKey("legs-abs"), key: "custom" })).toBe("legs");
    expect(photoForDay({ ...byKey("chest-delts-triceps"), key: "custom" })).toBe("push");
    // A day with nothing recognisable still gets a training photo.
    expect(photoForDay(day(["not-an-exercise"]))).toBe("legs");
  });
});

describe("sceneFor", () => {
  it("shows the quiet gym with no plan and on rest days", () => {
    expect(sceneFor(null, NOW)).toEqual({ mood: "idle", photo: "rest" });
    const plan = planFor([1, 2, 3, 5, 6]);
    const sunday = new Date("2026-03-08T12:00:00");
    expect(sceneFor(plan, sunday)).toEqual({ mood: "rest", photo: "rest" });
  });

  it("follows a workout in progress over the calendar", () => {
    const plan = planFor([1, 2, 3, 5, 6]);
    const sunday = new Date("2026-03-08T12:00:00");
    expect(sceneFor(plan, sunday, "back-reardelts-biceps")).toEqual({ mood: "training", photo: "pull" });
  });
});
