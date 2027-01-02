import { describe, expect, it } from "vitest";

import { coachCacheKey, normalizeQuestion, sha256Hex } from "./cache";

const base = { userId: "u1", model: "m", question: "Am I getting enough protein?", summary: "S" };

describe("coach cache keys", () => {
  it("normalizes case, whitespace and trailing punctuation", () => {
    expect(normalizeQuestion("  Am I   getting enough PROTEIN?? ")).toBe("am i getting enough protein");
    expect(coachCacheKey(base)).toBe(coachCacheKey({ ...base, question: "am i getting enough protein" }));
  });

  it("is a sha256 hex digest", () => {
    expect(coachCacheKey(base)).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("changes with the user, model, data summary and history", () => {
    const k = coachCacheKey(base);
    expect(coachCacheKey({ ...base, userId: "u2" })).not.toBe(k);
    expect(coachCacheKey({ ...base, model: "m2" })).not.toBe(k);
    expect(coachCacheKey({ ...base, summary: "S2" })).not.toBe(k);
    expect(coachCacheKey({ ...base, history: [{ role: "user", content: "hi" }] })).not.toBe(k);
  });

  it("changes with the evidence source ids supplied to the model", () => {
    const k = coachCacheKey({ ...base, sourceIds: ["morton-2018-protein"] });
    expect(
      coachCacheKey({ ...base, sourceIds: ["morton-2018-protein", "jager-2017-issn-protein"] }),
    ).not.toBe(k);
    expect(coachCacheKey(base)).not.toBe(k);
    expect(coachCacheKey({ ...base, sourceIds: ["morton-2018-protein"] })).toBe(k);
  });
});
