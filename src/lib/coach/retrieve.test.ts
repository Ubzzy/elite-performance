import { describe, expect, it } from "vitest";

import { isKnownSourceId } from "@/lib/research/sources";

import {
  buildEvidenceContext,
  evidenceSourceIds,
  matchEvidenceTopics,
  MAX_EVIDENCE_CHARS,
  MAX_EVIDENCE_NOTES,
  retrieveEvidence,
} from "./retrieve";

describe("matchEvidenceTopics", () => {
  it.each([
    ["Am I getting enough protein?", "protein"],
    ["Is creatine worth it?", "creatine"],
    ["How much caffeine before training?", "caffeine"],
    ["Should I deload this week?", "deload"],
    ["How many sets per week for chest?", "weekly_volume"],
    ["How long should I rest between sets?", "rest"],
    ["Should I train to failure?", "rir"],
    ["How often should I train each muscle, full body or a split?", "frequency"],
    ["How fast should I lose fat on a cut?", "energy_deficit"],
    ["How many calories do I burn at rest? What's my TDEE?", "bmr"],
    ["Do I need electrolytes if I sweat a lot?", "electrolytes"],
    ["Should I take vitamin D in winter?", "vitamin_d"],
    ["I'm not sleeping well and feel tired", "sleep"],
    ["Why did my bench press stall?", "progression"],
  ])("%s → %s", (q, topic) => {
    expect(matchEvidenceTopics(q)[0]).toBe(topic);
  });

  it("returns nothing for unrelated questions", () => {
    expect(matchEvidenceTopics("hello")).toEqual([]);
    expect(matchEvidenceTopics("Suggest a substitute for barbell rows")).toEqual([]);
  });

  it("is deterministic, ranked and capped", () => {
    const q =
      "Protein, creatine, caffeine, electrolytes, vitamin D, sleep, deload, volume and rest between sets: what matters most?";
    const a = matchEvidenceTopics(q);
    expect(a).toHaveLength(MAX_EVIDENCE_NOTES);
    expect(matchEvidenceTopics(q)).toEqual(a);
    expect(matchEvidenceTopics("protein protein creatine")[0]).toBe("protein");
    expect(matchEvidenceTopics(q, 2)).toHaveLength(2);
  });
});

describe("evidence context", () => {
  it("lists only registry ids with short titles, within the size cap", () => {
    const notes = retrieveEvidence("How much protein should I eat when cutting?");
    expect(notes.map((n) => n.topic)).toEqual(expect.arrayContaining(["protein", "energy_deficit"]));
    const ctx = buildEvidenceContext(notes);
    expect(ctx.text.length).toBeLessThanOrEqual(MAX_EVIDENCE_CHARS);
    expect(ctx.sourceIds).toEqual(evidenceSourceIds(notes));
    for (const id of ctx.sourceIds) {
      expect(isKnownSourceId(id)).toBe(true);
      expect(ctx.text).toContain(`[src:${id}]`);
    }
    expect(ctx.text).not.toMatch(/https?:\/\//);
  });

  it("drops notes that do not fit and does not offer their ids", () => {
    const notes = retrieveEvidence("protein and creatine");
    const small = buildEvidenceContext(notes, 700);
    expect(small.text.length).toBeLessThanOrEqual(700);
    expect(small.sourceIds.length).toBeLessThan(evidenceSourceIds(notes).length);
    for (const id of small.sourceIds) expect(small.text).toContain(`[src:${id}]`);
    expect(buildEvidenceContext([])).toEqual({ text: "", sourceIds: [] });
  });

  it("keeps five notes well inside the cap", () => {
    const notes = retrieveEvidence(
      "Protein, creatine, caffeine, electrolytes, vitamin D, sleep, deload, volume and rest between sets?",
    );
    const ctx = buildEvidenceContext(notes);
    expect(evidenceSourceIds(notes)).toEqual(ctx.sourceIds);
  });
});
