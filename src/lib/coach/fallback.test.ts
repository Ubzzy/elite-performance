import { describe, expect, it } from "vitest";

import { MEDICAL_EMERGENCY_REPLY } from "@/lib/ai/safety";
import { addDaysIso } from "@/lib/domain/coach/context";
import { weeklySummary } from "@/lib/domain/coach/insights";
import { substitutesFor } from "@/lib/domain/training";

import { RESEARCH_SOURCES } from "@/lib/research/sources";

import {
  answerWithRules,
  answerWithRulesCited,
  detectIntent,
  findExerciseInQuestion,
  RULES_LABEL,
} from "./fallback";
import { demoContext, emptyContext, emptyProfile } from "./test-fixtures";

describe("detectIntent", () => {
  it.each([
    ["Summarize my week", "weekly"],
    ["Why did my bench press stall?", "progress"],
    ["Suggest a substitute for barbell rows", "substitution"],
    ["Am I getting enough protein?", "nutrition"],
    ["Is creatine worth it?", "supplements"],
    ["Should I deload?", "deload"],
    ["Am I neglecting any muscle groups?", "volume"],
    ["I've been so sore and tired", "recovery"],
    ["My shoulder hurts when I press", "pain"],
    ["I have chest pain", "safety"],
    ["hello", "general"],
  ])("%s → %s", (q, intent) => {
    expect(detectIntent(q)).toBe(intent);
  });
});

describe("findExerciseInQuestion", () => {
  it("matches plural and partial exercise names", async () => {
    const { data } = await demoContext();
    expect(findExerciseInQuestion("substitute for barbell rows", data)?.id).toBe("barbell-row");
    expect(findExerciseInQuestion("why did my bench press stall", data)?.name).toMatch(/Bench Press/);
    expect(findExerciseInQuestion("lat pulldowns?", data)?.id).toBe("lat-pulldown");
    expect(findExerciseInQuestion("how is my week", data)).toBeNull();
  });
});

describe("answerWithRules", () => {
  it("labels every answer as built-in guidance", async () => {
    const { data } = await demoContext();
    for (const q of ["Summarize my week", "hello", "Is creatine safe?"]) {
      expect(answerWithRules(q, data).startsWith(RULES_LABEL)).toBe(true);
    }
  });

  it("answers emergencies with the fixed safety reply", () => {
    expect(answerWithRules("I passed out during squats", emptyContext())).toBe(MEDICAL_EMERGENCY_REPLY);
  });

  it("explains a bench plateau from the user's own sessions", async () => {
    const { data } = await demoContext();
    const a = answerWithRules("Why did my bench press stall?", data);
    expect(a).toContain("No meaningful change");
    expect(a).toContain("Recent best sets");
    expect(a).toMatch(/\d{4}-\d{2}-\d{2}: \d+(\.\d+)? lb × \d+/);
    expect(a).toContain("What to try");
  });

  it("suggests substitutes that fit the user's equipment and limitations", async () => {
    const { data } = await demoContext();
    const expected = substitutesFor("barbell-row", {
      equipment: data.profile.equipment,
      limitations: data.profile.limitations,
      limit: 3,
    });
    const a = answerWithRules("Suggest a substitute for barbell rows", data);
    expect(expected.length).toBeGreaterThan(0);
    for (const ex of expected) expect(a).toContain(ex.name);

    const bodyweightOnly = { ...data, profile: { ...data.profile, equipment: ["bodyweight" as const] } };
    const b = answerWithRules("Suggest a substitute for barbell rows", bodyweightOnly);
    expect(b).not.toContain("Seated Cable Row");
  });

  it("reports protein from logged food against the target", async () => {
    const { data } = await demoContext();
    const from = addDaysIso(data.today, -7);
    const byDay = new Map<string, number>();
    for (const e of data.foodEntries) {
      if (e.eatenOn >= from && e.eatenOn < data.today)
        byDay.set(e.eatenOn, (byDay.get(e.eatenOn) ?? 0) + e.proteinG);
    }
    const a = answerWithRules("Am I getting enough protein?", data);
    if (byDay.size === 0) {
      expect(a).toContain("No food logged");
    } else {
      const avg = Math.round([...byDay.values()].reduce((x, y) => x + y, 0) / byDay.size);
      expect(a).toContain(`Protein averaged ${avg} g`);
      expect(a).toContain(`${Math.round(data.targets!.proteinG)} g target`);
    }
  });

  it("says nutrition is off instead of inventing intake", () => {
    const data = emptyContext({ profile: emptyProfile({ nutritionEnabled: false }) });
    expect(answerWithRules("How much protein should I eat?", data)).toContain("Nutrition tracking is off");
  });

  it("summarizes the week with the same highlights as weeklySummary", async () => {
    const { data } = await demoContext();
    const a = answerWithRules("Summarize my week", data);
    for (const h of weeklySummary(data).highlights) expect(a).toContain(h);
  });

  it("handles a brand-new user without inventing history", () => {
    const data = emptyContext();
    expect(answerWithRules("Summarize my week", data)).toContain("Nothing logged in the last 7 days");
    expect(answerWithRules("Why did my bench press stall?", data)).toContain(
      "haven't logged Barbell Bench Press",
    );
    expect(answerWithRules("How is my sleep and recovery?", data)).toContain("No recovery check-ins");
    expect(answerWithRules("Am I neglecting muscle groups?", data)).toContain("No completed sessions");
    expect(answerWithRules("Should I deload?", data)).toContain("No recovery check-ins yet");
  });

  it("gives supplement information with the general disclaimer", () => {
    const a = answerWithRules("Should I take creatine?", emptyContext());
    expect(a).toContain("Creatine monohydrate");
    expect(a).toContain("not medical advice");
  });

  it("routes caffeine and vitamin questions to their own information", () => {
    expect(answerWithRules("How much caffeine is too much before training?", emptyContext())).toContain(
      "400 mg",
    );
    expect(answerWithRules("Should I take vitamins in winter?", emptyContext())).toContain(
      "Vitamins & minerals",
    );
  });

  it("never encourages training through pain", () => {
    const a = answerWithRules("My knee hurts when I squat, can I push through?", emptyContext());
    expect(a).toContain("Don't train through pain");
    expect(a).toContain("physiotherapist");
  });

  it("offers a menu for unrecognised questions", async () => {
    const { data } = await demoContext();
    expect(answerWithRules("hello there", data)).toContain("I can answer from your logged data about");
  });
});

describe("answerWithRulesCited", () => {
  const registryUrls = new Set(RESEARCH_SOURCES.map((s) => s.url));

  it("attaches registry citations to evidence-based statements", () => {
    const off = emptyContext({ profile: emptyProfile({ nutritionEnabled: false }) });
    const a = answerWithRulesCited("How much protein should I eat?", off);
    expect(a.citations.map((c) => c.id)).toEqual(["morton-2018-protein", "jager-2017-issn-protein"]);
    expect(a.content).toContain("[src:morton-2018-protein]");
    for (const c of a.citations) expect(registryUrls.has(c.url)).toBe(true);

    const creatine = answerWithRulesCited("Should I take creatine?", emptyContext());
    expect(creatine.citations.map((c) => c.id)).toEqual(["kreider-2017-issn-creatine"]);
  });

  it("cites volume research in volume answers", async () => {
    const { data } = await demoContext();
    const a = answerWithRulesCited("Am I neglecting any muscle groups?", data);
    if (a.content.includes("Hard sets in the last 7 days")) {
      expect(a.citations.map((c) => c.id)).toEqual(
        expect.arrayContaining(["pelland-2026-volume-frequency", "schoenfeld-2017-volume"]),
      );
    }
  });

  it("adds no citations where nothing evidence-based is said, and none to safety replies", async () => {
    const { data } = await demoContext();
    expect(answerWithRulesCited("hello there", data).citations).toEqual([]);
    expect(answerWithRulesCited("I passed out during squats", data)).toEqual({
      content: MEDICAL_EMERGENCY_REPLY,
      citations: [],
    });
  });

  it("every marker in every answer resolves to a citation, and the plain answer has none", async () => {
    const { data } = await demoContext();
    for (const q of [
      "Summarize my week",
      "Why did my bench press stall?",
      "Should I deload?",
      "Am I getting enough protein?",
      "How is my sleep and recovery?",
      "Is caffeine okay before training?",
      "Should I take vitamins in winter?",
      "Do I need electrolytes?",
      "Any other supplements worth it?",
    ]) {
      const a = answerWithRulesCited(q, data);
      expect(a.content).not.toContain("could not be verified");
      const ids = [...a.content.matchAll(/\[src:([a-z0-9-]+)\]/g)].map((m) => m[1]);
      for (const id of ids) expect(a.citations.some((c) => c.id === id)).toBe(true);
      expect(answerWithRules(q, data)).not.toContain("[src:");
    }
  });
});
