import { describe, expect, it, vi } from "vitest";

import { askCoach, buildHistory, fallbackReasonMessage, fetchCoachStatus } from "./api-client";

function res(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const INPUT = { question: "q", history: [], context: "ctx", accessToken: "tok" };

describe("askCoach", () => {
  it("sends the bearer token and body, and returns the reply", async () => {
    const fetchImpl = vi.fn(async () =>
      res({ reply: "hi", origin: "cache", usage: { requestsToday: 2, dailyLimit: 20, warn: false } }),
    );
    const out = await askCoach(INPUT, fetchImpl);
    expect(out).toEqual({
      kind: "ok",
      reply: "hi",
      origin: "cache",
      usage: { requestsToday: 2, dailyLimit: 20, warn: false },
      citations: [],
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/coach");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body as string)).toEqual({ question: "q", history: [], context: "ctx" });
  });

  it.each([
    [429, { fallback: true, reason: "user_daily" }, "user_daily"],
    [429, { fallback: true, reason: "global_budget" }, "global_budget"],
    [503, { fallback: true, reason: "not_configured" }, "not_configured"],
    [403, { fallback: true, reason: "no_consent" }, "no_consent"],
    [502, { fallback: true, reason: "provider_error" }, "provider_error"],
    [401, { error: "unauthorized" }, "unauthorized"],
    [500, "not json", "provider_error"],
  ])("HTTP %i → fallback %s", async (status, body, reason) => {
    const out = await askCoach(INPUT, async () => res(body, status));
    expect(out).toMatchObject({ kind: "fallback", reason });
  });

  it("falls back on network errors", async () => {
    const out = await askCoach(INPUT, async () => {
      throw new TypeError("offline");
    });
    expect(out).toEqual({ kind: "fallback", reason: "network" });
  });
});

describe("fetchCoachStatus", () => {
  it("parses status and returns null on failure", async () => {
    const ok = await fetchCoachStatus("t", async () =>
      res({ configured: true, consent: true, requestsToday: 1, dailyLimit: 20, warn: false }),
    );
    expect(ok).toEqual({ configured: true, consent: true, requestsToday: 1, dailyLimit: 20, warn: false });
    expect(await fetchCoachStatus("t", async () => res({ error: "unauthorized" }, 401))).toBeNull();
  });
});

describe("buildHistory", () => {
  it("keeps only complete user → AI pairs, newest last, capped", () => {
    const msgs = [
      { role: "user" as const, content: "a" },
      { role: "assistant" as const, content: "rules answer", origin: "rules" },
      { role: "user" as const, content: "b" },
      { role: "assistant" as const, content: "ai b", origin: "ai" },
      { role: "user" as const, content: "c" },
      { role: "assistant" as const, content: "cached c", origin: "cache" },
      { role: "user" as const, content: "d" },
      { role: "assistant" as const, content: "ai d", origin: "ai" },
      { role: "user" as const, content: "e" },
      { role: "assistant" as const, content: "x".repeat(3000), origin: "ai" },
    ];
    const h = buildHistory(msgs);
    expect(h).toHaveLength(6);
    expect(h.map((m) => m.content.slice(0, 6))).toEqual(["c", "cached", "d", "ai d", "e", "xxxxxx"]);
    expect(h[5].content).toHaveLength(2000);
    expect(h.every((m, i) => m.role === (i % 2 === 0 ? "user" : "assistant"))).toBe(true);
  });
});

describe("fallbackReasonMessage", () => {
  it("explains caps plainly", () => {
    expect(fallbackReasonMessage("user_daily")).toBe("Daily AI limit reached — showing built-in guidance.");
    expect(fallbackReasonMessage("network")).toContain("built-in guidance");
  });
});

describe("askCoach citations", () => {
  it("keeps only registry citations and takes title and URL from the registry", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            reply: "Aim for 1.6 g/kg [src:morton-2018-protein].",
            origin: "ai",
            citations: [
              { id: "morton-2018-protein", title: "tampered", url: "https://evil.example/x" },
              { id: "made-up-2024", title: "Fake", url: "https://fake.example" },
              "junk",
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    );
    const out = await askCoach({ question: "q", history: [], context: "", accessToken: "t" }, fetchImpl);
    expect(out.kind).toBe("ok");
    if (out.kind !== "ok") return;
    expect(out.citations).toHaveLength(1);
    expect(out.citations[0].id).toBe("morton-2018-protein");
    expect(out.citations[0].url).toBe("https://doi.org/10.1136/bjsports-2017-097608");
    expect(out.citations[0].title).not.toBe("tampered");
  });
});
