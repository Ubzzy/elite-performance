import { describe, expect, it } from "vitest";

import type { SessionWithSets, WorkoutSession, WorkoutSet } from "@/lib/types";

import {
  EXERCISE_NOTE_MAX,
  SESSION_NOTE_MAX,
  addDraftSet,
  applyTiming,
  clampNote,
  cleanSessionNote,
  draftChanges,
  draftFrom,
  durationMinutes,
  fromLocalInput,
  hasDraftChanges,
  previousNote,
  removeDraftSet,
  toLocalInput,
  validateDraft,
  validateSetEdit,
  withExerciseNote,
} from "./history-edits";

const NOW = new Date("2026-12-20T18:00:00.000Z");

function session(id: string, startedAt: string, extra: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id,
    userId: "u1",
    programId: "p1",
    dayKey: "upper-a",
    title: "Upper A",
    startedAt,
    completedAt: new Date(Date.parse(startedAt) + 55 * 60_000).toISOString(),
    notes: null,
    exerciseNotes: {},
    ...extra,
  };
}

function set(id: string, order: number, n: number, extra: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id,
    sessionId: "s1",
    userId: "u1",
    exerciseId: order === 0 ? "barbell-bench-press" : "lat-pulldown",
    exerciseOrder: order,
    setNumber: n,
    weightKg: 80,
    reps: 8,
    rir: 2,
    completed: true,
    isWarmup: false,
    substitutedFrom: null,
    updatedAt: "2026-12-19T10:00:00.000Z",
    ...extra,
  };
}

function item(): SessionWithSets {
  return {
    session: session("s1", "2026-12-19T10:00:00.000Z", { exerciseNotes: { "lat-pulldown": "Use straps" } }),
    sets: [set("a", 0, 1), set("b", 0, 2), set("c", 0, 3), set("d", 1, 1)],
  };
}

describe("notes", () => {
  it("clamps notes to the limit", () => {
    expect(clampNote("x".repeat(EXERCISE_NOTE_MAX + 20))).toHaveLength(EXERCISE_NOTE_MAX);
    expect(clampNote("short")).toBe("short");
  });

  it("sets, trims and removes exercise notes without mutating", () => {
    const notes = { a: "one" };
    const next = withExerciseNote(notes, "b", "  two  ");
    expect(next).toEqual({ a: "one", b: "two" });
    expect(notes).toEqual({ a: "one" });
    expect(withExerciseNote(next, "a", "   ")).toEqual({ b: "two" });
    expect(withExerciseNote(null, "x", "hi")).toEqual({ x: "hi" });
  });

  it("cleans session notes", () => {
    expect(cleanSessionNote("  ")).toBeNull();
    expect(cleanSessionNote(null)).toBeNull();
    expect(cleanSessionNote(" good day ")).toBe("good day");
    expect(cleanSessionNote("y".repeat(SESSION_NOTE_MAX + 5))).toHaveLength(SESSION_NOTE_MAX);
  });

  it("finds the previous session's note for an exercise", () => {
    const history: SessionWithSets[] = [
      {
        session: session("old", "2026-12-10T10:00:00.000Z", {
          exerciseNotes: { "barbell-bench-press": "Old" },
        }),
        sets: [set("x", 0, 1)],
      },
      {
        session: session("recent", "2026-12-15T10:00:00.000Z", {
          exerciseNotes: { "barbell-bench-press": " Elbows tucked " },
        }),
        sets: [set("y", 0, 1)],
      },
      {
        session: session("current", "2026-12-20T10:00:00.000Z", {
          exerciseNotes: { "barbell-bench-press": "Now" },
        }),
        sets: [set("z", 0, 1)],
      },
    ];
    expect(previousNote(history, "barbell-bench-press", "current")).toBe("Elbows tucked");
  });

  it("returns null when the previous session had no note for it", () => {
    const history: SessionWithSets[] = [
      {
        session: session("old", "2026-12-10T10:00:00.000Z", {
          exerciseNotes: { "barbell-bench-press": "Old" },
        }),
        sets: [set("x", 0, 1)],
      },
      { session: session("recent", "2026-12-15T10:00:00.000Z"), sets: [set("y", 0, 1)] },
    ];
    expect(previousNote(history, "barbell-bench-press")).toBeNull();
    expect(previousNote([], "barbell-bench-press")).toBeNull();
  });

  it("tolerates sessions without an exerciseNotes map", () => {
    const legacy = {
      ...session("old", "2026-12-10T10:00:00.000Z"),
      exerciseNotes: undefined,
    } as unknown as WorkoutSession;
    expect(previousNote([{ session: legacy, sets: [set("x", 0, 1)] }], "barbell-bench-press")).toBeNull();
  });
});

describe("validateSetEdit", () => {
  it("accepts a normal set and an empty, not-done set", () => {
    expect(validateSetEdit({ weightKg: 100, reps: 5, rir: 1, completed: true })).toEqual({});
    expect(validateSetEdit({ weightKg: null, reps: null, rir: null, completed: false })).toEqual({});
  });

  it("requires reps for a completed set", () => {
    expect(validateSetEdit({ weightKg: 60, reps: null, rir: null, completed: true }).reps).toBeDefined();
  });

  it("rejects out-of-range values", () => {
    expect(validateSetEdit({ weightKg: -1, reps: 5, rir: null, completed: true }).weightKg).toBeDefined();
    expect(validateSetEdit({ weightKg: 1001, reps: 5, rir: null, completed: true }).weightKg).toBeDefined();
    expect(
      validateSetEdit({ weightKg: Number.NaN, reps: 5, rir: null, completed: true }).weightKg,
    ).toBeDefined();
    expect(validateSetEdit({ weightKg: 60, reps: 5.5, rir: null, completed: true }).reps).toBeDefined();
    expect(validateSetEdit({ weightKg: 60, reps: 1001, rir: null, completed: true }).reps).toBeDefined();
    expect(validateSetEdit({ weightKg: 60, reps: 5, rir: 11, completed: true }).rir).toBeDefined();
    expect(validateSetEdit({ weightKg: 60, reps: 5, rir: -1, completed: true }).rir).toBeDefined();
  });

  it("uses each exercise's own limit: 101 reps is refused, a 120-second plank is fine", () => {
    const set = (exerciseId: string, reps: number) =>
      validateSetEdit({ exerciseId, weightKg: null, reps, rir: null, completed: true });
    expect(set("plank", 120).reps).toBeUndefined();
    expect(set("plank", 900).reps).toBeUndefined();
    expect(set("plank", 901).reps).toBeDefined();
    expect(set("push-up", 100).reps).toBeUndefined();
    expect(set("push-up", 101).reps).toBeDefined();
    expect(set("farmer-carry", 1000).reps).toBeUndefined();
  });
});

describe("timing", () => {
  it("round-trips local input values", () => {
    const iso = "2026-12-19T10:07:00.000Z";
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso);
  });

  it("rejects malformed and rolled-over local values", () => {
    expect(fromLocalInput("")).toBeNull();
    expect(fromLocalInput("2026-12-19")).toBeNull();
    expect(fromLocalInput("2026-02-30T10:00")).toBeNull();
    expect(fromLocalInput("2026-12-19T25:00")).toBeNull();
    expect(toLocalInput("nope")).toBe("");
  });

  it("computes whole-minute durations", () => {
    expect(durationMinutes("2026-12-19T10:00:00Z", "2026-12-19T10:55:29Z")).toBe(55);
    expect(durationMinutes("2026-12-19T10:00:00Z", null)).toBeNull();
    expect(durationMinutes("2026-12-19T10:00:00Z", "2026-12-19T09:00:00Z")).toBe(0);
  });

  it("builds completedAt = startedAt + duration (never before the start)", () => {
    const start = toLocalInput("2026-12-19T10:00:00.000Z");
    const r = applyTiming(start, 75, NOW);
    expect(r).toEqual({
      ok: true,
      startedAt: "2026-12-19T10:00:00.000Z",
      completedAt: "2026-12-19T11:15:00.000Z",
    });
    if (r.ok) expect(Date.parse(r.completedAt)).toBeGreaterThanOrEqual(Date.parse(r.startedAt));
  });

  it("rejects bad durations and future starts", () => {
    const start = toLocalInput("2026-12-19T10:00:00.000Z");
    expect(applyTiming(start, 0, NOW)).toMatchObject({ ok: false, errors: { duration: expect.any(String) } });
    expect(applyTiming(start, 601, NOW)).toMatchObject({ ok: false });
    expect(applyTiming(start, 12.5, NOW)).toMatchObject({ ok: false });
    expect(applyTiming(start, null, NOW)).toMatchObject({ ok: false });
    expect(applyTiming("garbage", 30, NOW)).toMatchObject({
      ok: false,
      errors: { start: expect.any(String) },
    });
    const future = toLocalInput("2026-12-21T10:00:00.000Z");
    expect(applyTiming(future, 30, NOW)).toMatchObject({ ok: false, errors: { start: /future/ } });
  });
});

describe("draft sets", () => {
  const ctx = { newId: () => "new", nowIso: "2026-12-20T00:00:00.000Z" };

  it("adds a completed copy of the exercise's last set", () => {
    const sets = item().sets;
    const next = addDraftSet(sets, 0, ctx);
    const added = next.find((s) => s.id === "new")!;
    expect(added).toMatchObject({
      exerciseOrder: 0,
      setNumber: 4,
      weightKg: 80,
      reps: 8,
      rir: null,
      completed: true,
    });
    expect(sets).toHaveLength(4);
  });

  it("does nothing for an exercise with no sets", () => {
    expect(addDraftSet(item().sets, 7, ctx)).toHaveLength(4);
  });

  it("removes a set and renumbers its exercise", () => {
    const sets = item().sets;
    const next = removeDraftSet(sets, "a");
    expect(next.map((s) => [s.id, s.setNumber])).toEqual([
      ["b", 1],
      ["c", 2],
      ["d", 1],
    ]);
    expect(sets[1].setNumber).toBe(2);
    expect(removeDraftSet(sets, "missing")).toHaveLength(4);
  });
});

describe("validateDraft / draftChanges", () => {
  it("an untouched draft is valid and has no changes", () => {
    const original = item();
    const draft = draftFrom(original);
    expect(validateDraft(draft, NOW).count).toBe(0);
    const changes = draftChanges(original, draft, "stamp", NOW);
    expect(hasDraftChanges(changes)).toBe(false);
  });

  it("reports set and timing errors", () => {
    const draft = draftFrom(item());
    draft.sets[0] = { ...draft.sets[0], reps: null };
    draft.durationMinutes = 0;
    const errors = validateDraft(draft, NOW);
    expect(errors.sets.a.reps).toBeDefined();
    expect(errors.timing.duration).toBeDefined();
    expect(errors.count).toBe(2);
  });

  it("skips timing checks for an unfinished session", () => {
    const original = item();
    original.session.completedAt = null;
    const draft = draftFrom(original);
    draft.startLocal = "";
    expect(validateDraft(draft, NOW).timing).toEqual({});
  });

  it("collects only changed, added and removed sets", () => {
    const original = item();
    let sets = draftFrom(original).sets.map((s) => (s.id === "b" ? { ...s, reps: 10 } : s));
    sets = removeDraftSet(sets, "a");
    sets = addDraftSet(sets, 1, { newId: () => "e", nowIso: "x" });
    const draft = { ...draftFrom(original), sets };
    const changes = draftChanges(original, draft, "stamp", NOW);
    expect(changes.deletes).toEqual(["a"]);
    expect(changes.upserts.map((s) => s.id).sort()).toEqual(["b", "c", "e"]);
    expect(changes.upserts.every((s) => s.updatedAt === "stamp")).toBe(true);
    expect(changes.upserts.find((s) => s.id === "b")).toMatchObject({ setNumber: 1, reps: 10 });
    expect(changes.session).toBeNull();
  });

  it("saves notes trimmed and drops empty ones", () => {
    const original = item();
    const draft = draftFrom(original);
    draft.session.notes = "  felt strong ";
    draft.session.exerciseNotes = { "lat-pulldown": "  ", "barbell-bench-press": " pause reps " };
    const changes = draftChanges(original, draft, "stamp", NOW);
    expect(changes.session?.notes).toBe("felt strong");
    expect(changes.session?.exerciseNotes).toEqual({ "barbell-bench-press": "pause reps" });
  });

  it("keeps exact stored times when only the duration changes", () => {
    const original = item();
    original.session.startedAt = "2026-12-19T10:00:42.123Z";
    original.session.completedAt = "2026-12-19T10:55:42.123Z";
    const draft = draftFrom(original);
    draft.durationMinutes = 70;
    const changes = draftChanges(original, draft, "stamp", NOW);
    expect(changes.session?.startedAt).toBe("2026-12-19T10:00:42.123Z");
    expect(changes.session?.completedAt).toBe("2026-12-19T11:10:42.123Z");
  });

  it("moves the start time and keeps the duration", () => {
    const original = item();
    const draft = draftFrom(original);
    draft.startLocal = toLocalInput("2026-12-18T07:30:00.000Z");
    const changes = draftChanges(original, draft, "stamp", NOW);
    expect(changes.session?.startedAt).toBe("2026-12-18T07:30:00.000Z");
    expect(changes.session?.completedAt).toBe("2026-12-18T08:25:00.000Z");
  });

  it("draftFrom copies, so editing the draft never touches the original", () => {
    const original = item();
    const draft = draftFrom(original);
    draft.sets[0].reps = 99;
    draft.session.exerciseNotes["x"] = "y";
    expect(original.sets[0].reps).toBe(8);
    expect(original.session.exerciseNotes).toEqual({ "lat-pulldown": "Use straps" });
  });
});
