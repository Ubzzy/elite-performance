import { describe, expect, it } from "vitest";

import type { SessionWithSets, WorkoutSession, WorkoutSet } from "@/lib/types";

import { beatsBests, bestsFromHistory, bestsSummary, liveRecords } from "./live-pr";
import { muscleBreakdown, recordTimeline } from "./records";
import { nextIncompleteSet } from "./workout";

function session(id: string, startedAt: string, completed = true): WorkoutSession {
  return {
    id,
    userId: "u",
    programId: null,
    dayKey: null,
    title: "Session",
    startedAt,
    completedAt: completed ? startedAt : null,
    notes: null,
    exerciseNotes: {},
  };
}

let n = 0;
function set(patch: Partial<WorkoutSet>): WorkoutSet {
  n += 1;
  return {
    id: `s${n}`,
    sessionId: "cur",
    userId: "u",
    exerciseId: "barbell-bench-press",
    exerciseOrder: 0,
    setNumber: 1,
    weightKg: 80,
    reps: 8,
    rir: null,
    completed: true,
    isWarmup: false,
    substitutedFrom: null,
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...patch,
  };
}

const history: SessionWithSets[] = [
  {
    session: session("h1", "2026-12-01T10:00:00.000Z"),
    sets: [
      set({ sessionId: "h1", weightKg: 80, reps: 8 }),
      set({ sessionId: "h1", weightKg: 85, reps: 5, setNumber: 2 }),
      set({ sessionId: "h1", exerciseId: "push-up", weightKg: null, reps: 20 }),
      // Warm-ups and incomplete sets never count.
      set({ sessionId: "h1", weightKg: 120, reps: 1, isWarmup: true }),
      set({ sessionId: "h1", weightKg: 130, reps: 1, completed: false }),
    ],
  },
];

describe("bestsFromHistory", () => {
  it("reads e1RM, heaviest weight and unloaded reps from completed working sets", () => {
    expect(bestsFromHistory(history, "barbell-bench-press")).toEqual({
      e1rmKg: 101.3, // 80 × (1 + 8/30) = 101.33 beats 85 × (1 + 5/30) = 99.17
      weightKg: 85,
      reps: null,
    });
    expect(bestsFromHistory(history, "push-up")).toEqual({ e1rmKg: null, weightKg: null, reps: 20 });
  });

  it("is empty for an exercise with no history", () => {
    expect(bestsFromHistory(history, "barbell-back-squat")).toEqual({
      e1rmKg: null,
      weightKg: null,
      reps: null,
    });
  });
});

describe("beatsBests", () => {
  const bests = { e1rmKg: 101.3, weightKg: 85, reps: 20 };
  it("needs a strictly better value", () => {
    expect(beatsBests(set({ weightKg: 80, reps: 8 }), bests)).toEqual([]);
    expect(beatsBests(set({ weightKg: 80, reps: 9 }), bests)).toEqual(["e1rm"]);
    expect(beatsBests(set({ weightKg: 87.5, reps: 3 }), bests)).toEqual(["weight"]);
    expect(beatsBests(set({ weightKg: 87.5, reps: 6 }), bests)).toEqual(["e1rm", "weight"]);
    expect(beatsBests(set({ weightKg: null, reps: 21 }), bests)).toEqual(["reps"]);
  });

  it("ignores warm-ups, incomplete sets and missing reps", () => {
    expect(beatsBests(set({ weightKg: 100, reps: 5, isWarmup: true }), bests)).toEqual([]);
    expect(beatsBests(set({ weightKg: 100, reps: 5, completed: false }), bests)).toEqual([]);
    expect(beatsBests(set({ weightKg: 100, reps: null }), bests)).toEqual([]);
  });

  it("never reports a record without an earlier best", () => {
    expect(
      beatsBests(set({ weightKg: 200, reps: 10 }), { e1rmKg: null, weightKg: null, reps: null }),
    ).toEqual([]);
  });
});

describe("liveRecords", () => {
  it("badges a set that beats the pre-session best, once per improvement", () => {
    const a = set({ setNumber: 1, weightKg: 87.5, reps: 5 }); // weight PR (e1RM 102.1 also beats 101.3)
    const b = set({ setNumber: 2, weightKg: 87.5, reps: 5 }); // same as a: not a new best again
    const c = set({ setNumber: 3, weightKg: 87.5, reps: 6 }); // e1RM beats a
    const d = set({ setNumber: 4, weightKg: 90, reps: 3, completed: false }); // not done yet
    const out = liveRecords([c, a, d, b], { "barbell-bench-press": history });
    expect([...out.keys()]).toEqual([a.id, c.id]);
    expect(out.get(a.id)?.kinds).toEqual(["e1rm", "weight"]);
    expect(out.get(a.id)?.previous).toEqual({ e1rm: 101.3, weight: 85 });
    expect(out.get(c.id)?.kinds).toEqual(["e1rm"]);
    expect(out.get(c.id)?.value.e1rm).toBe(105);
  });

  it("skips exercises whose history is unknown or empty", () => {
    const s = set({ exerciseId: "barbell-back-squat", weightKg: 140, reps: 5 });
    expect(liveRecords([s], {}).size).toBe(0);
    expect(liveRecords([s], { "barbell-back-squat": [] }).size).toBe(0);
  });

  it("detects unloaded rep records", () => {
    const s = set({ exerciseId: "push-up", weightKg: null, reps: 22 });
    expect(liveRecords([s], { "push-up": history }).get(s.id)?.kinds).toEqual(["reps"]);
  });
});

describe("recordTimeline", () => {
  const mk = (id: string, date: string, sets: Partial<WorkoutSet>[], completed = true): SessionWithSets => ({
    session: session(id, `${date}T10:00:00.000Z`, completed),
    sets: sets.map((p) => set({ sessionId: id, ...p })),
  });

  it("emits an event only when a session beats the running best", () => {
    const sessions = [
      mk("a", "2026-11-01", [{ weightKg: 80, reps: 8 }]),
      mk("b", "2026-11-08", [{ weightKg: 80, reps: 8 }]), // equal: no event
      mk("c", "2026-11-15", [{ weightKg: 82.5, reps: 8 }]), // e1RM + weight
      mk("d", "2026-11-22", [{ weightKg: 70, reps: 15 }]), // e1RM only (105 > 104.5)
      mk("e", "2026-11-29", [{ weightKg: 200, reps: 1 }], false), // not completed: ignored
    ];
    const events = recordTimeline(sessions);
    expect(events.map((e) => e.sessionId)).toEqual(["c", "d"]);
    expect(events[0].records.map((r) => r.kind)).toEqual(["e1rm", "weight"]);
    expect(events[0].records[1]).toEqual({ kind: "weight", value: 82.5, previous: 80 });
    expect(events[0]).toMatchObject({ date: "2026-11-15", weightKg: 82.5, reps: 8 });
    expect(events[1].records).toEqual([{ kind: "e1rm", value: 105, previous: 104.5 }]);
  });

  it("does not call a first exposure a record and handles unloaded lifts", () => {
    const sessions = [
      mk("a", "2026-11-01", [{ exerciseId: "push-up", weightKg: null, reps: 15 }]),
      mk("b", "2026-11-03", [{ exerciseId: "push-up", weightKg: null, reps: 18 }]),
    ];
    const events = recordTimeline(sessions);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ exerciseId: "push-up", weightKg: null, reps: 18 });
    expect(events[0].records).toEqual([{ kind: "reps_at_weight", value: 18, previous: 15 }]);
  });

  it("uses the provided date mapping", () => {
    const sessions = [
      mk("a", "2026-11-01", [{ weightKg: 80, reps: 8 }]),
      mk("b", "2026-11-02", [{ weightKg: 85, reps: 8 }]),
    ];
    expect(recordTimeline(sessions, () => "local")[0].date).toBe("local");
  });
});

describe("muscleBreakdown", () => {
  it("weights primary muscles 1 and secondary 0.5, completed working sets only", () => {
    const rows = muscleBreakdown([
      set({ setNumber: 1 }),
      set({ setNumber: 2 }),
      set({ setNumber: 3, completed: false }),
      set({ setNumber: 4, isWarmup: true }),
    ]);
    const chest = rows.find((r) => r.muscle === "chest");
    expect(chest?.sets).toBe(2);
    expect(rows[0].sets).toBeGreaterThanOrEqual(rows[rows.length - 1].sets);
    expect(rows.some((r) => r.sets === 1)).toBe(true); // a secondary muscle at 0.5 × 2
  });

  it("is empty with nothing completed", () => {
    expect(muscleBreakdown([set({ completed: false })])).toEqual([]);
  });
});

describe("nextIncompleteSet", () => {
  it("returns the first incomplete set in workout order", () => {
    const a = set({ exerciseOrder: 1, setNumber: 1, completed: false });
    const b = set({ exerciseOrder: 0, setNumber: 2, completed: false });
    const c = set({ exerciseOrder: 0, setNumber: 1, completed: true });
    expect(nextIncompleteSet([a, b, c])?.id).toBe(b.id);
    expect(nextIncompleteSet([c])).toBeNull();
  });
});

describe("bestsSummary", () => {
  it("is null when there is no record yet", () => {
    expect(bestsSummary({ e1rmKg: null, weightKg: null, reps: null }, "metric")).toBeNull();
  });

  it("shows the heaviest load and the estimated 1RM", () => {
    expect(bestsSummary({ e1rmKg: 116.66, weightKg: 100, reps: null }, "metric")).toBe(
      "Heaviest 100 kg · est. 1RM 116.5 kg",
    );
  });

  it("shows unloaded reps with the right plural", () => {
    expect(bestsSummary({ e1rmKg: null, weightKg: null, reps: 1 }, "metric")).toBe("1 rep without load");
    expect(bestsSummary({ e1rmKg: null, weightKg: null, reps: 15 }, "metric")).toBe("15 reps without load");
  });

  it("converts to pounds for imperial units", () => {
    expect(bestsSummary({ e1rmKg: null, weightKg: 100, reps: null }, "imperial")).toBe("Heaviest 220.5 lb");
  });
});
