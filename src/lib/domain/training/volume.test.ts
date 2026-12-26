import { describe, expect, it } from "vitest";
import type { TrainingPlan, WorkoutSet } from "@/lib/types";
import { coverageReport, VOLUME_LANDMARKS, volumeFromPlan, volumeFromSets, volumeTargetFor } from "./volume";

function set(partial: Partial<WorkoutSet>): WorkoutSet {
  return {
    id: Math.random().toString(36).slice(2),
    sessionId: "s1",
    userId: "u1",
    exerciseId: "barbell-bench-press",
    exerciseOrder: 0,
    setNumber: 1,
    weightKg: 60,
    reps: 8,
    rir: 2,
    completed: true,
    isWarmup: false,
    substitutedFrom: null,
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...partial,
  };
}

describe("volumeFromSets", () => {
  it("counts primary 1 and secondary 0.5", () => {
    const v = volumeFromSets([set({}), set({ setNumber: 2 })]);
    // bench: primary chest; secondary upper_chest, front_delts, triceps
    expect(v.chest).toBe(2);
    expect(v.triceps).toBe(1);
    expect(v.front_delts).toBe(1);
    expect(v.upper_chest).toBe(1);
    expect(v.quads).toBeUndefined();
  });

  it("ignores warm-ups, incomplete sets and unknown exercises", () => {
    const v = volumeFromSets([
      set({ isWarmup: true }),
      set({ completed: false }),
      set({ exerciseId: "mystery-lift" }),
      set({ exerciseId: "seated-leg-curl" }),
    ]);
    expect(v).toEqual({ hamstrings: 1 });
  });

  it("does not count conditioning or mobility as volume", () => {
    expect(volumeFromSets([set({ exerciseId: "zone2-bike" }), set({ exerciseId: "hip-90-90" })])).toEqual({});
  });
});

describe("volumeFromPlan", () => {
  it("sums training days only", () => {
    const plan: Pick<TrainingPlan, "days"> = {
      days: [
        {
          key: "a",
          weekday: 1,
          kind: "training",
          title: "A",
          focus: "",
          warmup: [],
          estimatedMinutes: 30,
          exercises: [
            { exerciseId: "lat-pulldown", sets: 3, repMin: 8, repMax: 12, targetRir: 2, restSeconds: 120 },
            {
              exerciseId: "dumbbell-lateral-raise",
              sets: 3,
              repMin: 10,
              repMax: 15,
              targetRir: 1,
              restSeconds: 60,
            },
          ],
        },
        {
          key: "r",
          weekday: 2,
          kind: "active_recovery",
          title: "R",
          focus: "",
          warmup: [],
          estimatedMinutes: 10,
          exercises: [
            {
              exerciseId: "thoracic-rotation",
              sets: 2,
              repMin: 6,
              repMax: 10,
              targetRir: 4,
              restSeconds: 30,
            },
          ],
        },
      ],
    };
    const v = volumeFromPlan(plan);
    expect(v.lats).toBe(3);
    expect(v.biceps).toBe(1.5);
    expect(v.side_delts).toBe(3);
    expect(v.upper_back).toBe(1.5);
  });
});

describe("coverageReport", () => {
  it("reports every muscle with low/ok/high status", () => {
    const report = coverageReport({ chest: 12, quads: 25, forearms: 4 }, "intermediate");
    expect(report).toHaveLength(20);
    const byMuscle = Object.fromEntries(report.map((r) => [r.muscle, r]));
    expect(byMuscle.chest.status).toBe("ok");
    expect(byMuscle.quads.status).toBe("high");
    expect(byMuscle.biceps).toEqual({ muscle: "biceps", sets: 0, status: "low" });
    // small muscles use a lower minimum
    expect(byMuscle.forearms.status).toBe("ok");
  });

  it("uses experience landmarks", () => {
    expect(coverageReport({ chest: 8 }, "beginner").find((r) => r.muscle === "chest")?.status).toBe("ok");
    expect(coverageReport({ chest: 8 }, "advanced").find((r) => r.muscle === "chest")?.status).toBe("low");
    expect(VOLUME_LANDMARKS.advanced.max).toBeLessThanOrEqual(22);
    expect(volumeTargetFor("calves", "intermediate").min).toBeLessThan(VOLUME_LANDMARKS.intermediate.min);
  });
});
