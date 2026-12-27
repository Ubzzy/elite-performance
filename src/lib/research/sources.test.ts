import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  EVIDENCE_GRADES,
  EVIDENCE_NOTES,
  EVIDENCE_TOPICS,
  GRADING_STATEMENT,
  sourcesByIds,
  sourcesForTopic,
} from "./evidence";
import { renderResearchDoc } from "./render-doc";
import { getSource, isKnownSourceId, RESEARCH_SOURCES, RESEARCH_TOPICS, shortCitation } from "./sources";

describe("RESEARCH_SOURCES", () => {
  it("has unique, stable slug ids", () => {
    const ids = RESEARCH_SOURCES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("uses https URLs with no duplicates", () => {
    const urls = RESEARCH_SOURCES.map((s) => s.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const u of urls) {
      expect(u.startsWith("https://")).toBe(true);
      expect(() => new URL(u)).not.toThrow();
    }
  });

  it("gives every source supports, limitations, a year, venue and known topics", () => {
    const topics = new Set(RESEARCH_TOPICS.map((t) => t.id));
    for (const s of RESEARCH_SOURCES) {
      expect(s.title.trim()).not.toBe("");
      expect(s.authorsOrOrg.trim()).not.toBe("");
      expect(s.venue.trim()).not.toBe("");
      expect(s.supports.length).toBeGreaterThan(0);
      for (const x of s.supports) expect(x.trim().length).toBeGreaterThan(10);
      expect(s.limitations.trim().length).toBeGreaterThan(10);
      expect(s.year).toBeGreaterThanOrEqual(1900);
      expect(s.year).toBeLessThanOrEqual(2026);
      expect(["2026-12-26", "2026-12-27"]).toContain(s.accessed);
      expect(s.topics.length).toBeGreaterThan(0);
      for (const t of s.topics) expect(topics.has(t)).toBe(true);
      if (s.type === "dataset") expect(s.licence).toBeTruthy();
    }
  });

  it("looks up sources by id", () => {
    expect(getSource("morton-2018-protein")?.year).toBe(2018);
    expect(isKnownSourceId("made-up-2020")).toBe(false);
    expect(shortCitation(getSource("morton-2018-protein")!)).toBe("Morton et al. 2018");
    expect(shortCitation(getSource("health-canada-caffeine")!)).toBe("Health Canada 2025");
  });
});

describe("evidence notes", () => {
  it("cover every topic with a short summary backed by registry sources", () => {
    expect(EVIDENCE_TOPICS.length).toBe(RESEARCH_TOPICS.length);
    for (const t of EVIDENCE_TOPICS) {
      const n = EVIDENCE_NOTES[t];
      expect(n.topic).toBe(t);
      expect(n.summary.length).toBeGreaterThan(80);
      expect(n.summary.length).toBeLessThan(700);
      expect(n.sourceIds.length).toBeGreaterThan(0);
      for (const id of n.sourceIds) expect(isKnownSourceId(id)).toBe(true);
      expect(sourcesForTopic(t).map((s) => s.id)).toEqual(n.sourceIds);
    }
  });

  it("grade every research claim and record population, agreement and limitations", () => {
    const ungraded = EVIDENCE_TOPICS.filter((t) => EVIDENCE_NOTES[t].grade === null);
    // Only rules and licences go ungraded; everything else is a research claim.
    expect(ungraded.sort()).toEqual(["exercise_library", "supplement_quality"]);
    for (const t of EVIDENCE_TOPICS) {
      const n = EVIDENCE_NOTES[t];
      if (n.grade !== null) expect(EVIDENCE_GRADES).toContain(n.grade);
      for (const field of [n.claim, n.population, n.agreement, n.limitations]) {
        expect(field.trim().length, `${t}`).toBeGreaterThan(10);
      }
    }
    expect(GRADING_STATEMENT).toMatch(/project's own/);
  });

  it("every registry source is used by at least one note", () => {
    const used = new Set(EVIDENCE_TOPICS.flatMap((t) => EVIDENCE_NOTES[t].sourceIds));
    for (const s of RESEARCH_SOURCES) expect(used.has(s.id)).toBe(true);
  });

  it("sourcesByIds drops unknown ids and duplicates", () => {
    expect(sourcesByIds(["morton-2018-protein", "nope", "morton-2018-protein"]).map((s) => s.id)).toEqual([
      "morton-2018-protein",
    ]);
  });
});

describe("docs/RESEARCH_SOURCES.md", () => {
  it("is generated from the registry (run node scripts/build-research-doc.mjs)", () => {
    const file = readFileSync(path.resolve(__dirname, "../../../docs/RESEARCH_SOURCES.md"), "utf8");
    expect(file).toBe(renderResearchDoc());
    for (const s of RESEARCH_SOURCES) expect(file).toContain(s.url);
    expect(file).toContain("not a formal systematic review");
  });
});
