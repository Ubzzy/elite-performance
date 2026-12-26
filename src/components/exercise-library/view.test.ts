import { describe, expect, it } from "vitest";

import { EXERCISES, getExercise } from "@/lib/domain/training";
import { MUSCLE_GROUPS } from "@/lib/types";

import { BACK_MUSCLES, FRONT_MUSCLES, preferredView } from "./view";

describe("preferredView", () => {
  it("shows the front for front-facing primaries", () => {
    expect(preferredView(["chest"])).toBe("front");
    expect(preferredView(["quads", "glutes", "adductors"])).toBe("front");
    expect(preferredView(["biceps"])).toBe("front");
  });

  it("shows the back when most primaries face backward", () => {
    expect(preferredView(["lats"])).toBe("back");
    expect(preferredView(["hamstrings", "glutes"])).toBe("back");
    expect(preferredView(["triceps"])).toBe("back");
    expect(preferredView(["calves"])).toBe("back");
  });

  it("falls back to the front for ties, side-only muscles and empty lists", () => {
    expect(preferredView(["quads", "glutes"])).toBe("front");
    expect(preferredView(["side_delts"])).toBe("front");
    expect(preferredView([])).toBe("front");
  });

  it("never classifies a muscle as both front and back", () => {
    for (const m of MUSCLE_GROUPS) expect(FRONT_MUSCLES.has(m) && BACK_MUSCLES.has(m), m).toBe(false);
  });

  it("picks sensible views for library exercises", () => {
    expect(preferredView(getExercise("barbell-bench-press")!.primaryMuscles)).toBe("front");
    expect(preferredView(getExercise("pull-up")!.primaryMuscles)).toBe("back");
    expect(preferredView(getExercise("romanian-deadlift")!.primaryMuscles)).toBe("back");
    expect(preferredView(getExercise("leg-extension")!.primaryMuscles)).toBe("front");
    for (const e of EXERCISES) expect(["front", "back"]).toContain(preferredView(e.primaryMuscles));
  });
});
