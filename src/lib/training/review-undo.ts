import type { Program, TrainingPlan } from "@/lib/types";

import { samePlanDays } from "./plan-edits";

/**
 * The last plan change applied from the weekly review, kept on this device so
 * it can be undone. Undo is offered while the plan is still exactly the one
 * the review produced (any later edit makes the plan editor the place to
 * change it) and for at most a week.
 */
export interface ReviewUndo {
  programId: string;
  /** Recommendation ids that were applied. */
  recommendationIds: string[];
  before: TrainingPlan;
  beforeCustomized: boolean;
  after: TrainingPlan;
  appliedAt: string;
}

export const REVIEW_UNDO_KEY = "ep-review-undo-v1";
export const REVIEW_UNDO_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function storage(): KeyValue | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function saveReviewUndo(entry: ReviewUndo, kv: KeyValue | null = storage()): void {
  try {
    kv?.setItem(REVIEW_UNDO_KEY, JSON.stringify(entry));
  } catch {
    // Storage full or blocked: the change still applies, only Undo is lost.
  }
}

export function clearReviewUndo(kv: KeyValue | null = storage()): void {
  try {
    kv?.removeItem(REVIEW_UNDO_KEY);
  } catch {
    // ignore
  }
}

function readReviewUndo(kv: KeyValue | null): ReviewUndo | null {
  try {
    const raw = kv?.getItem(REVIEW_UNDO_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as ReviewUndo;
    return v && typeof v.programId === "string" && v.before && v.after ? v : null;
  } catch {
    return null;
  }
}

/** The undo entry that still applies to `program`, or null. */
export function activeReviewUndo(
  program: Program | null,
  now: Date = new Date(),
  kv: KeyValue | null = storage(),
): ReviewUndo | null {
  const entry = readReviewUndo(kv);
  if (!entry || !program || entry.programId !== program.id) return null;
  if (now.getTime() - Date.parse(entry.appliedAt) > REVIEW_UNDO_MAX_AGE_MS) return null;
  return samePlanDays(program.plan, entry.after) ? entry : null;
}
