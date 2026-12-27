import { describe, expect, it } from "vitest";

import type { Program, TrainingPlan } from "@/lib/types";

import {
  activeReviewUndo,
  clearReviewUndo,
  REVIEW_UNDO_KEY,
  saveReviewUndo,
  type ReviewUndo,
} from "./review-undo";

class Mem {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

const plan = (sets: number): TrainingPlan =>
  ({
    days: [
      {
        key: "a",
        weekday: 1,
        kind: "training",
        exercises: [
          { exerciseId: "barbell-bench-press", sets, repMin: 6, repMax: 10, targetRir: 2, restSeconds: 120 },
        ],
      },
    ],
  }) as unknown as TrainingPlan;

const program = (p: TrainingPlan, id = "prog-1") => ({ id, plan: p }) as Program;

const entry = (at: string): ReviewUndo => ({
  programId: "prog-1",
  recommendationIds: ["add-sets-chest"],
  before: plan(3),
  beforeCustomized: false,
  after: plan(4),
  appliedAt: at,
});

describe("review undo", () => {
  const now = new Date("2026-12-27T12:00:00Z");

  it("offers undo while the plan is still the one the review produced", () => {
    const kv = new Mem();
    saveReviewUndo(entry("2026-12-27T11:00:00Z"), kv);
    expect(activeReviewUndo(program(plan(4)), now, kv)?.recommendationIds).toEqual(["add-sets-chest"]);
    // Edited since (or a different program): undo belongs to the plan editor now.
    expect(activeReviewUndo(program(plan(5)), now, kv)).toBeNull();
    expect(activeReviewUndo(program(plan(4), "prog-2"), now, kv)).toBeNull();
    expect(activeReviewUndo(null, now, kv)).toBeNull();
  });

  it("expires after a week and can be cleared", () => {
    const kv = new Mem();
    saveReviewUndo(entry("2026-12-19T11:00:00Z"), kv);
    expect(activeReviewUndo(program(plan(4)), now, kv)).toBeNull();
    saveReviewUndo(entry("2026-12-27T11:00:00Z"), kv);
    clearReviewUndo(kv);
    expect(kv.getItem(REVIEW_UNDO_KEY)).toBeNull();
  });

  it("ignores broken stored data", () => {
    const kv = new Mem();
    kv.setItem(REVIEW_UNDO_KEY, "{not json");
    expect(activeReviewUndo(program(plan(4)), now, kv)).toBeNull();
  });
});
