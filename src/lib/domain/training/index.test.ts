import { describe, expect, it } from "vitest";
import * as training from "./index";

describe("training barrel", () => {
  it("re-exports the public API", () => {
    for (const name of [
      "EXERCISES",
      "EXERCISE_MAP",
      "getExercise",
      "generatePlan",
      "volumeFromPlan",
      "volumeFromSets",
      "coverageReport",
      "VOLUME_LANDMARKS",
      "substitutesFor",
      "estimate1RM",
      "suggestNext",
      "detectPlateau",
      "deloadRecommendation",
      "findPersonalRecords",
      "sessionVolumeKg",
    ]) {
      expect(training, name).toHaveProperty(name);
    }
  });
});
