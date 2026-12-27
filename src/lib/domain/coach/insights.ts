/**
 * Deterministic, rule-based coaching insights.
 *
 * Every insight is computed only from the data in CoachContextData. A rule
 * that lacks the data it needs stays silent instead of guessing, so a brand
 * new user gets no insights at all. Thresholds are practical coaching rules of
 * thumb (documented in INSIGHT_RULES), not scientific constants, and the copy
 * never diagnoses, never pushes through pain and avoids streak pressure.
 */
import { liftUnitsOf } from "@/lib/domain/lift-units";
import { formatLength, formatWeight, roundTo } from "@/lib/domain/units";
import {
  deloadRecommendation,
  detectPlateau,
  estimate1RM,
  findPersonalRecords,
  getExercise,
  recordAmount,
  snapLoad,
  sessionVolumeKg,
  substitutesFor,
  volumeFromPlan,
  volumeFromSets,
  workingSets,
} from "@/lib/domain/training";
import { readinessTrend } from "@/lib/domain/recovery";
import type {
  CoachInsight,
  FoodEntry,
  InsightSeverity,
  MuscleGroup,
  PersonalRecord,
  PlanDay,
  SessionWithSets,
  TrainingPlan,
  UnitSystem,
  Weekday,
} from "@/lib/types";

import {
  addDaysIso,
  daysBetweenIso,
  localIsoDate,
  parseIsoDate,
  sessionLocalDate,
  type CoachContextData,
} from "./context";

/** Thresholds used by the rules below (heuristics, kept in one place for transparency). */
export const INSIGHT_RULES = {
  /** An exercise is "frequently trained" with this many sessions in the context window. */
  plateauMinSessions: 3,
  /** Most plateau insights shown. */
  maxPlateauInsights: 2,
  /** A new session-to-session gap longer than this starts a new training block (deload proxy). */
  blockGapDays: 10,
  /** Coverage: a muscle is under-trained when it got less than this share of its planned sets… */
  coverageShare: 0.5,
  /** …and the plan asks for at least this many sets of it in the window. */
  coverageMinPlannedSets: 4,
  /** PRs count as "recent" within this many days. */
  prWindowDays: 14,
  /** Readiness: compare the mean of the last N check-ins with the N before them. */
  readinessRecent: 3,
  readinessBaseline: 4,
  /** Drop (points) that counts as a falling trend, with the recent mean below `readinessLowMean`. */
  readinessDrop: 10,
  readinessLowMean: 65,
  /** Protein: logged days looked at, minimum to judge, and the adherence bands. */
  proteinDays: 7,
  proteinMinDays: 3,
  proteinLowShare: 0.85,
  proteinGoodShare: 0.95,
  proteinHitShare: 0.9,
  /** Bodyweight: window, minimum weigh-ins and minimum span. */
  weightWindowDays: 28,
  weightMinPoints: 3,
  weightMinSpanDays: 14,
  /** %/week bands by goal. */
  fatLossFastPct: 1,
  fatLossSlowPct: 0.1,
  gainFastPct: 0.5,
  gainLosingPct: 0.25,
  /** Strength runs a smaller surplus than muscle gain, so "too fast" comes sooner. */
  strengthGainFastPct: 0.35,
  recompDriftPct: 0.5,
  performanceDriftPct: 1,
  /** Missing data: sessions needed before a prompt is worth showing. */
  promptMinSessions: 2,
} as const;

const R = INSIGHT_RULES;

interface Ranked extends CoachInsight {
  priority: number;
}

function insight(
  id: string,
  severity: InsightSeverity,
  priority: number,
  title: string,
  body: string,
): Ranked {
  return { id, severity, priority, title, body, source: "rules" };
}

const exerciseName = (id: string) => getExercise(id)?.name ?? id.replace(/-/g, " ");

const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  chest: "chest",
  upper_chest: "upper chest",
  front_delts: "front delts",
  side_delts: "side delts",
  rear_delts: "rear delts",
  lats: "lats",
  upper_back: "upper back",
  traps: "traps",
  biceps: "biceps",
  triceps: "triceps",
  forearms: "forearms",
  abs: "abs",
  obliques: "obliques",
  lower_back: "lower back",
  quads: "quads",
  hamstrings: "hamstrings",
  glutes: "glutes",
  calves: "calves",
  abductors: "abductors",
  adductors: "adductors",
};

export function muscleLabel(m: MuscleGroup): string {
  return MUSCLE_LABEL[m];
}

function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Completed sessions, newest first. */
function completed(sessions: SessionWithSets[]): SessionWithSets[] {
  return sessions
    .filter((s) => s.session.completedAt)
    .sort((a, b) => b.session.startedAt.localeCompare(a.session.startedAt));
}

function inWindow(date: string, from: string, to: string): boolean {
  return date >= from && date <= to;
}

// ---------------------------------------------------------------------------
// Shared calculations (also used by the dashboard and progress screens)
// ---------------------------------------------------------------------------

export interface RecentRecord {
  record: PersonalRecord;
  /** Best value before the window, in the same unit as record.value. */
  previous: number;
}

/**
 * Personal records set on or after `since` that beat an earlier result.
 * A first-ever exposure is not counted, so nothing is called a PR without a
 * real comparison. Uses e1RM for loaded lifts and reps for unloaded ones.
 * Sorted with loaded compound lifts first, then by relative improvement.
 */
export function recentPersonalRecords(
  sessions: SessionWithSets[],
  since: string,
  until?: string,
): RecentRecord[] {
  const done = completed(sessions).filter((s) => !until || sessionLocalDate(s) <= until);
  const before = done.filter((s) => sessionLocalDate(s) < since);
  const dateById = new Map(done.map((s) => [s.session.id, sessionLocalDate(s)]));
  const key = (r: PersonalRecord) => `${r.exerciseId}|${r.kind}`;
  const prior = new Map(findPersonalRecords(before).map((r) => [key(r), r.value]));
  const out: RecentRecord[] = [];
  for (const r of findPersonalRecords(done)) {
    if (r.kind === "weight") continue; // e1RM already covers loaded lifts
    const date = dateById.get(r.sessionId);
    const previous = prior.get(key(r));
    if (!date || date < since || previous === undefined || !(r.value > previous)) continue;
    out.push({ record: { ...r, achievedOn: date }, previous });
  }
  const rank = (r: RecentRecord) =>
    (r.record.kind === "e1rm" ? 0 : 2) + (getExercise(r.record.exerciseId)?.kind === "compound" ? 0 : 1);
  const gain = (r: RecentRecord) => (r.record.value - r.previous) / r.previous;
  return out.sort(
    (a, b) =>
      rank(a) - rank(b) || gain(b) - gain(a) || a.record.exerciseId.localeCompare(b.record.exerciseId),
  );
}

/**
 * Stricter rule for records worth celebrating. Every small e1RM bump is a
 * "best" in the strict sense, but with steady training almost every lift
 * sets one each week, which makes the count meaningless. A record is notable
 * when the lift has some history to compare against and the gain is clearly
 * beyond normal week-to-week noise.
 */
export const NOTABLE_RECORD_RULES = {
  /** Estimated 1RM must beat the earlier best by at least this fraction. */
  minE1rmGain: 0.025,
  /** Unloaded exercises: at least this many more reps than the earlier best. */
  minRepGain: 2,
  /** Completed sessions with the exercise before the window. */
  minEarlierSessions: 3,
} as const;

/** Records from recentPersonalRecords that pass NOTABLE_RECORD_RULES (one per exercise). */
export function notableRecords(sessions: SessionWithSets[], since: string, until?: string): RecentRecord[] {
  const earlier = new Map<string, number>();
  for (const s of completed(sessions)) {
    if (sessionLocalDate(s) >= since) continue;
    for (const id of new Set(workingSets(s.sets).map((w) => w.exerciseId))) {
      earlier.set(id, (earlier.get(id) ?? 0) + 1);
    }
  }
  const R = NOTABLE_RECORD_RULES;
  return recentPersonalRecords(sessions, since, until).filter((r) => {
    if ((earlier.get(r.record.exerciseId) ?? 0) < R.minEarlierSessions) return false;
    if (r.record.kind === "e1rm")
      return r.previous > 0 && (r.record.value - r.previous) / r.previous >= R.minE1rmGain;
    return r.record.value - r.previous >= R.minRepGain;
  });
}

/** Plain-language description of a record, in the user's units. */
export function describeRecord(r: RecentRecord, units: UnitSystem): string {
  const name = exerciseName(r.record.exerciseId);
  if (r.record.kind === "reps_at_weight") {
    return `${name}: ${recordAmount(r.record.exerciseId, r.record.value)} (up from ${recordAmount(r.record.exerciseId, r.previous)})`;
  }
  const delta = formatWeight(r.record.value - r.previous, units);
  return `${name}: est. 1RM ${formatWeight(r.record.value, units)} (+${delta})`;
}

/** Training days of a plan whose weekday falls in [from, to] (inclusive). */
function plannedDaysBetween(plan: TrainingPlan, from: string, to: string): { date: string; day: PlanDay }[] {
  const out: { date: string; day: PlanDay }[] = [];
  for (let d = from; d <= to; d = addDaysIso(d, 1)) {
    const weekday = parseIsoDate(d).getDay() as Weekday;
    const day = plan.days.find((p) => p.weekday === weekday && p.kind === "training");
    if (day) out.push({ date: d, day });
  }
  return out;
}

/** Training-day count in a plan (sessions planned per 7 days). */
export function plannedSessionsPerWeek(plan: TrainingPlan | null | undefined): number {
  return plan ? plan.days.filter((d) => d.kind === "training").length : 0;
}

/**
 * Weeks of uninterrupted training up to `today`: the block starts after the
 * last gap longer than `blockGapDays`. Used as a proxy for "weeks since the
 * last deload" because deloads are not logged separately. Limited by how much
 * history the context holds.
 */
export function weeksInCurrentBlock(sessions: SessionWithSets[], today: string): number {
  const dates = [...new Set(completed(sessions).map(sessionLocalDate))].sort();
  if (dates.length === 0) return 0;
  let start = dates[dates.length - 1];
  for (let i = dates.length - 1; i > 0; i--) {
    if (daysBetweenIso(dates[i - 1], dates[i]) > R.blockGapDays) break;
    start = dates[i - 1];
  }
  if (daysBetweenIso(dates[dates.length - 1], today) > R.blockGapDays) return 0;
  return Math.floor(daysBetweenIso(start, today) / 7);
}

/** Exercises with completed working sets in at least `minSessions` sessions, most frequent first. */
export function frequentExercises(sessions: SessionWithSets[], minSessions: number): string[] {
  const counts = new Map<string, number>();
  for (const s of completed(sessions)) {
    for (const id of new Set(workingSets(s.sets).map((x) => x.exerciseId))) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([, n]) => n >= minSessions)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id]) => id);
}

/** Least-squares slope of y over x (x in days). */
function slopePerDay(points: { x: number; y: number }[]): number {
  const mx = mean(points.map((p) => p.x));
  const my = mean(points.map((p) => p.y));
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.x - mx) * (p.y - my);
    den += (p.x - mx) ** 2;
  }
  return den === 0 ? 0 : num / den;
}

function proteinByDay(entries: FoodEntry[]): Map<string, number> {
  const byDay = new Map<string, number>();
  for (const e of entries) {
    const v = Number.isFinite(e.proteinG) ? e.proteinG : 0;
    byDay.set(e.eatenOn, (byDay.get(e.eatenOn) ?? 0) + v);
  }
  return byDay;
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

function painRule(data: CoachContextData): Ranked[] {
  const todays = data.checkins.find((c) => c.checkinDate === data.today);
  if (!todays?.painFlag) return [];
  return [
    insight(
      "pain-today",
      "attention",
      100,
      "Pain flagged in today's check-in",
      "Skip anything that aggravates it and choose rest or gentle, pain-free movement today. If the pain persists or gets worse, consider seeing a qualified health professional.",
    ),
  ];
}

function plateauAndDeloadRules(data: CoachContextData): Ranked[] {
  const done = completed(data.sessions);
  const tracked = frequentExercises(done, R.plateauMinSessions).filter((id) => getExercise(id));
  if (tracked.length === 0) return [];
  const plateaus: { id: string; reason: string; sessions: number }[] = [];
  for (const id of tracked) {
    const ex = getExercise(id);
    if (!ex) continue;
    const res = detectPlateau(done, ex);
    if (res.plateau) plateaus.push({ id, reason: res.reason, sessions: res.sessionsCompared });
  }

  const out: Ranked[] = [];
  const readinessScores = readinessTrend(data.checkins)
    .filter((r) => r.date <= data.today)
    .map((r) => r.score);
  const deload = deloadRecommendation({
    plateauedExercises: plateaus.length,
    trackedExercises: tracked.length,
    weeksSinceDeload: weeksInCurrentBlock(done, data.today),
    recentReadinessScores: readinessScores,
  });
  if (deload.recommend) {
    out.push(insight("deload", "attention", 90, "A lighter week looks worthwhile", deload.reason));
  }

  const units = liftUnitsOf(data.profile);
  for (const p of plateaus.slice(0, R.maxPlateauInsights)) {
    const ex = getExercise(p.id);
    if (!ex) continue;
    const latest = done.find((s) => workingSets(s.sets, p.id).length > 0);
    const sets = latest ? workingSets(latest.sets, p.id) : [];
    const topLoad = Math.max(0, ...sets.map((s) => s.weightKg ?? 0));
    const sub = substitutesFor(p.id, {
      equipment: data.profile.equipment,
      limitations: data.profile.limitations,
      limit: 1,
    })[0];
    let advice: string;
    if (topLoad > 0 && ex.loadIncrementKg > 0) {
      const lighter = snapLoad(topLoad * 0.9, ex, units);
      advice = `Next time, keep ${formatWeight(topLoad, units)} and aim for one more clean rep on the first set. If it still won't move, drop to about ${formatWeight(lighter, units)} for a week and build back up with good technique`;
    } else {
      advice =
        "Try slowing the lowering phase or adding a short pause for a couple of weeks, keeping every rep clean";
    }
    advice += sub ? `, or swap in ${sub.name} for 3–4 weeks.` : ".";
    out.push(
      insight(
        `plateau-${p.id}`,
        "attention",
        80,
        `${ex.name} has stalled`,
        `No meaningful change across your last ${p.sessions} sessions. ${advice} Sleep, food and stress matter here too.`,
      ),
    );
  }
  if (plateaus.length > R.maxPlateauInsights) {
    const rest = plateaus.slice(R.maxPlateauInsights).map((p) => exerciseName(p.id));
    out.push(
      insight(
        "plateau-more",
        "info",
        70,
        "Other lifts holding steady",
        `${listJoin(rest)} also haven't moved recently. Holding a lift steady is normal for a few weeks; the same small adjustments apply.`,
      ),
    );
  }
  return out;
}

function coverageRule(data: CoachContextData): Ranked[] {
  const plan = data.program?.plan;
  if (!plan) return [];
  const from = addDaysIso(data.today, -6);
  const recent = completed(data.sessions).filter((s) => inWindow(sessionLocalDate(s), from, data.today));
  if (recent.length === 0) return [];
  const trainedToday = recent.some((s) => sessionLocalDate(s) === data.today);
  // Only count today's planned session once it has been done.
  const due = plannedDaysBetween(plan, from, data.today).filter((d) => trainedToday || d.date !== data.today);
  if (due.length === 0) return [];
  const planned = volumeFromPlan({ days: due.map((d) => d.day) });
  const actual = volumeFromSets(recent.flatMap((s) => s.sets));
  const gaps: { muscle: MuscleGroup; actual: number; planned: number }[] = [];
  for (const [m, target] of Object.entries(planned) as [MuscleGroup, number][]) {
    const got = actual[m] ?? 0;
    if (target >= R.coverageMinPlannedSets && got < target * R.coverageShare) {
      gaps.push({ muscle: m, actual: got, planned: target });
    }
  }
  if (gaps.length === 0) return [];
  gaps.sort((a, b) => a.actual / a.planned - b.actual / b.planned || a.muscle.localeCompare(b.muscle));
  const top = gaps.slice(0, 3);
  // Suggest exercises from the user's own plan that hit the first gap directly.
  const planExercises = plan.days
    .filter((d) => d.kind === "training")
    .flatMap((d) => d.exercises.map((e) => e.exerciseId));
  const picks = [...new Set(planExercises)]
    .map((id) => getExercise(id))
    .filter((e) => e && e.primaryMuscles.includes(top[0].muscle))
    .slice(0, 2)
    .map((e) => e!.name);
  const detail = top
    .map((g) => `${muscleLabel(g.muscle)} ${roundTo(g.actual, 1)} of ~${roundTo(g.planned, 1)} sets`)
    .join(", ");
  const suggestion = picks.length
    ? ` Adding 2–3 sets of ${listJoin(picks)} to your next session would close most of the gap.`
    : " A few extra sets for these at the end of your next session would close most of the gap.";
  return [
    insight(
      "coverage",
      "info",
      60,
      `${capitalise(listJoin(top.map((g) => muscleLabel(g.muscle))))} under-trained this week`,
      `In the last 7 days compared with your plan: ${detail}.${suggestion}`,
    ),
  ];
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function consistencyRule(data: CoachContextData): Ranked[] {
  const plan = data.program?.plan;
  const done = completed(data.sessions);
  if (!plan || done.length === 0) return [];
  const from = addDaysIso(data.today, -6);
  const recent = done.filter((s) => inWindow(sessionLocalDate(s), from, data.today));
  const trainedToday = recent.some((s) => sessionLocalDate(s) === data.today);
  const due = plannedDaysBetween(plan, from, data.today).filter(
    (d) => trainedToday || d.date !== data.today,
  ).length;
  if (due === 0) return [];
  const n = recent.length;
  if (n >= due) {
    return [
      insight(
        "consistency",
        "positive",
        40,
        "Right on plan this week",
        `You've completed ${n} session${n === 1 ? "" : "s"} in the last 7 days against ${due} planned. Consistency like this is what drives progress.`,
      ),
    ];
  }
  return [
    insight(
      "consistency",
      "info",
      45,
      `${n} of ${due} planned sessions this week`,
      n === 0
        ? "No sessions logged in the last 7 days. Even a shorter session keeps things moving. If your schedule has changed, you can adjust your training days in Settings."
        : "Life happens. If the week is tight, a shorter session still counts, and if your schedule has changed you can adjust your training days in Settings.",
    ),
  ];
}

function recordsRule(data: CoachContextData): Ranked[] {
  const since = addDaysIso(data.today, -(R.prWindowDays - 1));
  const prs = recentPersonalRecords(data.sessions, since, data.today);
  if (prs.length === 0) return [];
  const units = liftUnitsOf(data.profile);
  const lead = describeRecord(prs[0], units);
  const more = prs.length - 1;
  return [
    insight(
      "recent-prs",
      "positive",
      50,
      prs.length === 1 ? "New personal best" : `${prs.length} new personal bests in 2 weeks`,
      `${lead}.${more > 0 ? ` Plus ${more} more, including ${listJoin(prs.slice(1, 4).map((p) => exerciseName(p.record.exerciseId)))}.` : ""}${prs.some((p) => p.record.kind === "e1rm") ? " 1RMs are estimated from your logged sets." : ""}`,
    ),
  ];
}

function readinessRule(data: CoachContextData): Ranked[] {
  const from = addDaysIso(data.today, -13);
  const trend = readinessTrend(data.checkins).filter((r) => inWindow(r.date, from, data.today));
  if (trend.length < R.readinessRecent + R.readinessBaseline) return [];
  const recent = trend.slice(-R.readinessRecent).map((r) => r.score);
  const base = trend
    .slice(-(R.readinessRecent + R.readinessBaseline), -R.readinessRecent)
    .map((r) => r.score);
  const recentMean = Math.round(mean(recent));
  const baseMean = Math.round(mean(base));
  if (baseMean - recentMean < R.readinessDrop || recentMean >= R.readinessLowMean) return [];
  const sleep = data.profile.typicalSleepHours;
  return [
    insight(
      "readiness-drop",
      "attention",
      75,
      "Readiness has been dipping",
      `Your last ${R.readinessRecent} check-ins averaged ${recentMean}, down from ${baseMean} before that. Prioritise sleep${sleep ? ` (your usual is about ${sleep} h)` : ""} and regular meals for a few days, and it's fine to trim a set or two per exercise until it recovers. Readiness is an estimate, not a diagnosis.`,
    ),
  ];
}

function proteinRule(data: CoachContextData): Ranked[] {
  if (!data.profile.nutritionEnabled || !data.targets || !(data.targets.proteinG > 0)) return [];
  // Today is still in progress, so judge completed days only.
  const byDay = proteinByDay(data.foodEntries.filter((e) => e.eatenOn < data.today));
  const days = [...byDay.keys()].sort().slice(-R.proteinDays);
  if (days.length < R.proteinMinDays) return [];
  const values = days.map((d) => byDay.get(d) ?? 0);
  const avg = Math.round(mean(values));
  const target = Math.round(data.targets.proteinG);
  const hits = values.filter((v) => v >= target * R.proteinHitShare).length;
  const share = avg / target;
  if (share < R.proteinLowShare) {
    return [
      insight(
        "protein-low",
        "attention",
        55,
        "Protein is running below target",
        `You've averaged ${avg} g a day against a ${target} g target over your last ${days.length} logged days (within 10% on ${hits} of them). One extra protein-forward meal or snack a day would close most of that gap.`,
      ),
    ];
  }
  if (share >= R.proteinGoodShare) {
    return [
      insight(
        "protein-good",
        "positive",
        30,
        "Protein on target",
        `You've averaged ${avg} g a day against a ${target} g target over your last ${days.length} logged days. That supports recovery and muscle retention.`,
      ),
    ];
  }
  return [];
}

function bodyweightRule(data: CoachContextData): Ranked[] {
  const from = addDaysIso(data.today, -(R.weightWindowDays - 1));
  const pts = data.bodyMetrics
    .filter((m) => m.weightKg !== null && m.weightKg > 0 && inWindow(m.measuredOn, from, data.today))
    .map((m) => ({ date: m.measuredOn, kg: m.weightKg as number }));
  if (pts.length < R.weightMinPoints) return [];
  const span = daysBetweenIso(pts[0].date, pts[pts.length - 1].date);
  if (span < R.weightMinSpanDays) return [];
  const slope = slopePerDay(pts.map((p) => ({ x: daysBetweenIso(pts[0].date, p.date), y: p.kg })));
  const current = pts[pts.length - 1].kg;
  const pctPerWeek = (slope * 7 * 100) / current;
  const units = data.profile.units;
  const rate = `${pctPerWeek > 0 ? "+" : "−"}${formatWeight(Math.abs(slope * 7), units)}/week, about ${roundTo(Math.abs(pctPerWeek), 1)}% of bodyweight,`;
  const weeks = Math.round(span / 7);
  const goal = data.profile.goal;

  if (goal === "fat_loss") {
    if (pctPerWeek < -R.fatLossFastPct) {
      return [
        insight(
          "weight-fast-loss",
          "attention",
          65,
          "Losing weight faster than planned",
          `Your weight is trending ${rate} over ${weeks} weeks. Faster than about 1% a week often costs training performance and muscle; adding roughly 100–200 kcal a day would slow it to a more sustainable pace.`,
        ),
      ];
    }
    if (pctPerWeek > -R.fatLossSlowPct) {
      return [
        insight(
          "weight-stalled",
          "info",
          45,
          "Weight is holding steady",
          `Your weight has trended ${rate} over ${weeks} weeks. If fat loss is still the goal, a small change, such as about 150 kcal less a day or a little more daily walking, is usually enough to restart it.`,
        ),
      ];
    }
    return [
      insight(
        "weight-on-track",
        "positive",
        35,
        "Fat loss on a sustainable pace",
        `Your weight is trending ${rate} over ${weeks} weeks, within the sustainable 0.25–1% a week range.`,
      ),
    ];
  }

  if (goal === "muscle_gain") {
    if (pctPerWeek > R.gainFastPct) {
      return [
        insight(
          "weight-fast-gain",
          "info",
          45,
          "Gaining faster than needed",
          `Your weight is trending ${rate} over ${weeks} weeks. Muscle gain rarely needs more than about 0.5% a week; a slightly smaller surplus keeps fat gain down.`,
        ),
      ];
    }
    if (pctPerWeek < -R.gainLosingPct) {
      return [
        insight(
          "weight-losing-on-gain",
          "attention",
          65,
          "Weight is trending down",
          `Your weight is trending ${rate} over ${weeks} weeks while your goal is muscle gain. Adding roughly 150–250 kcal a day would support building muscle.`,
        ),
      ];
    }
    return [];
  }

  // Strength is treated like a lighter muscle-gain phase: slow gain is fine,
  // fast gain or a downward trend is worth a note.
  if (goal === "strength") {
    if (pctPerWeek > R.strengthGainFastPct) {
      return [
        insight(
          "weight-fast-gain-strength",
          "info",
          45,
          "Gaining faster than a strength phase needs",
          `Your weight is trending ${rate} over ${weeks} weeks. Getting stronger only needs a small surplus, roughly 0.25% of bodyweight a week or less; trimming about 100–200 kcal a day keeps fat gain down.`,
        ),
      ];
    }
    if (pctPerWeek < -R.gainLosingPct) {
      return [
        insight(
          "weight-losing-on-strength",
          "attention",
          55,
          "Weight is trending down",
          `Your weight is trending ${rate} over ${weeks} weeks while your goal is strength. Strength usually progresses best when bodyweight is stable or rising slowly; adding roughly 100–200 kcal a day would support your training.`,
        ),
      ];
    }
    return [];
  }

  if (goal === "recomposition") {
    if (Math.abs(pctPerWeek) > R.recompDriftPct) {
      return [
        insight(
          "weight-recomp-drift",
          "info",
          45,
          "Weight is moving more than a recomp needs",
          `Your weight is trending ${rate} over ${weeks} weeks. Recomposition usually works best with weight roughly stable; nudging calories ${pctPerWeek < 0 ? "up" : "down"} by about 100–200 kcal a day would steady it.`,
        ),
      ];
    }
    const waist = data.bodyMetrics
      .filter((m) => m.waistCm !== null && inWindow(m.measuredOn, from, data.today))
      .map((m) => m.waistCm as number);
    if (waist.length >= 2 && waist[waist.length - 1] < waist[0]) {
      return [
        insight(
          "weight-recomp-good",
          "positive",
          35,
          "Recomposition signal",
          `Weight is roughly steady (${rate.replace(/,$/, "")}) while your waist is down ${formatLength(waist[0] - waist[waist.length - 1], units)} over ${weeks} weeks, a good sign you're trading fat for muscle.`,
        ),
      ];
    }
    return [];
  }

  // performance and general fitness: a steady bodyweight is the aim.
  if (Math.abs(pctPerWeek) > R.performanceDriftPct) {
    const why =
      goal === "general_fitness"
        ? "For general fitness, a steadier bodyweight usually means energy intake matches your activity"
        : "For performance, a steadier bodyweight usually supports better training";
    return [
      insight(
        "weight-performance-drift",
        "info",
        45,
        "Bodyweight is changing quickly",
        `Your weight is trending ${rate} over ${weeks} weeks. ${why}; check that intake matches your training load.`,
      ),
    ];
  }
  return [];
}

function missingDataRules(data: CoachContextData): Ranked[] {
  const done = completed(data.sessions);
  if (done.length < R.promptMinSessions) return [];
  const out: Ranked[] = [];
  const weekAgo = addDaysIso(data.today, -6);
  const recentTraining = done.some((s) => sessionLocalDate(s) >= addDaysIso(data.today, -13));
  if (recentTraining && !data.checkins.some((c) => c.checkinDate >= weekAgo)) {
    out.push(
      insight(
        "prompt-checkin",
        "info",
        12,
        "Add a 30-second check-in",
        "A quick sleep, energy and soreness check-in lets readiness and deload advice take your recovery into account.",
      ),
    );
  }
  const threeWeeksAgo = addDaysIso(data.today, -20);
  if (!data.bodyMetrics.some((m) => m.weightKg !== null && m.measuredOn >= threeWeeksAgo)) {
    out.push(
      insight(
        "prompt-weight",
        "info",
        10,
        "Log your bodyweight",
        "A weigh-in every week or so is enough to check that your bodyweight trend matches your goal.",
      ),
    );
  }
  return out;
}

/**
 * Rule-based coaching insights, most useful first. `now` is only used when
 * `data.today` is empty.
 */
export function generateInsights(data: CoachContextData, now: Date = new Date()): CoachInsight[] {
  const ctx: CoachContextData = data.today ? data : { ...data, today: localIsoDate(now) };
  const all: Ranked[] = [
    ...painRule(ctx),
    ...plateauAndDeloadRules(ctx),
    ...readinessRule(ctx),
    ...bodyweightRule(ctx),
    ...coverageRule(ctx),
    ...proteinRule(ctx),
    ...recordsRule(ctx),
    ...consistencyRule(ctx),
    ...missingDataRules(ctx),
  ];
  return all
    .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))
    .map(({ id, title, body, severity, source }) => ({ id, title, body, severity, source }));
}

// ---------------------------------------------------------------------------
// Weekly summary
// ---------------------------------------------------------------------------

export interface WeeklySummary {
  sessionsCompleted: number;
  sessionsPlanned: number;
  totalSets: number;
  volumeKg: number;
  prs: PersonalRecord[];
  avgReadiness: number | null;
  avgProtein: number | null;
  weightChangeKg: number | null;
  highlights: string[];
}

/** Summary of the last 7 days (today included). `now` is only used when `data.today` is empty. */
export function weeklySummary(data: CoachContextData, now: Date = new Date()): WeeklySummary {
  const today = data.today || localIsoDate(now);
  const from = addDaysIso(today, -6);
  const recent = completed(data.sessions).filter((s) => inWindow(sessionLocalDate(s), from, today));
  const sessionsPlanned = plannedSessionsPerWeek(data.program?.plan);
  const totalSets = recent.reduce((n, s) => n + workingSets(s.sets).length, 0);
  const volumeKg = roundTo(
    recent.reduce((v, s) => v + sessionVolumeKg(s.sets), 0),
    1,
  );
  const recentPrs = notableRecords(data.sessions, from, today);

  const readiness = readinessTrend(data.checkins).filter((r) => inWindow(r.date, from, today));
  const avgReadiness = readiness.length ? Math.round(mean(readiness.map((r) => r.score))) : null;

  let avgProtein: number | null = null;
  if (data.profile.nutritionEnabled) {
    const byDay = proteinByDay(data.foodEntries.filter((e) => inWindow(e.eatenOn, from, today)));
    if (byDay.size > 0) avgProtein = Math.round(mean([...byDay.values()]));
  }

  const weights = data.bodyMetrics
    .filter((m) => m.weightKg !== null && m.measuredOn <= today)
    .sort((a, b) => a.measuredOn.localeCompare(b.measuredOn));
  const latest = weights[weights.length - 1];
  const baseline = [...weights].reverse().find((m) => m.measuredOn < from);
  const weightChangeKg =
    latest && baseline && latest.measuredOn >= from
      ? roundTo((latest.weightKg as number) - (baseline.weightKg as number), 1)
      : null;

  const units = data.profile.units;
  const highlights: string[] = [];
  if (sessionsPlanned > 0 || recent.length > 0) {
    highlights.push(
      sessionsPlanned > 0
        ? `${recent.length} of ${sessionsPlanned} planned sessions completed`
        : `${recent.length} session${recent.length === 1 ? "" : "s"} completed`,
    );
  }
  if (totalSets > 0)
    highlights.push(
      `${totalSets} working sets, ${formatWeight(volumeKg, liftUnitsOf(data.profile))} total volume`,
    );
  if (recentPrs.length > 0) {
    highlights.push(
      `${recentPrs.length} new personal best${recentPrs.length === 1 ? "" : "s"}: ${listJoin(
        recentPrs.slice(0, 3).map((p) => exerciseName(p.record.exerciseId)),
      )}`,
    );
  }
  if (avgReadiness !== null) highlights.push(`Readiness averaged ${avgReadiness} (an estimate)`);
  if (avgProtein !== null && data.targets) {
    highlights.push(
      `Protein averaged ${avgProtein} g against a ${Math.round(data.targets.proteinG)} g target`,
    );
  }
  if (weightChangeKg !== null) {
    highlights.push(
      weightChangeKg === 0
        ? "Bodyweight unchanged on the week"
        : `Bodyweight ${weightChangeKg > 0 ? "up" : "down"} ${formatWeight(Math.abs(weightChangeKg), units)} on the week`,
    );
  }

  return {
    sessionsCompleted: recent.length,
    sessionsPlanned,
    totalSets,
    volumeKg,
    prs: recentPrs.map((p) => p.record),
    avgReadiness,
    avgProtein,
    weightChangeKg,
    highlights,
  };
}

/** Best estimated 1RM (loaded) or best reps (unloaded) for an exercise in one session; null if none. */
export function sessionBest(
  s: SessionWithSets,
  exerciseId: string,
): { value: number; kind: "e1rm" | "reps"; weightKg: number | null; reps: number } | null {
  const sets = workingSets(s.sets, exerciseId);
  if (sets.length === 0) return null;
  const loaded = sets.filter((x) => (x.weightKg ?? 0) > 0);
  if (loaded.length > 0) {
    let best = loaded[0];
    for (const x of loaded) {
      if (estimate1RM(x.weightKg!, x.reps!) > estimate1RM(best.weightKg!, best.reps!)) best = x;
    }
    return {
      value: estimate1RM(best.weightKg!, best.reps!),
      kind: "e1rm",
      weightKg: best.weightKg,
      reps: best.reps!,
    };
  }
  const reps = Math.max(...sets.map((x) => x.reps ?? 0));
  return { value: reps, kind: "reps", weightKg: null, reps };
}
