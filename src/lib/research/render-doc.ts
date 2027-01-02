/**
 * Renders the research registry to Markdown (docs/RESEARCH_SOURCES.md).
 * Pure function so a unit test can check the committed doc is current.
 * Relative imports only: scripts/build-research-doc.mjs loads this through tsx.
 */
import {
  EVIDENCE_GRADE_LABEL,
  EVIDENCE_GRADE_MEANING,
  EVIDENCE_GRADES,
  EVIDENCE_NOTES,
  GRADING_STATEMENT,
} from "./evidence";
import { RESEARCH_SOURCES, RESEARCH_TOPICS, type ResearchSource, type ResearchSourceType } from "./sources";

const TYPE_LABEL: Record<ResearchSourceType, string> = {
  systematic_review: "Systematic review",
  meta_analysis: "Meta-analysis",
  position_stand: "Position stand",
  guideline: "Official guideline or guidance page",
  rct: "Randomised controlled trial",
  dataset: "Dataset / software licence",
  other: "Other (primary study or consensus)",
};

function anchor(id: string): string {
  return `src-${id}`;
}

function citation(s: ResearchSource): string {
  return `${s.authorsOrOrg} (${s.year}). ${s.title}. *${s.venue}*.`;
}

function renderSource(s: ResearchSource): string {
  const lines = [
    `<a id="${anchor(s.id)}"></a>`,
    `#### ${s.title}`,
    "",
    `- **Id:** \`${s.id}\``,
    `- **Citation:** ${citation(s)}`,
    `- **Link:** <${s.url}>`,
    `- **Evidence type:** ${TYPE_LABEL[s.type]}`,
    `- **Supports in the app:**`,
    ...s.supports.map((x) => `  - ${x}`),
    `- **Limitations:** ${s.limitations}`,
  ];
  if (s.licence) lines.push(`- **Licence:** ${s.licence}`);
  lines.push(`- **Accessed:** ${s.accessed}`);
  return lines.join("\n");
}

const PREFACE = `## How sources are used

The app shows five kinds of information. They are kept apart on purpose:

- **Verified external information.** Statements backed by a source in this registry. Each source was opened and checked by hand (title, authors or organisation, year, venue and the claim it supports) on the access date shown. The AI coach may cite only these sources, using the ids below.
- **Values calculated by the app.** Numbers the app computes with fixed, documented formulas, such as weekly sets per muscle, estimated one-rep max or the Mifflin–St Jeor resting energy estimate. The formula may come from a source here; the result is a calculation, not a research finding.
- **User-entered information.** Workouts, food, bodyweight, check-ins and settings that the user logs. The app treats these as the user's own data and never invents them.
- **Estimates.** Calorie and macro targets, readiness scores, rest times, volume ranges and deload triggers. These are starting points or rules of thumb informed by the sources, and are labelled as estimates in the app.
- **AI-generated suggestions.** Coach answers written by a language model from the user's data summary and the evidence notes below. They can be wrong. Citation markers in an AI answer are checked against this registry and against the notes supplied for that question; anything else is removed before the answer is shown, and raw web links written by the model are stripped.

This is a curated registry assembled by the author's review of the literature, not a formal systematic review. Sources were chosen to back the specific recommendations the app makes; they are not an exhaustive summary of each topic, and newer evidence may change the picture.`;

export function renderResearchDoc(): string {
  const primaryTopic = new Map(RESEARCH_SOURCES.map((s) => [s.id, s.topics[0]]));
  const out: string[] = [
    "# Research sources",
    "",
    "<!-- Generated from src/lib/research/sources.ts and src/lib/research/evidence.ts by scripts/build-research-doc.mjs. Do not edit by hand. -->",
    "",
    `${RESEARCH_SOURCES.length} verified sources across ${RESEARCH_TOPICS.length} topics.`,
    "",
    PREFACE,
    "",
    "## Evidence grades",
    "",
    `${GRADING_STATEMENT} Each topic below states the graded claim, who the evidence comes from, whether the sources agree, and the main limitations.`,
    "",
    ...EVIDENCE_GRADES.map((g) => `- **${EVIDENCE_GRADE_LABEL[g]}:** ${EVIDENCE_GRADE_MEANING[g]}`),
    "",
    "| Topic | Claim | Grade |",
    "| --- | --- | --- |",
    ...RESEARCH_TOPICS.map((t) => {
      const n = EVIDENCE_NOTES[t.id];
      return `| ${t.label} | ${n.claim} | ${n.grade ? EVIDENCE_GRADE_LABEL[n.grade] : "Not graded (not a research claim)"} |`;
    }),
    "",
    "## Topics",
  ];
  for (const t of RESEARCH_TOPICS) {
    const note = EVIDENCE_NOTES[t.id];
    out.push(
      "",
      `### ${t.label}`,
      "",
      `**Evidence note** (\`${t.id}\`): ${note.summary}`,
      "",
      `- **Claim:** ${note.claim}`,
      `- **Evidence grade:** ${note.grade ? EVIDENCE_GRADE_LABEL[note.grade] : "Not graded (not a research claim)"}`,
      `- **Population:** ${note.population}`,
      `- **Agreement between sources:** ${note.agreement}`,
      `- **Limitations:** ${note.limitations}`,
    );
    const primary = RESEARCH_SOURCES.filter((s) => primaryTopic.get(s.id) === t.id);
    const related = RESEARCH_SOURCES.filter(
      (s) => s.topics.includes(t.id) && primaryTopic.get(s.id) !== t.id,
    );
    for (const s of primary) out.push("", renderSource(s));
    if (related.length) {
      out.push("", "Also relevant:", "");
      for (const s of related) out.push(`- [${s.title}](#${anchor(s.id)}) (\`${s.id}\`)`);
    }
  }
  out.push("");
  return out.join("\n");
}
