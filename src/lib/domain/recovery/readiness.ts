/**
 * Daily readiness: a simple, transparent estimate from a 30-second check-in.
 * It is not a diagnosis and never encourages training through pain.
 *
 * Scoring (each factor normalised to 0–1, then weighted, result 0–100):
 *   sleep hours    15  — 4 h or less → 0, 8 h or more → 1 (linear between)
 *   sleep quality  20  — 1 → 0 … 5 → 1
 *   energy         25  — 1 → 0 … 5 → 1
 *   soreness       20  — inverted: 1 (none) → 1 … 5 (very sore) → 0
 *   stress         20  — inverted: 1 (calm) → 1 … 5 (very stressed) → 0
 * When sleep hours are missing, sleep quality carries the full 35 sleep points.
 *
 * Trend: if at least 3 earlier check-ins exist and the mean base score of the
 * 3 most recent is below 50, the score drops by 5 (a run of low days).
 *
 * Levels: ≥ 70 "train", 45–69 "reduce", < 45 "recover". A pain flag always
 * gives "recover" and caps the score at 44 so the number matches the level.
 */
import type { Readiness, ReadinessLevel, RecoveryCheckin } from "@/lib/types";

export type CheckinInput = Pick<
  RecoveryCheckin,
  "sleepHours" | "sleepQuality" | "energy" | "soreness" | "stress" | "painFlag"
>;

export const READINESS_WEIGHTS = {
  sleepHours: 15,
  sleepQuality: 20,
  energy: 25,
  soreness: 20,
  stress: 20,
} as const;

export const READINESS_THRESHOLDS = { train: 70, reduce: 45 } as const;
export const TREND_WINDOW = 3;
export const TREND_LOW_MEAN = 50;
export const TREND_PENALTY = 5;
export const PAIN_SCORE_CAP = 44;

const SLEEP_MIN_H = 4;
const SLEEP_GOOD_H = 8;

const ESTIMATE = "This readiness score is an estimate, not a diagnosis.";

export const READINESS_ADVICE: Record<ReadinessLevel | "pain", string> = {
  train: `Train as planned, and adjust if anything feels off during your warm-up. ${ESTIMATE}`,
  reduce: `Consider reducing intensity or volume today, for example fewer sets or leaving a couple more reps in reserve. ${ESTIMATE}`,
  recover: `Prioritize recovery today with rest, an easy walk or light mobility work. ${ESTIMATE}`,
  pain: `Avoid training through pain today and choose rest or gentle, pain-free movement; if the pain persists or gets worse, consider seeing a qualified health professional. ${ESTIMATE}`,
};

type FactorKey = keyof typeof READINESS_WEIGHTS;

interface Factor {
  key: FactorKey;
  weight: number;
  /** 0 (worst) – 1 (best). */
  value: number;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** 1–5 scale → 0–1. Missing or invalid values count as the neutral midpoint (3). */
function scale5(v: number, inverted = false): number {
  const x = Number.isFinite(v) ? clamp(v, 1, 5) : 3;
  const n = (x - 1) / 4;
  return inverted ? 1 - n : n;
}

function factors(c: CheckinInput): Factor[] {
  const hasHours = typeof c.sleepHours === "number" && Number.isFinite(c.sleepHours) && c.sleepHours >= 0;
  const list: Factor[] = [];
  if (hasHours) {
    list.push({
      key: "sleepHours",
      weight: READINESS_WEIGHTS.sleepHours,
      value: clamp((c.sleepHours! - SLEEP_MIN_H) / (SLEEP_GOOD_H - SLEEP_MIN_H), 0, 1),
    });
  }
  list.push(
    {
      key: "sleepQuality",
      weight: READINESS_WEIGHTS.sleepQuality + (hasHours ? 0 : READINESS_WEIGHTS.sleepHours),
      value: scale5(c.sleepQuality),
    },
    { key: "energy", weight: READINESS_WEIGHTS.energy, value: scale5(c.energy) },
    { key: "soreness", weight: READINESS_WEIGHTS.soreness, value: scale5(c.soreness, true) },
    { key: "stress", weight: READINESS_WEIGHTS.stress, value: scale5(c.stress, true) },
  );
  return list;
}

/** Weighted score before trend adjustment and pain cap (0–100, rounded). */
export function baseReadinessScore(c: CheckinInput): number {
  const fs = factors(c);
  const total = fs.reduce((s, f) => s + f.weight, 0);
  const sum = fs.reduce((s, f) => s + f.weight * f.value, 0);
  return Math.round((100 * sum) / total);
}

export function levelForScore(score: number): ReadinessLevel {
  if (score >= READINESS_THRESHOLDS.train) return "train";
  if (score >= READINESS_THRESHOLDS.reduce) return "reduce";
  return "recover";
}

function fmtHours(h: number): string {
  return `${Math.round(h * 10) / 10} h`;
}

function negativeReason(f: Factor, c: CheckinInput): string {
  switch (f.key) {
    case "sleepHours":
      return `Short sleep (${fmtHours(c.sleepHours!)})`;
    case "sleepQuality":
      return "Poor sleep quality";
    case "energy":
      return "Low energy";
    case "soreness":
      return "High soreness";
    case "stress":
      return "High stress";
  }
}

function positiveReason(f: Factor, c: CheckinInput): string {
  switch (f.key) {
    case "sleepHours":
      return `Solid sleep (${fmtHours(c.sleepHours!)})`;
    case "sleepQuality":
      return "Good sleep quality";
    case "energy":
      return "Good energy";
    case "soreness":
      return "Little soreness";
    case "stress":
      return "Low stress";
  }
}

const byDate = (a: RecoveryCheckin, b: RecoveryCheckin) =>
  a.checkinDate < b.checkinDate ? -1 : a.checkinDate > b.checkinDate ? 1 : 0;

/** True when the 3 most recent earlier check-ins average below the low threshold. */
function trendIsLow(recent: readonly RecoveryCheckin[] | undefined): boolean {
  if (!recent || recent.length < TREND_WINDOW) return false;
  const last = [...recent].sort(byDate).slice(-TREND_WINDOW);
  const mean = last.reduce((s, c) => s + baseReadinessScore(c), 0) / last.length;
  return mean < TREND_LOW_MEAN;
}

/**
 * Assess today's readiness.
 * @param checkin today's check-in
 * @param recent earlier check-ins (not including today); the 3 most recent by
 *   `checkinDate` are used for the trend adjustment.
 */
export function assessReadiness(checkin: CheckinInput, recent?: readonly RecoveryCheckin[]): Readiness {
  const fs = factors(checkin);
  let score = baseReadinessScore(checkin);
  const lowTrend = trendIsLow(recent);
  if (lowTrend) score -= TREND_PENALTY;
  score = clamp(score, 0, 100);

  const reasons: string[] = [];
  let level: ReadinessLevel;
  let advice: string;

  if (checkin.painFlag) {
    score = Math.min(score, PAIN_SCORE_CAP);
    level = "recover";
    advice = READINESS_ADVICE.pain;
    reasons.push("You reported pain beyond normal soreness");
  } else {
    level = levelForScore(score);
    advice = READINESS_ADVICE[level];
  }

  // Order factors by how much they cost (negatives) or contribute (positives);
  // ties keep the fixed factor order so output is deterministic.
  const negatives = fs
    .filter((f) => f.value <= 0.5)
    .sort((a, b) => b.weight * (1 - b.value) - a.weight * (1 - a.value));
  const positives = fs.filter((f) => f.value >= 0.75).sort((a, b) => b.weight * b.value - a.weight * a.value);

  if (level === "train") {
    for (const f of positives) reasons.push(positiveReason(f, checkin));
    if (reasons.length === 0) reasons.push("Your check-in looks balanced overall");
  } else {
    for (const f of negatives) reasons.push(negativeReason(f, checkin));
    if (lowTrend)
      reasons.splice(
        Math.min(reasons.length, checkin.painFlag ? 1 : 2),
        0,
        "Your last few check-ins have been low",
      );
    if (reasons.length === 0) reasons.push("Several factors are a little below your best");
  }

  return { level, score, reasons: reasons.slice(0, 3), advice };
}

/**
 * Readiness score per check-in, oldest first. Each day uses the check-ins
 * before it for the trend adjustment, matching what `assessReadiness` showed
 * that day. If two check-ins share a date, the later one in the input wins.
 */
export function readinessTrend(checkins: readonly RecoveryCheckin[]): { date: string; score: number }[] {
  const byDay = new Map<string, RecoveryCheckin>();
  for (const c of checkins) byDay.set(c.checkinDate, c);
  const sorted = [...byDay.values()].sort(byDate);
  return sorted.map((c, i) => ({
    date: c.checkinDate,
    score: assessReadiness(c, sorted.slice(Math.max(0, i - TREND_WINDOW), i)).score,
  }));
}
