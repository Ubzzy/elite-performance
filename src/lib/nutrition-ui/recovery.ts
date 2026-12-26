/** Labels and small pure helpers for the recovery check-in UI. */
import type { ReadinessLevel, RecoveryCheckin } from "@/lib/types";

export type ScaleKey = "sleepQuality" | "energy" | "soreness" | "stress";

export interface ScaleSpec {
  key: ScaleKey;
  label: string;
  /** Index 0 is the label for 1, index 4 for 5. */
  labels: [string, string, string, string, string];
}

export const CHECKIN_SCALES: readonly ScaleSpec[] = [
  { key: "sleepQuality", label: "Sleep quality", labels: ["Poor", "Fair", "OK", "Good", "Great"] },
  { key: "energy", label: "Energy", labels: ["Drained", "Low", "OK", "Good", "Energetic"] },
  { key: "soreness", label: "Soreness", labels: ["None", "Mild", "Moderate", "Sore", "Very sore"] },
  { key: "stress", label: "Stress", labels: ["Calm", "Low", "Moderate", "High", "Very high"] },
];

export const READINESS_LABEL: Record<ReadinessLevel, string> = {
  train: "Train as planned",
  reduce: "Reduce intensity or volume",
  recover: "Prioritize recovery",
};

export const READINESS_TONE: Record<ReadinessLevel, "success" | "warning" | "danger"> = {
  train: "success",
  reduce: "warning",
  recover: "danger",
};

export type CheckinDraft = Pick<
  RecoveryCheckin,
  "sleepHours" | "sleepQuality" | "energy" | "soreness" | "stress" | "painFlag" | "note"
>;

export const NEUTRAL_DRAFT: Omit<CheckinDraft, "sleepHours"> = {
  sleepQuality: 3,
  energy: 3,
  soreness: 3,
  stress: 3,
  painFlag: false,
  note: null,
};

/** Clamp a 1–5 value; anything invalid becomes 3. */
export function clampScale(v: number): number {
  return Number.isFinite(v) ? Math.min(5, Math.max(1, Math.round(v))) : 3;
}

/** Draft for the form: today's check-in if it exists, else neutral values. */
export function draftFrom(existing: RecoveryCheckin | null, typicalSleepHours: number | null): CheckinDraft {
  if (existing) {
    return {
      sleepHours: existing.sleepHours,
      sleepQuality: clampScale(existing.sleepQuality),
      energy: clampScale(existing.energy),
      soreness: clampScale(existing.soreness),
      stress: clampScale(existing.stress),
      painFlag: existing.painFlag,
      note: existing.note,
    };
  }
  return { ...NEUTRAL_DRAFT, sleepHours: typicalSleepHours ?? null };
}

/** Normalise a draft into a check-in ready to save. */
export function checkinFromDraft(
  draft: CheckinDraft,
  ctx: { id: string; userId: string; checkinDate: string },
): RecoveryCheckin {
  const hours =
    typeof draft.sleepHours === "number" && Number.isFinite(draft.sleepHours)
      ? Math.min(24, Math.max(0, Math.round(draft.sleepHours * 2) / 2))
      : null;
  const note = draft.note?.trim() ? draft.note.trim().slice(0, 500) : null;
  return {
    id: ctx.id,
    userId: ctx.userId,
    checkinDate: ctx.checkinDate,
    sleepHours: hours,
    sleepQuality: clampScale(draft.sleepQuality),
    energy: clampScale(draft.energy),
    soreness: clampScale(draft.soreness),
    stress: clampScale(draft.stress),
    painFlag: draft.painFlag,
    note,
  };
}
