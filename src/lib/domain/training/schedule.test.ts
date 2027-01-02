import { describe, expect, it } from "vitest";
import { generatePlan } from "./program";
import { findInProgressSession, nextTrainingDay, planDayFor, sessionsThisWeek } from "./schedule";
import type { SessionWithSets } from "@/lib/types";

const plan = generatePlan(
  {
    experience: "beginner",
    goal: "muscle_gain",
    trainingDays: [1, 3, 5],
    sessionMinutes: 60,
    equipment: ["dumbbell", "bench"],
    limitations: [],
  },
  new Date("2026-12-26T12:00:00"),
);

function session(id: string, startedAt: string, completedAt: string | null): SessionWithSets {
  return {
    session: {
      id,
      userId: "u",
      programId: null,
      dayKey: null,
      title: "t",
      startedAt,
      completedAt,
      notes: null,
      exerciseNotes: {},
    },
    sets: [],
  };
}

describe("schedule", () => {
  it("finds the plan day for a weekday", () => {
    const monday = new Date("2026-12-28T09:00:00"); // a Monday
    expect(planDayFor(plan, monday)?.kind).toBe("training");
  });

  it("finds the next training day from a rest day", () => {
    const sunday = new Date("2026-12-27T09:00:00");
    const next = nextTrainingDay(plan, sunday);
    expect(next?.daysAway).toBe(1);
    expect(next?.day.weekday).toBe(1);
  });

  it("detects an unfinished recent session only", () => {
    const now = new Date("2026-12-26T12:00:00");
    const sessions = [
      session("old", "2026-12-24T10:00:00", null),
      session("done", "2026-12-26T08:00:00", "2026-12-26T09:00:00"),
      session("live", "2026-12-26T11:00:00", null),
    ];
    expect(findInProgressSession(sessions, now)?.session.id).toBe("live");
    expect(findInProgressSession(sessions.slice(0, 2), now)).toBeNull();
  });

  it("counts completed sessions in the last 7 days", () => {
    const now = new Date("2026-12-26T12:00:00");
    const sessions = [
      session("a", "2026-12-25T10:00:00", "2026-12-25T11:00:00"),
      session("b", "2026-12-15T10:00:00", "2026-12-15T11:00:00"),
      session("c", "2026-12-26T10:00:00", null),
    ];
    expect(sessionsThisWeek(sessions, now).map((s) => s.session.id)).toEqual(["a"]);
  });
});
