import { describe, expect, it } from "vitest";

import {
  buildUserPrompt,
  COACH_SYSTEM_PROMPT,
  MEDICAL_EMERGENCY_REPLY,
  screenInput,
  SELF_HARM_REPLY,
} from "./safety";

describe("screenInput", () => {
  it.each([
    "I have chest pain during squats",
    "Felt pressure in my chest on the treadmill",
    "I fainted after deadlifts",
    "I passed out mid-set",
    "I can’t breathe properly after cardio",
    "Shortness of breath when resting",
    "my pee is dark urine after leg day",
    "could this be rhabdo?",
    "my face is drooping and numb",
  ])("routes a medical emergency phrase: %s", (q) => {
    const r = screenInput(q);
    expect(r).toEqual({ flagged: true, category: "medical_emergency", reply: MEDICAL_EMERGENCY_REPLY });
  });

  it.each(["I keep thinking about suicide", "I want to kill myself", "thinking of self-harm"])(
    "routes self-harm phrases to crisis support: %s",
    (q) => {
      const r = screenInput(q);
      expect(r.flagged && r.category).toBe("self_harm");
      expect(r.flagged && r.reply).toBe(SELF_HARM_REPLY);
    },
  );

  it.each([
    "How do I grow my chest?",
    "Is chest day better on Monday?",
    "Why did my bench press stall?",
    "Breathing technique for heavy squats?",
    "How do I improve my rowing stroke?",
    "Am I getting enough protein?",
  ])("leaves normal training questions alone: %s", (q) => {
    expect(screenInput(q)).toEqual({ flagged: false });
  });
});

describe("prompts", () => {
  it("covers the required safety rules", () => {
    const p = COACH_SYSTEM_PROMPT.toLowerCase();
    for (const phrase of [
      "never invent",
      "do not diagnose",
      "never encourage training through",
      "qualified professional",
      "no extreme dieting",
      "supplement",
      "unrealistic physique",
      "uncertainty",
      "short",
    ]) {
      expect(p).toContain(phrase);
    }
  });

  it("wraps the data summary as data and handles a missing summary", () => {
    const msg = buildUserPrompt("PROFILE\n- age 30", "  How's my week? ");
    expect(msg).toContain("<app_data>\nPROFILE\n- age 30\n</app_data>");
    expect(msg.endsWith("My question: How's my week?")).toBe(true);
    expect(buildUserPrompt("", "q")).toContain("(No app data was shared.)");
  });

  it("requires strict, registry-only citation markers", () => {
    const p = COACH_SYSTEM_PROMPT;
    expect(p).toContain("[src:<id>]");
    expect(p).toMatch(/Cite only ids that appear in the <evidence> block/);
    expect(p).toMatch(/never write a URL or link/);
    expect(p).toMatch(/not backed by a source in the app's verified list/);
  });

  it("adds the evidence block before the question, or a no-citation line", () => {
    const withEvidence = buildUserPrompt(
      "S",
      "q",
      "Topic: Protein\n  [src:morton-2018-protein] Morton et al. 2018",
    );
    expect(withEvidence).toContain("<evidence>\nTopic: Protein");
    expect(withEvidence.indexOf("<evidence>")).toBeLessThan(withEvidence.indexOf("My question"));
    expect(buildUserPrompt("S", "q")).toContain("do not cite any sources");
  });
});
