import { describe, expect, it } from "vitest";

import { kgToLb, lbToKg } from "@/lib/domain/units";
import type { PlannedExercise, SessionWithSets, WorkoutSet } from "@/lib/types";

import { getExercise } from "./exercises";
import { lbStepFor, snapLoad, suggestNext } from "./progression";

const bench = getExercise("barbell-bench-press")!;
const planned: PlannedExercise = {
  exerciseId: bench.id,
  sets: 3,
  repMin: 6,
  repMax: 10,
  targetRir: 2,
  restSeconds: 150,
};

const lb = (kg: number | null) => (kg === null ? null : Math.round(kgToLb(kg) * 10) / 10);

function session(weightKg: number, reps: number[], rir: number | null = 2): SessionWithSets[] {
  const sets: WorkoutSet[] = reps.map((r, i) => ({
    id: `s${i}`,
    sessionId: "a",
    userId: "u",
    exerciseId: bench.id,
    exerciseOrder: 0,
    setNumber: i + 1,
    weightKg,
    reps: r,
    rir,
    completed: true,
    isWarmup: false,
    substitutedFrom: null,
    updatedAt: "2026-12-01T00:00:00.000Z",
  }));
  return [
    {
      session: {
        id: "a",
        userId: "u",
        programId: null,
        dayKey: "d",
        title: "Day",
        startedAt: "2026-12-01T10:00:00.000Z",
        completedAt: "2026-12-01T11:00:00.000Z",
        notes: null,
        exerciseNotes: {},
      },
      sets,
    },
  ];
}

describe("suggestions in pounds land on loadable weights", () => {
  const logged135 = Math.round(lbToKg(135) * 100) / 100; // what the logger stores for 135 lb

  it("goes up one 5 lb step from 135 lb, not a kg step (about 140.5 lb)", () => {
    const s = suggestNext(planned, session(logged135, [10, 10, 10]), bench, "imperial");
    expect(s.action).toBe("increase_load");
    expect(lb(s.suggestedWeightKg)).toBe(140);
    expect(s.reason).toContain("135 lb");
    expect(s.reason).toContain("140 lb");
    // Metric is unchanged: the kg step.
    expect(suggestNext(planned, session(logged135, [10, 10, 10]), bench).suggestedWeightKg).toBe(
      Math.round((logged135 + bench.loadIncrementKg) / bench.loadIncrementKg) * bench.loadIncrementKg,
    );
  });

  it("reduces from 135 lb to a 5 lb step", () => {
    const s = suggestNext(planned, session(logged135, [4, 4, 3], 0), bench, "imperial");
    expect(s.action).toBe("reduce_load");
    expect(lb(s.suggestedWeightKg)).toBe(125);
  });

  it("turns a kg history into loadable pounds: 80 kg (176.4 lb) holds at 175 and goes up to 180", () => {
    const hold = suggestNext(planned, session(80, [8, 8, 8]), bench, "imperial");
    expect(lb(hold.suggestedWeightKg)).toBe(175);
    expect(hold.reason).toContain("175 lb");
    const up = suggestNext(planned, session(80, [10, 10, 10]), bench, "imperial");
    expect(lb(up.suggestedWeightKg)).toBe(180);
    // In kg the logged 80 kg stays exactly.
    expect(suggestNext(planned, session(80, [8, 8, 8]), bench).suggestedWeightKg).toBe(80);
  });

  it("steps by 10 lb where the kg step is over 2.5 kg, and snapLoad matches", () => {
    expect(lbStepFor({ loadIncrementKg: 5 })).toBe(10);
    expect(lbStepFor({ loadIncrementKg: 2.5 })).toBe(5);
    expect(lb(snapLoad(80, bench, "imperial"))).toBe(175);
    expect(lb(snapLoad(logged135, bench, "imperial"))).toBe(135);
    expect(snapLoad(81, bench, "metric")).toBe(80);
  });
});
