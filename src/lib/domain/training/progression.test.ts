import { describe, expect, it } from "vitest";
import type { PlannedExercise, SessionWithSets, WorkoutSet } from "@/lib/types";
import { getExercise } from "./exercises";
import {
  deloadRecommendation,
  detectPlateau,
  estimate1RM,
  findPersonalRecords,
  roundToIncrement,
  sessionVolumeKg,
  suggestNext,
} from "./progression";

const bench = getExercise("barbell-bench-press")!;
const dbPress = getExercise("dumbbell-bench-press")!;
const pushUp = getExercise("push-up")!;

let counter = 0;
function mkSet(
  exerciseId: string,
  weightKg: number | null,
  reps: number | null,
  extra: Partial<WorkoutSet> = {},
): WorkoutSet {
  counter += 1;
  return {
    id: `set-${counter}`,
    sessionId: "x",
    userId: "u1",
    exerciseId,
    exerciseOrder: 0,
    setNumber: counter,
    weightKg,
    reps,
    rir: null,
    completed: true,
    isWarmup: false,
    substitutedFrom: null,
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...extra,
  };
}

function mkSession(id: string, date: string, sets: WorkoutSet[]): SessionWithSets {
  return {
    session: {
      id,
      userId: "u1",
      programId: null,
      dayKey: "upper-a",
      title: "Upper A",
      startedAt: `${date}T10:00:00.000Z`,
      completedAt: `${date}T11:00:00.000Z`,
      notes: null,
      exerciseNotes: {},
    },
    sets: sets.map((s) => ({ ...s, sessionId: id })),
  };
}

const planned: PlannedExercise = {
  exerciseId: "barbell-bench-press",
  sets: 3,
  repMin: 6,
  repMax: 10,
  targetRir: 2,
  restSeconds: 150,
};

describe("estimate1RM", () => {
  it("uses Epley and rounds to 0.1 kg", () => {
    expect(estimate1RM(100, 5)).toBe(116.7);
    expect(estimate1RM(60, 10)).toBe(80);
  });
  it("returns the weight for a single", () => {
    expect(estimate1RM(140, 1)).toBe(140);
  });
  it("returns 0 for invalid input", () => {
    expect(estimate1RM(0, 5)).toBe(0);
    expect(estimate1RM(-20, 5)).toBe(0);
    expect(estimate1RM(100, 0)).toBe(0);
    expect(estimate1RM(Number.NaN, 5)).toBe(0);
    expect(estimate1RM(100, Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("roundToIncrement", () => {
  it("rounds to the nearest increment", () => {
    expect(roundToIncrement(61.2, 2.5)).toBe(60);
    expect(roundToIncrement(61.3, 2.5)).toBe(62.5);
    expect(roundToIncrement(23, 2)).toBe(24);
    expect(roundToIncrement(57.37, 0)).toBe(57.37);
  });
});

describe("suggestNext", () => {
  it("suggests a conservative first session with no history", () => {
    const s = suggestNext(planned, [], bench);
    expect(s.action).toBe("first_session");
    expect(s.suggestedWeightKg).toBeNull();
    expect(s.suggestedRepTarget).toBe(6);
    expect(s.reason).toMatch(/3 reps left in reserve/);
  });

  it("treats history without working sets for this exercise as a first session", () => {
    const other = mkSession("s1", "2026-01-01", [
      mkSet("lat-pulldown", 50, 10),
      mkSet(bench.id, 40, 10, { isWarmup: true }),
    ]);
    expect(suggestNext(planned, [other], bench).action).toBe("first_session");
  });

  it("increases load when every set hits the top of the range at target RIR", () => {
    const sets = [1, 2, 3].map(() => mkSet(bench.id, 80, 10, { rir: 2 }));
    const s = suggestNext(planned, [mkSession("s1", "2026-01-05", sets)], bench);
    expect(s.action).toBe("increase_load");
    expect(s.suggestedWeightKg).toBe(82.5);
    expect(s.suggestedRepTarget).toBe(6);
    expect(s.reason).toMatch(/82.5 kg/);
  });

  it("increases load when RIR is missing but all sets were completed at the top", () => {
    const sets = [1, 2, 3].map(() => mkSet(dbPress.id, 30, 10));
    const s = suggestNext(
      { ...planned, exerciseId: dbPress.id },
      [mkSession("s1", "2026-01-05", sets)],
      dbPress,
    );
    expect(s.action).toBe("increase_load");
    expect(s.suggestedWeightKg).toBe(32);
  });

  it("rounds odd logged loads to the increment when increasing", () => {
    const sets = [1, 2, 3].map(() => mkSet(bench.id, 81, 10, { rir: 3 }));
    const s = suggestNext(planned, [mkSession("s1", "2026-01-05", sets)], bench);
    expect(s.suggestedWeightKg).toBe(82.5);
  });

  it("does not add load if top reps came with less reserve than targeted", () => {
    const sets = [1, 2, 3].map(() => mkSet(bench.id, 80, 10, { rir: 0 }));
    const s = suggestNext(planned, [mkSession("s1", "2026-01-05", sets)], bench);
    expect(s.action).toBe("hold");
    expect(s.suggestedWeightKg).toBe(80);
  });

  it("does not add load until all planned sets are done", () => {
    const sets = [1, 2].map(() => mkSet(bench.id, 80, 10, { rir: 2 }));
    const s = suggestNext(planned, [mkSession("s1", "2026-01-05", sets)], bench);
    expect(s.action).toBe("hold");
    expect(s.reason).toMatch(/all 3 planned sets/);
  });

  it("asks for one more rep on the lowest set when in range", () => {
    const sets = [
      mkSet(bench.id, 80, 9, { rir: 2 }),
      mkSet(bench.id, 80, 8, { rir: 2 }),
      mkSet(bench.id, 80, 7, { rir: 2 }),
    ];
    const s = suggestNext(planned, [mkSession("s1", "2026-01-05", sets)], bench);
    expect(s.action).toBe("increase_reps");
    expect(s.suggestedWeightKg).toBe(80);
    expect(s.suggestedRepTarget).toBe(8);
  });

  it("reduces load ~5–10% when most sets fall below the range", () => {
    const sets = [mkSet(bench.id, 100, 5), mkSet(bench.id, 100, 4), mkSet(bench.id, 100, 6)];
    const s = suggestNext(planned, [mkSession("s1", "2026-01-05", sets)], bench);
    expect(s.action).toBe("reduce_load");
    expect(s.suggestedWeightKg).toBe(92.5);
    expect(s.suggestedWeightKg! % 2.5).toBe(0);
    expect(s.reason).toMatch(/form|technique/);
    expect(s.reason).not.toMatch(/grind|whatever it takes/i);
  });

  it("reduces load after a set to failure below the range", () => {
    const sets = [
      mkSet(bench.id, 60, 8, { rir: 2 }),
      mkSet(bench.id, 60, 7, { rir: 1 }),
      mkSet(bench.id, 60, 5, { rir: 0 }),
    ];
    const s = suggestNext(planned, [mkSession("s1", "2026-01-05", sets)], bench);
    expect(s.action).toBe("reduce_load");
    expect(s.suggestedWeightKg).toBeLessThan(60);
    expect(s.suggestedWeightKg).toBeGreaterThan(50);
  });

  it("always reduces by at least one increment for light loads", () => {
    const sets = [mkSet(dbPress.id, 10, 3), mkSet(dbPress.id, 10, 3), mkSet(dbPress.id, 10, 3)];
    const s = suggestNext(
      { ...planned, exerciseId: dbPress.id },
      [mkSession("s1", "2026-01-05", sets)],
      dbPress,
    );
    expect(s.suggestedWeightKg).toBe(8);
  });

  it("uses only the most recent session", () => {
    const old = mkSession(
      "s0",
      "2026-01-01",
      [1, 2, 3].map(() => mkSet(bench.id, 70, 10, { rir: 3 })),
    );
    const recent = mkSession(
      "s1",
      "2026-01-05",
      [1, 2, 3].map(() => mkSet(bench.id, 80, 7, { rir: 2 })),
    );
    const s = suggestNext(planned, [recent, old], bench);
    expect(s.action).toBe("increase_reps");
    expect(s.suggestedWeightKg).toBe(80);
  });

  it("judges the top working weight, ignoring warm-ups and incomplete sets", () => {
    const sets = [
      mkSet(bench.id, 40, 10, { isWarmup: true }),
      mkSet(bench.id, 80, 10, { rir: 2 }),
      mkSet(bench.id, 80, 10, { rir: 2 }),
      mkSet(bench.id, 80, 10, { rir: 2 }),
      mkSet(bench.id, 80, 2, { completed: false }),
    ];
    const s = suggestNext(planned, [mkSession("s1", "2026-01-05", sets)], bench);
    expect(s.action).toBe("increase_load");
  });

  it("progresses bodyweight exercises with reps or a harder variation", () => {
    const pPlan: PlannedExercise = { ...planned, exerciseId: pushUp.id, repMin: 8, repMax: 12 };
    const top = [1, 2, 3].map(() => mkSet(pushUp.id, null, 12));
    const s = suggestNext(pPlan, [mkSession("s1", "2026-01-05", top)], pushUp);
    expect(s.action).toBe("increase_reps");
    expect(s.suggestedWeightKg).toBeNull();
    expect(s.reason).toMatch(/harder variation/);

    const low = [1, 2, 3].map(() => mkSet(pushUp.id, null, 4));
    const r = suggestNext(pPlan, [mkSession("s2", "2026-01-07", low)], pushUp);
    expect(r.action).toBe("reduce_load");
    expect(r.suggestedWeightKg).toBeNull();
    expect(r.reason).toMatch(/easier variation/);

    const mid = [mkSet(pushUp.id, null, 10), mkSet(pushUp.id, null, 9), mkSet(pushUp.id, null, 9)];
    expect(suggestNext(pPlan, [mkSession("s3", "2026-01-09", mid)], pushUp).suggestedRepTarget).toBe(10);
  });
});

describe("detectPlateau", () => {
  const benchSession = (id: string, date: string, weight: number, reps: number) =>
    mkSession(id, date, [mkSet(bench.id, weight, reps), mkSet(bench.id, weight, reps - 1)]);

  it("needs at least 3 exposures", () => {
    const r = detectPlateau(
      [benchSession("a", "2026-01-01", 80, 8), benchSession("b", "2026-01-20", 80, 8)],
      bench,
    );
    expect(r.plateau).toBe(false);
    expect(r.sessionsCompared).toBe(2);
  });

  it("needs the exposures to span ~14 days", () => {
    const r = detectPlateau(
      [
        benchSession("c", "2026-01-08", 80, 8),
        benchSession("b", "2026-01-05", 80, 8),
        benchSession("a", "2026-01-01", 80, 8),
      ],
      bench,
    );
    expect(r.plateau).toBe(false);
    expect(r.reason).toMatch(/span/);
  });

  it("flags a plateau when e1RM stays flat for 3+ sessions over 14+ days", () => {
    const history = [
      benchSession("d", "2026-01-22", 80, 8),
      benchSession("c", "2026-01-15", 80, 8),
      benchSession("b", "2026-01-08", 80, 7),
      benchSession("a", "2026-01-01", 80, 8),
    ];
    const r = detectPlateau(history, bench);
    expect(r.plateau).toBe(true);
    expect(r.sessionsCompared).toBeGreaterThanOrEqual(3);
  });

  it("does not flag a plateau when e1RM improves by more than 1%", () => {
    const history = [
      benchSession("c", "2026-01-15", 82.5, 8),
      benchSession("b", "2026-01-08", 80, 8),
      benchSession("a", "2026-01-01", 80, 8),
    ];
    const r = detectPlateau(history, bench);
    expect(r.plateau).toBe(false);
    expect(r.reason).toMatch(/progressing/i);
  });

  it("treats a sub-1% gain as no meaningful progress", () => {
    const history = [
      benchSession("c", "2026-01-15", 80.5, 8),
      benchSession("b", "2026-01-08", 80, 8),
      benchSession("a", "2026-01-01", 80, 8),
    ];
    expect(detectPlateau(history, bench).plateau).toBe(true);
  });

  it("uses best reps for unloaded exercises and accepts any order", () => {
    const pu = (id: string, date: string, reps: number) =>
      mkSession(id, date, [mkSet(pushUp.id, null, reps)]);
    expect(
      detectPlateau([pu("a", "2026-01-01", 15), pu("c", "2026-01-15", 15), pu("b", "2026-01-08", 14)], pushUp)
        .plateau,
    ).toBe(true);
    expect(
      detectPlateau([pu("a", "2026-01-01", 15), pu("b", "2026-01-08", 15), pu("c", "2026-01-15", 16)], pushUp)
        .plateau,
    ).toBe(false);
  });
});

describe("deloadRecommendation", () => {
  it("recommends when ≥40% of tracked lifts plateau", () => {
    const r = deloadRecommendation({
      plateauedExercises: 2,
      trackedExercises: 5,
      weeksSinceDeload: 5,
      recentReadinessScores: [],
    });
    expect(r.recommend).toBe(true);
    expect(r.reason).toMatch(/2 of 5/);
  });

  it("does not recommend right after a deload or for a single stalled lift", () => {
    expect(
      deloadRecommendation({
        plateauedExercises: 3,
        trackedExercises: 5,
        weeksSinceDeload: 1,
        recentReadinessScores: [],
      }).recommend,
    ).toBe(false);
    expect(
      deloadRecommendation({
        plateauedExercises: 1,
        trackedExercises: 2,
        weeksSinceDeload: 5,
        recentReadinessScores: [],
      }).recommend,
    ).toBe(false);
  });

  it("recommends after 6+ weeks with average readiness below 55", () => {
    const r = deloadRecommendation({
      plateauedExercises: 0,
      trackedExercises: 6,
      weeksSinceDeload: 6,
      recentReadinessScores: [50, 52, 48, 55],
    });
    expect(r.recommend).toBe(true);
    expect(
      deloadRecommendation({
        plateauedExercises: 0,
        trackedExercises: 6,
        weeksSinceDeload: 5,
        recentReadinessScores: [50, 52, 48],
      }).recommend,
    ).toBe(false);
  });

  it("recommends sooner when readiness is very low", () => {
    expect(
      deloadRecommendation({
        plateauedExercises: 0,
        trackedExercises: 6,
        weeksSinceDeload: 4,
        recentReadinessScores: [35, 30, 38],
      }).recommend,
    ).toBe(true);
  });

  it("ignores readiness with too few samples", () => {
    expect(
      deloadRecommendation({
        plateauedExercises: 0,
        trackedExercises: 6,
        weeksSinceDeload: 7,
        recentReadinessScores: [20, 20],
      }).recommend,
    ).toBe(false);
  });

  it("recommends a routine deload after 10 weeks", () => {
    expect(
      deloadRecommendation({
        plateauedExercises: 0,
        trackedExercises: 0,
        weeksSinceDeload: 10,
        recentReadinessScores: [],
      }).recommend,
    ).toBe(true);
  });

  it("does not recommend when things look fine", () => {
    const r = deloadRecommendation({
      plateauedExercises: 0,
      trackedExercises: 6,
      weeksSinceDeload: 4,
      recentReadinessScores: [75, 80, 70],
    });
    expect(r.recommend).toBe(false);
    expect(r.reason).toMatch(/No deload/);
  });
});

describe("findPersonalRecords", () => {
  it("finds best e1RM and heaviest weight per exercise from completed working sets", () => {
    const sessions = [
      mkSession("s2", "2026-01-08", [
        mkSet(bench.id, 90, 3),
        mkSet(bench.id, 120, 1, { completed: false }),
        mkSet(bench.id, 130, 1, { isWarmup: true }),
      ]),
      mkSession("s1", "2026-01-01", [mkSet(bench.id, 80, 10), mkSet(pushUp.id, null, 20)]),
    ];
    const prs = findPersonalRecords(sessions);
    const e1rm = prs.find((p) => p.exerciseId === bench.id && p.kind === "e1rm")!;
    expect(e1rm.value).toBe(106.7); // 80 × 10 beats 90 × 3 (99)
    expect(e1rm.sessionId).toBe("s1");
    expect(e1rm.achievedOn).toBe("2026-01-01");
    const heaviest = prs.find((p) => p.exerciseId === bench.id && p.kind === "weight")!;
    expect(heaviest.value).toBe(90);
    expect(heaviest.reps).toBe(3);
    expect(heaviest.sessionId).toBe("s2");
    const reps = prs.find((p) => p.exerciseId === pushUp.id)!;
    expect(reps.kind).toBe("reps_at_weight");
    expect(reps.value).toBe(20);
    expect(reps.weightKg).toBeNull();
  });

  it("keeps the earliest achievement on ties and returns [] for no data", () => {
    const sessions = [
      mkSession("late", "2026-02-01", [mkSet(bench.id, 100, 5)]),
      mkSession("early", "2026-01-01", [mkSet(bench.id, 100, 5)]),
    ];
    const prs = findPersonalRecords(sessions);
    expect(prs.every((p) => p.sessionId === "early")).toBe(true);
    expect(findPersonalRecords([])).toEqual([]);
  });
});

describe("sessionVolumeKg", () => {
  it("sums weight × reps of completed working sets only", () => {
    const sets = [
      mkSet(bench.id, 60, 10),
      mkSet(bench.id, 62.5, 8),
      mkSet(bench.id, 40, 10, { isWarmup: true }),
      mkSet(bench.id, 70, 5, { completed: false }),
      mkSet(pushUp.id, null, 20),
      mkSet(bench.id, 60, null),
    ];
    expect(sessionVolumeKg(sets)).toBe(1100);
    expect(sessionVolumeKg([])).toBe(0);
  });

  it("counts both dumbbells when each hand holds one, and one for a single dumbbell", () => {
    // 20 kg per dumbbell × 10 reps, two dumbbells: 400 kg.
    expect(sessionVolumeKg([mkSet("dumbbell-bench-press", 20, 10)])).toBe(400);
    // One dumbbell held at the chest: 20 × 10.
    expect(sessionVolumeKg([mkSet("goblet-squat", 20, 10)])).toBe(200);
    expect(sessionVolumeKg([mkSet("single-arm-dumbbell-row", 20, 10)])).toBe(200);
    // The stored set itself is unchanged: weight stays per dumbbell.
    const set = mkSet("dumbbell-curl", 12.5, 10);
    expect(sessionVolumeKg([set])).toBe(250);
    expect(set.weightKg).toBe(12.5);
  });
});
