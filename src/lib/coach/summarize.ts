/**
 * Compact, token-bounded plain-text summary of a user's recent data, sent to
 * the AI coach only when the user has opted in.
 *
 * Privacy: built for data minimisation. It never includes the display name,
 * email, photos, free-text notes (session, check-in, limitation notes) or
 * food names; only the numbers and settings that coaching answers need.
 *
 * Size: each section is limited, and the whole text is hard-capped at
 * SUMMARY_MAX_CHARS (the server rejects anything longer).
 */
import { liftUnitsOf } from "@/lib/domain/lift-units";
import { addDaysIso, sessionLocalDate, type CoachContextData } from "@/lib/domain/coach/context";
import {
  frequentExercises,
  muscleLabel,
  plannedSessionsPerWeek,
  recentPersonalRecords,
  sessionBest,
} from "@/lib/domain/coach/insights";
import { readinessTrend } from "@/lib/domain/recovery";
import {
  detectPlateau,
  EXERCISE_MAP,
  MEASURES,
  getExercise,
  measureOf,
  perSideSuffix,
  recordAmount,
  volumeFromPlan,
  volumeFromSets,
  volumeTargetFor,
  workingSets,
} from "@/lib/domain/training";
import { roundTo } from "@/lib/domain/units";
import type { MuscleGroup, SessionWithSets } from "@/lib/types";

export const SUMMARY_MAX_CHARS = 6000;

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MAX_SESSION_LINES = 10;
const MAX_EXERCISES_PER_SESSION = 5;
const MAX_PLAN_EXERCISES_PER_DAY = 8;
const MAX_PRS = 6;

const exName = (id: string) => getExercise(id)?.name ?? id.replace(/-/g, " ");
const words = (s: string) => s.replace(/_/g, " ");
const r1 = (n: number) => roundTo(n, 1);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function completedNewestFirst(sessions: SessionWithSets[]): SessionWithSets[] {
  return sessions
    .filter((s) => s.session.completedAt)
    .sort((a, b) => b.session.startedAt.localeCompare(a.session.startedAt));
}

function profileSection(d: CoachContextData): string[] {
  const p = d.profile;
  const parts: string[] = [];
  if (p.age) parts.push(`age ${p.age}`);
  if (p.sex !== "unspecified") parts.push(p.sex);
  if (p.heightCm) parts.push(`height ${r1(p.heightCm)} cm`);
  if (p.weightKg) parts.push(`profile weight ${r1(p.weightKg)} kg`);
  if (p.bodyFatPct) parts.push(`body fat ~${r1(p.bodyFatPct)}% (self-reported)`);
  parts.push(`experience ${p.experience}`, `goal ${words(p.goal)}`);
  const days = [...p.trainingDays].sort((a, b) => a - b).map((w) => DAY_NAMES[w]);
  const lines = [
    "PROFILE",
    `- ${parts.join("; ")}`,
    `- Trains ${days.length ? days.join("/") : "no set days"}, ~${p.sessionMinutes} min per session; activity outside training: ${words(p.activityLevel)}`,
    `- Equipment: ${p.equipment.length ? p.equipment.map(words).join(", ") : "none listed"}`,
  ];
  if (p.limitations.length)
    lines.push(`- Movements to avoid (user-flagged): ${p.limitations.map(words).join(", ")}`);
  if (p.dietPreferences.length || p.allergies.length) {
    lines.push(
      `- Diet: ${p.dietPreferences.map(words).join(", ") || "no preference"}; allergies: ${p.allergies.join(", ") || "none listed"}`,
    );
  }
  if (p.typicalSleepHours) lines.push(`- Typical sleep: ${r1(p.typicalSleepHours)} h`);
  lines.push(
    `- Nutrition tracking: ${p.nutritionEnabled ? "on" : "off"}; display units: ${p.units === "imperial" ? "imperial (lb/in)" : "metric"}; lifting weights in ${liftUnitsOf() === "imperial" ? "lb" : "kg"}`,
  );
  return lines;
}

function planSection(d: CoachContextData): string[] {
  const plan = d.program?.plan;
  if (!plan) return ["ACTIVE PLAN", "- No active plan."];
  const lines = ["ACTIVE PLAN", `- ${plan.splitName} (${plannedSessionsPerWeek(plan)} training days/week)`];
  const days = [...plan.days].sort((a, b) => a.weekday - b.weekday);
  for (const day of days) {
    if (day.kind !== "training") {
      lines.push(`- ${DAY_NAMES[day.weekday]}: ${day.kind === "rest" ? "rest" : "active recovery"}`);
      continue;
    }
    const ex = day.exercises
      .slice(0, MAX_PLAN_EXERCISES_PER_DAY)
      .map((e) => {
        const ex = EXERCISE_MAP[e.exerciseId];
        const m = measureOf(ex);
        const unit = m === "reps" ? "" : ` ${MEASURES[m].word}${perSideSuffix(ex)}`;
        return `${exName(e.exerciseId)} ${e.sets}x${e.repMin}-${e.repMax}${unit}`;
      })
      .join(", ");
    const more = day.exercises.length > MAX_PLAN_EXERCISES_PER_DAY ? ", …" : "";
    lines.push(`- ${DAY_NAMES[day.weekday]} ${day.title}: ${ex}${more}`);
  }
  return lines;
}

function sessionsSection(d: CoachContextData, done: SessionWithSets[]): string[] {
  const from = addDaysIso(d.today, -13);
  const recent = done.filter((s) => sessionLocalDate(s) >= from && sessionLocalDate(s) <= d.today);
  const lines = [
    `TRAINING, LAST 14 DAYS (${recent.length} completed sessions; best working set per exercise)`,
  ];
  if (recent.length === 0) {
    lines.push("- No completed sessions logged in the last 14 days.");
    return lines;
  }
  for (const s of recent.slice(0, MAX_SESSION_LINES)) {
    const ids: string[] = [];
    for (const set of workingSets(s.sets)) if (!ids.includes(set.exerciseId)) ids.push(set.exerciseId);
    const bests = ids.slice(0, MAX_EXERCISES_PER_SESSION).map((id) => {
      const best = sessionBest(s, id);
      const nSets = workingSets(s.sets, id).length;
      if (!best) return `${exName(id)} ${nSets} sets`;
      return best.kind === "e1rm"
        ? `${exName(id)} ${r1(best.weightKg ?? 0)}kg x${best.reps} (${nSets} sets)`
        : `${exName(id)} ${best.reps} reps (${nSets} sets)`;
    });
    const more =
      ids.length > MAX_EXERCISES_PER_SESSION ? `, +${ids.length - MAX_EXERCISES_PER_SESSION} more` : "";
    lines.push(
      `- ${sessionLocalDate(s)} ${s.session.title.slice(0, 40)}: ${bests.join(", ") || "no working sets"}${more}`,
    );
  }
  if (recent.length > MAX_SESSION_LINES)
    lines.push(`- (${recent.length - MAX_SESSION_LINES} older sessions omitted)`);
  return lines;
}

function prSection(d: CoachContextData): string[] {
  const since = addDaysIso(d.today, -27);
  const prs = recentPersonalRecords(d.sessions, since, d.today).slice(0, MAX_PRS);
  if (prs.length === 0) return ["PERSONAL BESTS, LAST 4 WEEKS", "- None that beat an earlier result."];
  return [
    "PERSONAL BESTS, LAST 4 WEEKS",
    ...prs.map((p) =>
      p.record.kind === "reps_at_weight"
        ? `- ${exName(p.record.exerciseId)}: ${recordAmount(p.record.exerciseId, p.record.value)} (previous best ${recordAmount(p.record.exerciseId, p.previous)}) on ${p.record.achievedOn}`
        : `- ${exName(p.record.exerciseId)}: est. 1RM ${r1(p.record.value)} kg (previous ${r1(p.previous)} kg) on ${p.record.achievedOn}`,
    ),
  ];
}

function volumeSection(d: CoachContextData, done: SessionWithSets[]): string[] {
  const from = addDaysIso(d.today, -6);
  const week = done.filter((s) => sessionLocalDate(s) >= from && sessionLocalDate(s) <= d.today);
  const actual = volumeFromSets(week.flatMap((s) => s.sets));
  const planned = d.program ? volumeFromPlan(d.program.plan) : {};
  const muscles = new Set<MuscleGroup>([
    ...(Object.keys(actual) as MuscleGroup[]),
    ...(Object.keys(planned) as MuscleGroup[]),
  ]);
  const target = volumeTargetFor("chest", d.profile.experience);
  const lines = [
    `WEEKLY VOLUME, LAST 7 DAYS (hard sets done / planned per week; secondary muscles count 0.5; typical range ${target.min}-${target.max}, lower minimum for small muscles)`,
  ];
  if (muscles.size === 0) {
    lines.push("- No volume data.");
    return lines;
  }
  const rows: string[] = [];
  for (const m of muscles) {
    const got = actual[m] ?? 0;
    const plan = planned[m] ?? 0;
    const { min, max } = volumeTargetFor(m, d.profile.experience);
    const flag = got < min ? ` LOW(<${min})` : got > max ? ` HIGH(>${max})` : "";
    rows.push(`${muscleLabel(m)} ${got}/${plan}${flag}`);
  }
  lines.push(`- ${rows.join("; ")}`);
  return lines;
}

function plateauSection(done: SessionWithSets[]): string[] {
  const tracked = frequentExercises(done, 3).slice(0, 12);
  if (tracked.length === 0) return ["PROGRESS CHECK", "- Not enough repeat sessions to judge plateaus yet."];
  const stalled: string[] = [];
  const progressing: string[] = [];
  for (const id of tracked) {
    const ex = getExercise(id);
    if (!ex) continue;
    const res = detectPlateau(done, ex);
    if (res.plateau) stalled.push(`${ex.name} (${res.sessionsCompared} sessions)`);
    else if (res.reason.startsWith("Still progressing")) progressing.push(ex.name);
  }
  return [
    "PROGRESS CHECK (heuristic plateau detection)",
    `- Stalled: ${stalled.join(", ") || "none"}`,
    `- Progressing: ${progressing.slice(0, 8).join(", ") || "none flagged"}${progressing.length > 8 ? ` (+${progressing.length - 8} more)` : ""}`,
  ];
}

function readinessSection(d: CoachContextData): string[] {
  const trend = readinessTrend(d.checkins).filter((r) => r.date <= d.today);
  if (trend.length === 0) return ["READINESS (estimate)", "- No recovery check-ins in the last 28 days."];
  const last = trend[trend.length - 1];
  const wk = trend.filter((r) => r.date >= addDaysIso(d.today, -6));
  const prev = trend.filter((r) => r.date < addDaysIso(d.today, -6) && r.date >= addDaysIso(d.today, -13));
  const lines = [
    "READINESS (estimate, 0-100)",
    `- Latest ${last.score} on ${last.date}; last-7-day avg ${wk.length ? Math.round(mean(wk.map((r) => r.score))) : "n/a"}; previous 7 days ${prev.length ? Math.round(mean(prev.map((r) => r.score))) : "n/a"}; ${trend.length} check-ins in 28 days`,
  ];
  const recent = d.checkins.filter(
    (c) => c.checkinDate >= addDaysIso(d.today, -6) && c.checkinDate <= d.today,
  );
  if (recent.length) {
    const sleep = recent.map((c) => c.sleepHours).filter((h): h is number => typeof h === "number");
    lines.push(
      `- Last 7 days avg: sleep ${sleep.length ? `${r1(mean(sleep))} h` : "n/a"}, soreness ${r1(mean(recent.map((c) => c.soreness)))}/5, stress ${r1(mean(recent.map((c) => c.stress)))}/5, energy ${r1(mean(recent.map((c) => c.energy)))}/5`,
    );
  }
  const pain = d.checkins.filter((c) => c.painFlag).map((c) => c.checkinDate);
  if (pain.length) lines.push(`- Pain beyond normal soreness flagged on: ${pain.slice(-5).join(", ")}`);
  return lines;
}

function nutritionSection(d: CoachContextData): string[] {
  if (!d.profile.nutritionEnabled) return ["NUTRITION", "- Nutrition tracking is off."];
  const t = d.targets;
  const byDay = new Map<string, { kcal: number; protein: number }>();
  for (const e of d.foodEntries) {
    const cur = byDay.get(e.eatenOn) ?? { kcal: 0, protein: 0 };
    cur.kcal += Number.isFinite(e.calories) ? e.calories : 0;
    cur.protein += Number.isFinite(e.proteinG) ? e.proteinG : 0;
    byDay.set(e.eatenOn, cur);
  }
  // Today is usually incomplete, so averages use finished days only.
  const days = [...byDay.entries()].filter(([day]) => day < d.today).map(([, v]) => v);
  const lines = ["NUTRITION, LAST 14 DAYS (logged days only, today excluded; targets are estimates)"];
  if (t) {
    lines.push(
      `- Targets: ${Math.round(t.calories)} kcal, protein ${Math.round(t.proteinG)} g, carbs ${Math.round(t.carbsG)} g, fat ${Math.round(t.fatG)} g`,
    );
  }
  if (days.length === 0) {
    lines.push("- No food logged on finished days.");
    return lines;
  }
  const avgKcal = Math.round(mean(days.map((x) => x.kcal)));
  const avgProtein = Math.round(mean(days.map((x) => x.protein)));
  const hit = t ? days.filter((x) => x.protein >= t.proteinG * 0.9).length : null;
  lines.push(
    `- ${days.length} days logged: avg ${avgKcal} kcal, avg protein ${avgProtein} g${hit !== null ? `; protein within 10% of target on ${hit}/${days.length} days` : ""}`,
  );
  return lines;
}

function bodyweightSection(d: CoachContextData): string[] {
  const w = d.bodyMetrics
    .filter((m) => m.weightKg !== null && m.measuredOn <= d.today)
    .sort((a, b) => a.measuredOn.localeCompare(b.measuredOn));
  if (w.length === 0) return ["BODYWEIGHT", "- No weigh-ins in the last 12 weeks."];
  const latest = w[w.length - 1];
  const change = (days: number) => {
    const base = w.find((m) => m.measuredOn >= addDaysIso(d.today, -days));
    return base && base !== latest ? r1((latest.weightKg as number) - (base.weightKg as number)) : null;
  };
  const c4 = change(28);
  const c12 = change(84);
  const lines = [
    "BODYWEIGHT",
    `- Latest ${r1(latest.weightKg as number)} kg on ${latest.measuredOn}; ${w.length} weigh-ins in 12 weeks; change ~4 weeks: ${c4 === null ? "n/a" : `${c4 > 0 ? "+" : ""}${c4} kg`}; ~12 weeks: ${c12 === null ? "n/a" : `${c12 > 0 ? "+" : ""}${c12} kg`}`,
  ];
  const waist = d.bodyMetrics.filter((m) => m.waistCm !== null);
  if (waist.length >= 2) {
    const a = waist[0];
    const b = waist[waist.length - 1];
    lines.push(
      `- Waist ${r1(a.waistCm as number)} cm (${a.measuredOn}) → ${r1(b.waistCm as number)} cm (${b.measuredOn})`,
    );
  }
  return lines;
}

/** Cuts text to `max` characters on a line boundary where possible. */
export function capText(text: string, max: number = SUMMARY_MAX_CHARS): string {
  if (text.length <= max) return text;
  const marker = "\n[summary truncated]";
  const room = max - marker.length;
  const cut = text.slice(0, room);
  const nl = cut.lastIndexOf("\n");
  return (nl > room * 0.5 ? cut.slice(0, nl) : cut) + marker;
}

/**
 * Builds the summary. Sections are ordered by importance and the long
 * per-session detail comes last, so if the hard cap ever bites, that detail is
 * what gets trimmed.
 */
export function summarizeContext(d: CoachContextData, maxChars: number = SUMMARY_MAX_CHARS): string {
  const done = completedNewestFirst(d.sessions);
  const sections = [
    [`Data as of ${d.today}. All weights in kg, lengths in cm.`],
    profileSection(d),
    planSection(d),
    plateauSection(done),
    prSection(d),
    volumeSection(d, done),
    readinessSection(d),
    nutritionSection(d),
    bodyweightSection(d),
    sessionsSection(d, done),
  ];
  return capText(sections.map((lines) => lines.join("\n")).join("\n\n"), maxChars);
}
