/**
 * Rule-based coach answers: no AI, no network, no cost.
 *
 * Routes a question to an intent by keywords and answers from the user's own
 * data with the deterministic domain functions (insights, plateau detection,
 * volume, readiness, nutrition targets, substitutions). Every answer is
 * labelled as built-in guidance, never invents numbers, and says when data
 * is missing. Emergency messages get the same fixed safety reply as the AI path.
 *
 * Evidence-based statements carry [src:<id>] markers for sources in the
 * verified research registry; `answerWithRulesCited` returns them as
 * structured citations (same rendering as AI answers), and `answerWithRules`
 * returns plain text with the markers removed.
 */
import { liftUnitsOf } from "@/lib/domain/lift-units";
import { addDaysIso, sessionLocalDate, type CoachContextData } from "@/lib/domain/coach/context";
import {
  frequentExercises,
  generateInsights,
  muscleLabel,
  weeklySummary,
  weeksInCurrentBlock,
  sessionBest,
  recentPersonalRecords,
  describeRecord,
} from "@/lib/domain/coach/insights";
import { assessReadiness, READINESS_ADVICE, readinessTrend } from "@/lib/domain/recovery";
import { GENERAL_SUPPLEMENT_DISCLAIMER, SUPPLEMENT_INFO } from "@/lib/domain/supplements";
import {
  deloadRecommendation,
  detectPlateau,
  EXERCISES,
  getExercise,
  measureInfo,
  snapLoad,
  substitutesFor,
  volumeFromPlan,
  volumeFromSets,
  volumeTargetFor,
  workingSets,
} from "@/lib/domain/training";
import { formatWeight, roundTo } from "@/lib/domain/units";
import type { CoachInsight, Exercise, MuscleGroup, SessionWithSets, SupplementKind } from "@/lib/types";
import { stripCitationMarkers, validateCitations, type Citation } from "@/lib/ai/citations";
import { screenInput } from "@/lib/ai/safety";
import { RESEARCH_SOURCES } from "@/lib/research/sources";

export const RULES_LABEL = "Built-in guidance (rule-based, from your logged data):";

export type CoachIntent =
  | "safety"
  | "pain"
  | "supplements"
  | "substitution"
  | "deload"
  | "progress"
  | "volume"
  | "nutrition"
  | "recovery"
  | "weekly"
  | "general";

const INTENT_PATTERNS: [Exclude<CoachIntent, "safety" | "general">, RegExp][] = [
  ["pain", /\b(pain|painful|hurts?|hurting|injur(y|ed|ies)|tweak(ed)?|strain(ed)?|sprain(ed)?|twinge)\b/],
  [
    "supplements",
    /\b(supplements?|creatine|whey|casein|protein (powder|shake)s?|electrolytes?|pre-?workout|caffeine|bcaas?|vitamins?|fish oil|multivitamin)\b/,
  ],
  ["substitution", /\b(substitut\w*|swap\w*|replace\w*|alternatives?|instead of|other than)\b/],
  ["deload", /\b(deload\w*|lighter week|overtrain\w*|burn(ed|t)? out|need a break)\b/],
  [
    "progress",
    /\b(stall\w*|plateau\w*|stuck|not (getting|progressing|improving)|progress\w*|stronger|strength|pr'?s|personal (best|record)s?)\b/,
  ],
  [
    "volume",
    /\b(volume|how many sets|imbalanc\w*|under-?train\w*|neglect\w*|lagging|weak point|muscle groups?)\b/,
  ],
  [
    "nutrition",
    /\b(protein|calories?|kcal|macros?|eat(ing)?|diet|carbs?|food|meals?|bulk(ing)?|cut(ting)?|nutrition)\b/,
  ],
  ["recovery", /\b(sleep\w*|sore\w*|recover\w*|readiness|tired|fatigue\w*|rest days?|stress\w*|energy)\b/],
  ["weekly", /\b(week|weekly|summar\w*|recap|overview|how am i doing|how did i do)\b/],
];

/** Which intent a question maps to (exported for tests and the UI). */
export function detectIntent(question: string): CoachIntent {
  if (screenInput(question).flagged) return "safety";
  const q = question.toLowerCase();
  for (const [intent, re] of INTENT_PATTERNS) if (re.test(q)) return intent;
  return "general";
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Citation markers for registry source ids, e.g. "[src:morton-2018-protein]". */
const cite = (...ids: string[]) => ids.map((id) => `[src:${id}]`).join("");

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const bullet = (lines: string[]) => lines.map((l) => `- ${l}`).join("\n");

function completed(sessions: SessionWithSets[]): SessionWithSets[] {
  return sessions
    .filter((s) => s.session.completedAt)
    .sort((a, b) => b.session.startedAt.localeCompare(a.session.startedAt));
}

function lastDays(d: CoachContextData, n: number): SessionWithSets[] {
  const from = addDaysIso(d.today, -(n - 1));
  return completed(d.sessions).filter((s) => sessionLocalDate(s) >= from && sessionLocalDate(s) <= d.today);
}

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((w) =>
      w.endsWith("ies") && w.length > 4
        ? `${w.slice(0, -3)}y`
        : w.length > 3 && w.endsWith("s") && !w.endsWith("ss")
          ? w.slice(0, -1)
          : w,
    );
}

/**
 * The library exercise a question refers to, if any. Matches on name words
 * (the movement noun must match, e.g. "row"), preferring closer matches and
 * then exercises the user actually logs.
 */
export function findExerciseInQuestion(question: string, d: CoachContextData): Exercise | null {
  const q = new Set(tokens(question));
  const freq = new Map<string, number>();
  for (const s of d.sessions)
    for (const id of new Set(s.sets.map((x) => x.exerciseId))) freq.set(id, (freq.get(id) ?? 0) + 1);
  const planned = new Set(
    d.program?.plan.days.flatMap((day) => day.exercises.map((e) => e.exerciseId)) ?? [],
  );

  let best: { ex: Exercise; score: number } | null = null;
  for (const relaxed of [false, true]) {
    for (const ex of EXERCISES) {
      const name = tokens(ex.name);
      const noun = name[name.length - 1];
      if (!noun || !q.has(noun)) continue;
      const matched = name.filter((t) => q.has(t)).length;
      if (!relaxed && matched < Math.min(2, name.length)) continue;
      const score =
        matched / name.length +
        (freq.get(ex.id) ?? 0) * 0.01 +
        (planned.has(ex.id) ? 0.005 : 0) +
        matched * 0.001;
      if (!best || score > best.score) best = { ex, score };
    }
    if (best) return best.ex;
  }
  return null;
}

function topInsights(d: CoachContextData, filter: (i: CoachInsight) => boolean, n = 2): string[] {
  return generateInsights(d)
    .filter(filter)
    .slice(0, n)
    .map((i) => `${i.title}: ${i.body}`);
}

function proteinDays(d: CoachContextData, days: number): number[] {
  const from = addDaysIso(d.today, -days);
  const byDay = new Map<string, number>();
  for (const e of d.foodEntries) {
    if (e.eatenOn < from || e.eatenOn >= d.today) continue; // finished days only
    byDay.set(e.eatenOn, (byDay.get(e.eatenOn) ?? 0) + (Number.isFinite(e.proteinG) ? e.proteinG : 0));
  }
  return [...byDay.values()];
}

// ---------------------------------------------------------------------------
// Intent answers
// ---------------------------------------------------------------------------

function painAnswer(d: CoachContextData): string {
  const flagged = d.checkins.filter((c) => c.painFlag).map((c) => c.checkinDate);
  const lines = [
    "Don't train through pain that is sharp, changes how you move, or lingers. Skip or swap the movement that aggravates it and keep the rest of the session pain-free.",
    "If pain persists for more than a few days, gets worse, or came with swelling, numbness or a pop, see a qualified professional such as a doctor or physiotherapist. I can't assess injuries.",
  ];
  if (flagged.length) lines.push(`You flagged pain in check-ins on ${flagged.slice(-3).join(", ")}.`);
  lines.push(
    'Once you\'ve been checked, I can suggest substitutes for specific exercises: ask "substitute for <exercise>".',
  );
  return bullet(lines);
}

function supplementAnswer(question: string): string {
  const q = question.toLowerCase();
  const kind: SupplementKind = /creatine/.test(q)
    ? "creatine"
    : /electrolyte/.test(q)
      ? "electrolytes"
      : /caffeine|pre-?workout|coffee|energy drink/.test(q)
        ? "caffeine"
        : /vitamin|multivitamin|mineral|iron|zinc|magnesium/.test(q)
          ? "vitamin_mineral"
          : /whey|casein|protein/.test(q)
            ? "protein"
            : "other";
  const info = SUPPLEMENT_INFO[kind];
  const markers = kind === "other" ? "" : ` ${cite(...info.sourceIds)}`;
  return [
    `${info.title}: ${info.summary}${markers}`,
    bullet([...info.typicalUse.slice(0, 2), ...info.cautions.slice(0, 2)]),
    GENERAL_SUPPLEMENT_DISCLAIMER,
  ].join("\n");
}

function substitutionAnswer(question: string, d: CoachContextData): string {
  const ex = findExerciseInQuestion(question, d);
  if (!ex) {
    return 'Tell me which exercise you want to replace, for example "substitute for barbell rows", and I\'ll pick options that fit your equipment and flagged limitations.';
  }
  const subs = substitutesFor(ex.id, {
    equipment: d.profile.equipment,
    limitations: d.profile.limitations,
    limit: 3,
  });
  if (subs.length === 0) {
    return `I couldn't find a substitute for ${ex.name} that fits your listed equipment and limitations. Adding equipment in Settings widens the options.`;
  }
  const planned = d.program?.plan.days.flatMap((day) => day.exercises).find((e) => e.exerciseId === ex.id);
  const lines = subs.map(
    (s) =>
      `${s.name}: works ${s.primaryMuscles.map(muscleLabel).join(", ")}; needs ${s.equipment.length ? s.equipment.join(" + ").replace(/_/g, " ") : "no equipment"}.`,
  );
  const keep = planned
    ? ` Keep your planned ${planned.sets} sets of ${planned.repMin}–${planned.repMax} ${measureInfo(ex).word} and start a little lighter for the first session.`
    : " Start a little lighter for the first session and build up.";
  return `Options for ${ex.name} that match your equipment and limitations:\n${bullet(lines)}\n${keep.trim()}`;
}

function deloadAnswer(d: CoachContextData): string {
  const done = completed(d.sessions);
  const tracked = frequentExercises(done, 3).filter((id) => getExercise(id));
  const plateaued = tracked.filter((id) => detectPlateau(done, getExercise(id)!).plateau);
  const weeks = weeksInCurrentBlock(done, d.today);
  const scores = readinessTrend(d.checkins)
    .filter((r) => r.date <= d.today)
    .map((r) => r.score);
  const rec = deloadRecommendation({
    plateauedExercises: plateaued.length,
    trackedExercises: tracked.length,
    weeksSinceDeload: weeks,
    recentReadinessScores: scores,
  });
  const facts = [
    `About ${weeks} week${weeks === 1 ? "" : "s"} of uninterrupted training logged.`,
    `${plateaued.length} of ${tracked.length} regularly logged lifts look stalled.`,
    scores.length
      ? `Recent readiness averages ${Math.round(mean(scores.slice(-7)))} (an estimate).`
      : "No recovery check-ins yet, so readiness isn't factored in.",
  ];
  const how = rec.recommend
    ? `A simple deload: same exercises, about half the sets, loads around 10% lighter, stop well short of failure, for one week. ${cite("bell-2023-deload")}`
    : "";
  return [rec.reason, bullet(facts), how].filter(Boolean).join("\n");
}

function exerciseProgressAnswer(ex: Exercise, d: CoachContextData): string {
  const done = completed(d.sessions);
  const exposures = done.filter((s) => workingSets(s.sets, ex.id).length > 0);
  if (exposures.length === 0) {
    return `You haven't logged ${ex.name} in the last 8 weeks, so I can't judge its progress. Log a few sessions and ask again.`;
  }
  const units = liftUnitsOf();
  const recent = exposures.slice(0, 4).map((s) => {
    const b = sessionBest(s, ex.id)!;
    return b.kind === "e1rm"
      ? `${sessionLocalDate(s)}: ${formatWeight(b.weightKg, units)} × ${b.reps} (est. 1RM ${formatWeight(b.value, units)})`
      : `${sessionLocalDate(s)}: ${b.reps} reps`;
  });
  const plateau = detectPlateau(done, ex);
  const lines = [plateau.reason, `Recent best sets:\n${bullet(recent)}`];

  const factors: string[] = [];
  const scores = readinessTrend(d.checkins).filter((r) => r.date >= addDaysIso(d.today, -13));
  if (scores.length >= 3) {
    const avg = Math.round(mean(scores.map((r) => r.score)));
    if (avg < 65) factors.push(`readiness has averaged ${avg} over two weeks, which can hold lifts back`);
  }
  if (d.profile.nutritionEnabled && d.targets) {
    const p = proteinDays(d, 7);
    if (p.length >= 3 && mean(p) < d.targets.proteinG * 0.85) {
      factors.push(
        `protein has averaged ${Math.round(mean(p))} g against a ${Math.round(d.targets.proteinG)} g target`,
      );
    }
  }
  if (plateau.plateau) {
    const top = exposures[0]
      ? Math.max(0, ...workingSets(exposures[0].sets, ex.id).map((s) => s.weightKg ?? 0))
      : 0;
    const tips =
      top > 0 && ex.loadIncrementKg > 0
        ? [
            `Keep ${formatWeight(top, units)} and aim for one more clean rep on your first set next time. ${cite("acsm-2009-progression")}`,
            `If it still won't move, drop to about ${formatWeight(snapLoad(top * 0.9, ex, units), units)} for a week and build back up.`,
          ]
        : ["Slow the lowering phase or add a short pause for a couple of weeks, keeping every rep clean."];
    const sub = substitutesFor(ex.id, {
      equipment: d.profile.equipment,
      limitations: d.profile.limitations,
      limit: 1,
    })[0];
    if (sub) tips.push(`Or rotate to ${sub.name} for 3–4 weeks, then come back.`);
    lines.push(`What to try:\n${bullet(tips)}`);
  }
  if (factors.length) lines.push(`Also worth noting: ${factors.join("; ")}.`);
  return lines.join("\n");
}

function progressAnswer(question: string, d: CoachContextData): string {
  const ex = findExerciseInQuestion(question, d);
  if (ex) return exerciseProgressAnswer(ex, d);
  const done = completed(d.sessions);
  if (done.length === 0)
    return "No completed sessions in the last 8 weeks yet, so there's no progress to judge. Log a few workouts and ask again.";
  const prs = recentPersonalRecords(d.sessions, addDaysIso(d.today, -27), d.today)
    .slice(0, 3)
    .map((r) => describeRecord(r, liftUnitsOf()));
  const stalls = topInsights(d, (i) => i.id.startsWith("plateau") || i.id === "deload", 3);
  const lines: string[] = [];
  lines.push(
    prs.length
      ? `New personal bests in the last 4 weeks:\n${bullet(prs)}`
      : "No new personal bests in the last 4 weeks.",
  );
  lines.push(stalls.length ? `Watch list:\n${bullet(stalls)}` : "None of your regular lifts look stalled.");
  lines.push('Ask about a specific lift ("why did my bench press stall?") for detail.');
  return lines.join("\n");
}

function volumeAnswer(d: CoachContextData): string {
  const week = lastDays(d, 7);
  if (week.length === 0)
    return "No completed sessions in the last 7 days, so there's no weekly volume to compare yet.";
  const actual = volumeFromSets(week.flatMap((s) => s.sets));
  const planned = d.program ? volumeFromPlan(d.program.plan) : {};
  const muscles = new Set<MuscleGroup>([
    ...(Object.keys(actual) as MuscleGroup[]),
    ...(Object.keys(planned) as MuscleGroup[]),
  ]);
  const low: string[] = [];
  const high: string[] = [];
  for (const m of muscles) {
    const got = actual[m] ?? 0;
    const { min, max } = volumeTargetFor(m, d.profile.experience);
    if (got < min && (planned[m] ?? 0) > 0)
      low.push(`${muscleLabel(m)} ${roundTo(got, 1)} sets (typical ${min}–${max})`);
    if (got > max) high.push(`${muscleLabel(m)} ${roundTo(got, 1)} sets (typical ${min}–${max})`);
  }
  const lines = [
    `Hard sets in the last 7 days across ${week.length} session${week.length === 1 ? "" : "s"} (secondary muscles count half ${cite("pelland-2026-volume-frequency")}):`,
  ];
  lines.push(
    low.length
      ? `Below the usual range:\n${bullet(low)}`
      : "No planned muscle group is below the usual range.",
  );
  if (high.length) lines.push(`Above the usual range (fine short-term, watch recovery):\n${bullet(high)}`);
  const coverage = topInsights(d, (i) => i.id === "coverage", 1);
  if (coverage.length) lines.push(coverage[0]);
  lines.push(
    `Ranges are rules of thumb for your experience level, not hard limits; research shows more weekly sets tend to build more muscle, with diminishing returns. ${cite("schoenfeld-2017-volume", "pelland-2026-volume-frequency")}`,
  );
  return lines.join("\n");
}

function nutritionAnswer(d: CoachContextData): string {
  if (!d.profile.nutritionEnabled) {
    return `Nutrition tracking is off, so I have no intake data. Turn it on in Settings to get estimated targets and protein feedback. General rule of thumb: most lifters do well with roughly 1.6–2.2 g of protein per kg of bodyweight per day, spread over 3–5 meals. ${cite("morton-2018-protein", "jager-2017-issn-protein")}`;
  }
  const t = d.targets;
  const p = proteinDays(d, 7);
  if (p.length === 0) {
    return `No food logged on finished days in the last week.${t ? ` Your estimated targets are ${Math.round(t.calories)} kcal and ${Math.round(t.proteinG)} g protein.` : ""} Log a few typical days and ask again.`;
  }
  const kcalByDay = new Map<string, number>();
  for (const e of d.foodEntries) {
    if (e.eatenOn >= addDaysIso(d.today, -7) && e.eatenOn < d.today) {
      kcalByDay.set(
        e.eatenOn,
        (kcalByDay.get(e.eatenOn) ?? 0) + (Number.isFinite(e.calories) ? e.calories : 0),
      );
    }
  }
  const avgP = Math.round(mean(p));
  const avgK = Math.round(mean([...kcalByDay.values()]));
  const lines = [
    `Over ${p.length} logged day${p.length === 1 ? "" : "s"} in the last week (today excluded):`,
  ];
  const facts = [
    `Protein averaged ${avgP} g${t ? ` against an estimated ${Math.round(t.proteinG)} g target` : ""}.`,
    `Calories averaged ${avgK} kcal${t ? ` against ~${Math.round(t.calories)} kcal` : ""}.`,
  ];
  if (t) {
    const hit = p.filter((x) => x >= t.proteinG * 0.9).length;
    facts.push(`You were within 10% of the protein target on ${hit} of ${p.length} days.`);
  }
  lines.push(bullet(facts));
  if (t && avgP < t.proteinG * 0.9) {
    const gap = Math.round(t.proteinG - avgP);
    lines.push(
      `To close the ~${gap} g gap: add a protein source to each meal (eggs, Greek yogurt, lean meat, fish, tofu, legumes), or one shake on days meals fall short.`,
    );
  } else if (t) {
    lines.push("Protein looks on track; keep it consistent.");
  }
  lines.push(
    `Targets are estimates; adjust based on your bodyweight trend over a few weeks. ${cite("mifflin-1990-ree", "frankenfield-2005-rmr")}`,
  );
  return lines.join("\n");
}

function recoveryAnswer(d: CoachContextData): string {
  const sorted = [...d.checkins]
    .filter((c) => c.checkinDate <= d.today)
    .sort((a, b) => a.checkinDate.localeCompare(b.checkinDate));
  if (sorted.length === 0) {
    return "No recovery check-ins in the last 4 weeks. A 30-second daily check-in (sleep, energy, soreness, stress) lets me estimate readiness and spot trends.";
  }
  const latest = sorted[sorted.length - 1];
  const r = assessReadiness(latest, sorted.slice(0, -1));
  const week = sorted.filter((c) => c.checkinDate >= addDaysIso(d.today, -6));
  const sleep = week.map((c) => c.sleepHours).filter((h): h is number => typeof h === "number");
  const facts = [
    `Latest check-in (${latest.checkinDate}): readiness ${r.score}, ${r.level === "train" ? "good to train" : r.level === "reduce" ? "consider reducing" : "prioritise recovery"}. Main factors: ${r.reasons.map((x) => x.charAt(0).toLowerCase() + x.slice(1)).join(", ")}.`,
  ];
  if (week.length) {
    facts.push(
      `Last 7 days: ${week.length} check-ins${sleep.length ? `, sleep averaged ${roundTo(mean(sleep), 1)} h` : ""}, soreness ${roundTo(mean(week.map((c) => c.soreness)), 1)}/5, stress ${roundTo(mean(week.map((c) => c.stress)), 1)}/5.`,
    );
  }
  const insight = topInsights(d, (i) => i.id.startsWith("readiness") || i.id === "pain-today", 1);
  const lines = [bullet(facts), latest.painFlag ? READINESS_ADVICE.pain : r.advice];
  if (insight.length) lines.push(insight[0]);
  if (sleep.length && mean(sleep) < 7) {
    lines.push(
      `Sleep is the cheapest recovery lever: aim for 7 or more hours a night with a consistent bedtime. ${cite("watson-2015-sleep", "cunha-2023-sleep")}`,
    );
  }
  return lines.join("\n");
}

function weeklyAnswer(d: CoachContextData): string {
  const w = weeklySummary(d);
  const lines: string[] = [];
  lines.push(
    w.highlights.length
      ? `Your last 7 days:\n${bullet(w.highlights)}`
      : "Nothing logged in the last 7 days yet.",
  );
  const top = topInsights(d, (i) => i.severity === "attention", 2);
  lines.push(top.length ? `Worth acting on:\n${bullet(top)}` : "Nothing needs attention right now.");
  return lines.join("\n");
}

function generalAnswer(d: CoachContextData): string {
  const top = topInsights(d, () => true, 1);
  return [
    "I can answer from your logged data about:",
    bullet([
      'your week ("Summarize my week")',
      'progress and plateaus on a lift ("Why did my bench press stall?")',
      'exercise substitutes ("Substitute for barbell rows")',
      "training volume and imbalances",
      "protein and calories vs your estimated targets",
      "sleep, soreness and readiness",
      "deloads and supplements",
    ]),
    top.length ? `Top insight right now: ${top[0]}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export interface RulesAnswer {
  /** Answer text; may contain [src:<id>] markers for the citations below. */
  content: string;
  citations: Citation[];
}

const REGISTRY_IDS = RESEARCH_SOURCES.map((s) => s.id);

/**
 * Answers a question with deterministic rules over the user's data, with
 * registry citations for its evidence-based statements. The content starts
 * with RULES_LABEL so it's never mistaken for an AI answer.
 */
export function answerWithRulesCited(question: string, data: CoachContextData): RulesAnswer {
  const screen = screenInput(question);
  if (screen.flagged) return { content: screen.reply, citations: [] };
  const checked = validateCitations(`${RULES_LABEL}\n${rulesBody(question, data)}`, REGISTRY_IDS);
  return { content: checked.text, citations: checked.citations };
}

/** Plain-text built-in answer (citation markers removed). */
export function answerWithRules(question: string, data: CoachContextData): string {
  return stripCitationMarkers(answerWithRulesCited(question, data).content);
}

function rulesBody(question: string, data: CoachContextData): string {
  const intent = detectIntent(question);
  let body: string;
  switch (intent) {
    case "pain":
      body = painAnswer(data);
      break;
    case "supplements":
      body = supplementAnswer(question);
      break;
    case "substitution":
      body = substitutionAnswer(question, data);
      break;
    case "deload":
      body = deloadAnswer(data);
      break;
    case "progress":
      body = progressAnswer(question, data);
      break;
    case "volume":
      body = volumeAnswer(data);
      break;
    case "nutrition":
      body = nutritionAnswer(data);
      break;
    case "recovery":
      body = recoveryAnswer(data);
      break;
    case "weekly":
      body = weeklyAnswer(data);
      break;
    default:
      body = generalAnswer(data);
  }
  return body;
}
