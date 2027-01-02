/**
 * Deterministic evidence retrieval for the coach.
 *
 * A question is matched against keyword patterns per evidence topic; topics
 * are ranked by how many keyword hits they get (ties keep the registry's
 * topic order) and the top few notes are returned. No embeddings, no network:
 * the same question always retrieves the same notes, so the server can tell
 * exactly which source ids the model was allowed to cite.
 */
import {
  EVIDENCE_NOTES,
  EVIDENCE_TOPICS,
  type EvidenceNote,
  type EvidenceTopic,
} from "@/lib/research/evidence";
import { getSource, shortCitation } from "@/lib/research/sources";

export const MAX_EVIDENCE_NOTES = 5;
/**
 * Upper bound on the evidence block added to the model prompt. It is built on
 * the server from the registry (never from the request), so it is capped
 * separately from the client-supplied data summary (MAX_CONTEXT_CHARS).
 */
export const MAX_EVIDENCE_CHARS = 4500;

const TOPIC_PATTERNS: Record<EvidenceTopic, RegExp> = {
  weekly_volume:
    /\b(volume|how many sets|sets (per|a|each) (week|muscle)|weekly sets|hard sets|more sets|fewer sets|junk volume|imbalanc\w*|under-?train\w*|neglect\w*|lagging|grow(ing|th)?|hypertrophy|muscle (gain|growth|size)|build(ing)? muscle)\b/g,
  frequency:
    /\b(frequency|how often|times (a|per) week|days (a|per) week|split|full[- ]body|upper[- ]lower|push[- ]pull|bro split|twice a week|once a week)\b/g,
  rir: /\b(rir|rpe|reps? in reserve|failure|how hard|close to failure|intensity|effort)\b/g,
  rest: /\b(rest (times?|periods?|intervals?)|rest between|between sets|inter-?set|how long (should i |to )?rest)\b/g,
  progression:
    /\b(progress\w*|overload|add(ing)? weight|increase (the )?weight|stall\w*|plateau\w*|stuck|stronger|strength|beginner|routine|programm?e?s?|how many reps|rep ranges?)\b/g,
  protein: /\b(protein|whey|casein|g\/kg|grams per (kg|kilo|pound))\b/g,
  energy_deficit:
    /\b(deficit|cut(ting)?|lose (weight|fat)|losing (weight|fat)|fat loss|weight loss|lean(ing)? out|diet(ing)?|how fast|surplus|bulk(ing)?|recomp\w*)\b/g,
  bmr: /\b(bmr|tdee|metabolism|metabolic|maintenance calories|calories?|kcal|calorie target|how many calories|mifflin|energy expenditure)\b/g,
  creatine: /\bcreatine\b/g,
  caffeine: /\b(caffeine|coffee|pre-?workouts?|energy drinks?|espresso|stimulants?)\b/g,
  electrolytes:
    /\b(electrolytes?|hydrat\w*|dehydrat\w*|sodium|salt|sweat\w*|cramp\w*|fluids?|water intake|drink(ing)? (more )?water)\b/g,
  vitamin_d: /\b(vitamin d|vit d|sunlight|vitamins?|multivitamins?|minerals?)\b/g,
  supplement_quality: /\b(supplements?|npn|natural health products?|third[- ]party|brands?)\b/g,
  sleep: /\b(sleep\w*|naps?|napping|insomnia|tired|fatigued?|recover(y|ing)?|readiness)\b/g,
  deload: /\b(deload\w*|lighter week|back[- ]off week|overtrain\w*|burn(ed|t)? out|need a break|fatigue)\b/g,
  exercise_library: /\b(exercise (library|database)|wger)\b/g,
};

/** Evidence topics a question touches, best match first, at most `max`. */
export function matchEvidenceTopics(question: string, max = MAX_EVIDENCE_NOTES): EvidenceTopic[] {
  const q = question
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ");
  const scored: { topic: EvidenceTopic; score: number; order: number }[] = [];
  EVIDENCE_TOPICS.forEach((topic, order) => {
    const hits = q.match(TOPIC_PATTERNS[topic])?.length ?? 0;
    if (hits > 0) scored.push({ topic, score: hits, order });
  });
  scored.sort((a, b) => b.score - a.score || a.order - b.order);
  return scored.slice(0, Math.max(0, max)).map((s) => s.topic);
}

/** Evidence notes for a question (deterministic). */
export function retrieveEvidence(question: string, max = MAX_EVIDENCE_NOTES): EvidenceNote[] {
  return matchEvidenceTopics(question, max).map((t) => EVIDENCE_NOTES[t]);
}

/** Unique source ids across notes, in first-seen order. */
export function evidenceSourceIds(notes: readonly EvidenceNote[]): string[] {
  return [...new Set(notes.flatMap((n) => n.sourceIds))];
}

function shortTitle(title: string, max = 90): string {
  return title.length <= max ? title : `${title.slice(0, max - 1).trimEnd()}…`;
}

function formatNote(n: EvidenceNote): string {
  const sources = n.sourceIds
    .map((id) => getSource(id))
    .filter((s) => !!s)
    .map((s) => `  [src:${s!.id}] ${shortCitation(s!)}: ${shortTitle(s!.title)}`);
  // Grades are the project's own; the system prompt says so once.
  const grade = `Evidence grade: ${n.grade ?? "not graded"}`;
  return `Topic: ${n.label}\nSummary: ${n.summary}\n${grade}\nSources:\n${sources.join("\n")}`;
}

/**
 * The evidence block for the model prompt plus the source ids it contains.
 * Notes that would push the block past MAX_EVIDENCE_CHARS are dropped, and
 * only ids of notes actually included are returned as citable.
 */
export function buildEvidenceContext(
  notes: readonly EvidenceNote[],
  maxChars = MAX_EVIDENCE_CHARS,
): { text: string; sourceIds: string[] } {
  const parts: string[] = [];
  const included: EvidenceNote[] = [];
  let length = 0;
  for (const n of notes) {
    const part = formatNote(n);
    const added = part.length + (parts.length ? 2 : 0);
    if (length + added > maxChars) continue;
    parts.push(part);
    included.push(n);
    length += added;
  }
  return { text: parts.join("\n\n"), sourceIds: evidenceSourceIds(included) };
}
