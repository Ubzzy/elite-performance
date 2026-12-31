/**
 * Workouts belong to the local day they started on. These tests run in real
 * time zones (Node applies a change to process.env.TZ at once) so a workout
 * started at 7:50 PM in Toronto (00:49 UTC the next day) still counts today.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { loadCoachContext } from "@/lib/domain/coach/context";
import { weekSnapshot } from "@/lib/domain/coach/week";
import { computeMuscleActivity, rangeFor } from "@/lib/domain/training/muscle-activity";
import { findPersonalRecords } from "@/lib/domain/training/progression";
import { emptyProfile } from "@/lib/coach/test-fixtures";
import { recordTimeline } from "@/lib/training/records";
import type { WorkoutSession, WorkoutSet } from "@/lib/types";

import { LocalDataStore, MemoryStorage } from "./local-store";
import { inTimestampRange, localDateOf, localDayStartIso, toIsoDate } from "./store";

function useTimeZone(tz: string) {
  let before: string | undefined;
  beforeEach(() => {
    before = process.env.TZ;
    process.env.TZ = tz;
  });
  afterEach(() => {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  });
}

const session = (id: string, startedAt: string, completedAt: string | null): WorkoutSession => ({
  id,
  userId: "ignored",
  programId: null,
  dayKey: null,
  title: `Legs ${id}`,
  startedAt,
  completedAt,
  notes: null,
  exerciseNotes: {},
});

const calfSet = (id: string, sessionId: string, setNumber: number, weightKg = 40): WorkoutSet => ({
  id,
  sessionId,
  userId: "ignored",
  exerciseId: "seated-calf-raise",
  exerciseOrder: 0,
  setNumber,
  weightKg,
  reps: 12,
  rir: 1,
  completed: true,
  isWarmup: false,
  substitutedFrom: null,
  updatedAt: "2026-12-31T02:29:00.000Z",
});

async function storeWith(id: string, startedAt: string, completedAt: string): Promise<LocalDataStore> {
  const store = new LocalDataStore(new MemoryStorage());
  await store.saveSession(session(id, startedAt, completedAt));
  await store.saveSets([1, 2, 3].map((n) => calfSet(`${id}-${n}`, id, n)));
  return store;
}

// Dec 30, 7:49:59 PM in Toronto; finished 9:29 PM. Checked at 9:35 PM.
const EVENING_START = "2026-12-31T00:49:59.000Z";
const EVENING_END = "2026-12-31T02:29:00.000Z";
const EVENING_NOW = new Date("2026-12-31T02:35:00.000Z");

describe("in Toronto (behind UTC)", () => {
  useTimeZone("America/Toronto");

  it("gives an evening timestamp its local date", () => {
    expect(localDateOf(EVENING_START)).toBe("2026-12-30");
    expect(localDateOf("2026-12-30")).toBe("2026-12-30");
    expect(toIsoDate(EVENING_NOW)).toBe("2026-12-30");
  });

  it("starts each day at local midnight, keeping 23- and 25-hour days across clock changes", () => {
    expect(localDayStartIso("2026-12-30")).toBe("2026-12-30T05:00:00.000Z");
    expect(localDayStartIso("2026-12-30", 1)).toBe("2026-12-31T05:00:00.000Z");
    // Clocks go forward on Sunday March 8, 2026 (a 23-hour day).
    expect(localDayStartIso("2026-03-08")).toBe("2026-03-08T05:00:00.000Z");
    expect(localDayStartIso("2026-03-08", 1)).toBe("2026-03-09T04:00:00.000Z");
    // Clocks go back on Sunday November 1, 2026 (a 25-hour day).
    expect(localDayStartIso("2026-11-01")).toBe("2026-11-01T04:00:00.000Z");
    expect(localDayStartIso("2026-11-01", 1)).toBe("2026-11-02T05:00:00.000Z");
    // Month and year ends roll over.
    expect(localDayStartIso("2026-12-31", 1)).toBe("2027-01-01T05:00:00.000Z");
  });

  it("matches timestamps by local day", () => {
    expect(inTimestampRange(EVENING_START, { from: "2026-12-30", to: "2026-12-30" })).toBe(true);
    expect(inTimestampRange(EVENING_START, { from: "2026-12-31", to: "2026-12-31" })).toBe(false);
  });

  it("lists an evening workout on its own day in the demo store", async () => {
    const store = await storeWith("eve", EVENING_START, EVENING_END);
    const today = await store.listSessions({ range: { from: "2026-12-30", to: "2026-12-30" } });
    expect(today.map((s) => s.session.id)).toEqual(["eve"]);
    expect(await store.listSessions({ range: { from: "2026-12-31", to: "2026-12-31" } })).toEqual([]);
  });

  it("shows tonight's workout on the muscle map", async () => {
    const store = await storeWith("eve", EVENING_START, EVENING_END);
    for (const kind of ["this_week", "last_7", "last_30"] as const) {
      const range = rangeFor(kind, EVENING_NOW);
      expect(range.to).toBe("2026-12-30");
      // Same read the muscle page makes.
      const sessions = await store.listSessions({ range: { from: range.from, to: range.to } });
      expect(sessions).toHaveLength(1);
      expect(computeMuscleActivity(sessions, range).calves.directSets).toBe(3);
    }
  });

  it("counts tonight's workout in the dashboard week", async () => {
    const store = await storeWith("eve", EVENING_START, EVENING_END);
    const ctx = await loadCoachContext(store, emptyProfile(), EVENING_NOW);
    expect(ctx.today).toBe("2026-12-30");
    expect(ctx.sessions.map((s) => s.session.id)).toEqual(["eve"]);
    const day = weekSnapshot(ctx).days.find((d) => d.date === "2026-12-30");
    expect(day?.sessions.map((s) => s.sets)).toEqual([3]);
  });

  it("dates personal records by the local day", async () => {
    const store = await storeWith("eve", EVENING_START, EVENING_END);
    const sessions = await store.listSessions();
    expect(findPersonalRecords(sessions).every((r) => r.achievedOn === "2026-12-30")).toBe(true);
    // A later, heavier evening session sets a record on its own local day.
    await store.saveSession(session("eve2", "2027-01-02T01:00:00.000Z", "2027-01-02T02:00:00.000Z"));
    await store.saveSets([calfSet("eve2-1", "eve2", 1, 50)]);
    const events = recordTimeline(await store.listSessions());
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((e) => e.date === "2027-01-01")).toBe(true);
  });
});

describe("in Tokyo (ahead of UTC)", () => {
  useTimeZone("Asia/Tokyo");

  // Dec 25, 8 AM in Tokyo is still Dec 24 in UTC.
  const MORNING_START = "2026-12-24T23:00:00.000Z";
  const MORNING_END = "2026-12-25T00:15:00.000Z";
  // Dec 31, 10 AM in Tokyo.
  const NOW = new Date("2026-12-31T01:00:00.000Z");

  it("gives an early-morning timestamp its local date", () => {
    expect(localDateOf(MORNING_START)).toBe("2026-12-25");
    expect(localDayStartIso("2026-12-25")).toBe("2026-12-24T15:00:00.000Z");
    expect(localDayStartIso("2026-12-25", 1)).toBe("2026-12-25T15:00:00.000Z");
  });

  it("keeps a morning workout on the first day of a range", async () => {
    const store = await storeWith("am", MORNING_START, MORNING_END);
    const range = rangeFor("last_7", NOW);
    expect(range.from).toBe("2026-12-25");
    const sessions = await store.listSessions({ range: { from: range.from, to: range.to } });
    expect(sessions.map((s) => s.session.id)).toEqual(["am"]);
    expect(computeMuscleActivity(sessions, range).calves.directSets).toBe(3);
    // And not on the day before.
    expect(await store.listSessions({ range: { from: "2026-12-24", to: "2026-12-24" } })).toEqual([]);
  });

  it("counts it in the dashboard week", async () => {
    const store = await storeWith("am", MORNING_START, MORNING_END);
    const ctx = await loadCoachContext(store, emptyProfile(), new Date("2026-12-25T03:00:00.000Z"));
    expect(ctx.today).toBe("2026-12-25");
    const day = weekSnapshot(ctx).days.find((d) => d.date === "2026-12-25");
    expect(day?.sessions.map((s) => s.sets)).toEqual([3]);
  });
});
