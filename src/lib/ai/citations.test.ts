import { describe, expect, it } from "vitest";

import { RESEARCH_SOURCES } from "@/lib/research/sources";

import {
  citationRemovedNote,
  LINK_REMOVED_NOTE,
  normalizeCitations,
  splitCitationMarkers,
  stripCitationMarkers,
  validateCitations,
} from "./citations";

const ALLOWED = ["morton-2018-protein", "jager-2017-issn-protein"];
const REGISTRY_URLS = new Set(RESEARCH_SOURCES.map((s) => s.url));

describe("validateCitations", () => {
  it("keeps allowed markers and returns registry citations in order of appearance", () => {
    const r = validateCitations(
      "Aim for 1.6–2.2 g/kg [src:morton-2018-protein]. Spread it over meals [src:jager-2017-issn-protein][src:morton-2018-protein].",
      ALLOWED,
    );
    expect(r.removedCitations).toBe(0);
    expect(r.citations.map((c) => c.id)).toEqual(["morton-2018-protein", "jager-2017-issn-protein"]);
    expect(r.citations[0]).toEqual({
      id: "morton-2018-protein",
      title: RESEARCH_SOURCES.find((s) => s.id === "morton-2018-protein")!.title,
      url: "https://doi.org/10.1136/bjsports-2017-097608",
    });
    expect(r.text).toBe(
      "Aim for 1.6–2.2 g/kg [src:morton-2018-protein]. Spread it over meals [src:jager-2017-issn-protein][src:morton-2018-protein].",
    );
  });

  it("parses lenient marker spellings and comma-separated ids", () => {
    const r = validateCitations(
      "Protein matters [ SRC: Morton-2018-Protein , jager-2017-issn-protein ].",
      ALLOWED,
    );
    expect(r.text).toBe("Protein matters [src:morton-2018-protein][src:jager-2017-issn-protein].");
    expect(r.citations).toHaveLength(2);
  });

  it("strips unknown ids and appends the removal note", () => {
    const r = validateCitations("Eat protein [src:smith-2019-made-up].", ALLOWED);
    expect(r.citations).toEqual([]);
    expect(r.removedCitations).toBe(1);
    expect(r.text).toBe(`Eat protein.\n\n${citationRemovedNote(1)}`);
    expect(r.text).toContain("One citation was removed because it could not be verified.");
  });

  it("strips registry ids that were not supplied for this request", () => {
    const r = validateCitations(
      "Creatine is safe [src:kreider-2017-issn-creatine] and protein helps [src:morton-2018-protein].",
      ALLOWED,
    );
    expect(r.citations.map((c) => c.id)).toEqual(["morton-2018-protein"]);
    expect(r.text).toContain("Creatine is safe and protein helps [src:morton-2018-protein].");
    expect(r.removedCitations).toBe(1);
  });

  it("counts several removals, including empty markers and mixed markers", () => {
    const r = validateCitations("A [src:]. B [src:fake-1, morton-2018-protein]. C [src:fake-2].", ALLOWED);
    expect(r.removedCitations).toBe(3);
    expect(r.text).toContain("B [src:morton-2018-protein].");
    expect(r.text.endsWith(citationRemovedNote(3))).toBe(true);
    expect(citationRemovedNote(3)).toBe("3 citations were removed because they could not be verified.");
  });

  it("ignores allowed ids that are not in the registry", () => {
    const r = validateCitations("X [src:not-in-registry].", ["not-in-registry"]);
    expect(r.citations).toEqual([]);
    expect(r.removedCitations).toBe(1);
  });

  it("strips every URL the model writes and says so", () => {
    const inputs = [
      "Read https://evil.example.com/protein?x=1 for more.",
      "See [this study](https://pubmed.ncbi.nlm.nih.gov/123/) and [that](www.fake.org).",
      "Source: <http://example.org/a> or HTTPS://CAPS.EXAMPLE.COM/B.",
      "Check doi.org/10.1000/xyz123 and examine.com/supplements/creatine (good site).",
      "Link: www.example.co.uk/page, thanks.",
      `Even a registry URL ${RESEARCH_SOURCES[0].url} written inline is removed.`,
    ];
    for (const input of inputs) {
      const r = validateCitations(input, ALLOWED);
      expect(r.removedLinks).toBeGreaterThan(0);
      expect(r.text).not.toMatch(/https?:\/\/|www\.|\.(com|org|uk)\b/i);
      expect(r.text).toContain(LINK_REMOVED_NOTE);
    }
    const md = validateCitations("See [this study](https://x.example.com/1).", ALLOWED);
    expect(md.text.startsWith("See this study.")).toBe(true);
  });

  it("never returns a citation URL outside the registry", () => {
    const r = validateCitations(
      "a [src:morton-2018-protein] b [src:https://evil.example] c [src:jager-2017-issn-protein] https://evil.example",
      ALLOWED,
    );
    for (const c of r.citations) expect(REGISTRY_URLS.has(c.url)).toBe(true);
    expect(r.text).not.toMatch(/evil|https?:/);
  });

  it("leaves ordinary numbers, units and abbreviations alone", () => {
    const text = "Aim for 1.6 g/kg, e.g. 120 g a day, vs. 0.5–1% loss per week.";
    expect(validateCitations(text, ALLOWED)).toEqual({
      text,
      citations: [],
      removedCitations: 0,
      removedLinks: 0,
    });
  });
});

describe("splitCitationMarkers", () => {
  it("numbers markers by citation order and drops unverified markers", () => {
    const citations = normalizeCitations([{ id: "jager-2017-issn-protein" }, { id: "morton-2018-protein" }]);
    const segs = splitCitationMarkers(
      "A [src:morton-2018-protein]. B [src:jager-2017-issn-protein][src:fake].",
      citations,
    );
    expect(segs).toEqual([
      { type: "text", text: "A " },
      { type: "cite", n: 2, id: "morton-2018-protein" },
      { type: "text", text: ". B " },
      { type: "cite", n: 1, id: "jager-2017-issn-protein" },
      { type: "text", text: "." },
    ]);
  });

  it("returns the text unchanged when there are no markers", () => {
    expect(splitCitationMarkers("plain", [])).toEqual([{ type: "text", text: "plain" }]);
  });
});

describe("normalizeCitations / stripCitationMarkers", () => {
  it("rebuilds citations from the registry and drops junk", () => {
    expect(normalizeCitations(null)).toEqual([]);
    const out = normalizeCitations([
      { id: "morton-2018-protein", url: "https://evil" },
      { id: 3 },
      { id: "nope" },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].url).toBe("https://doi.org/10.1136/bjsports-2017-097608");
  });

  it("removes markers for plain text", () => {
    expect(stripCitationMarkers("Eat protein [src:morton-2018-protein].")).toBe("Eat protein.");
  });
});
