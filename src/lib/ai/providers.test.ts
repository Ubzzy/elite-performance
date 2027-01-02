import { describe, expect, it, vi } from "vitest";

import {
  AiProviderError,
  ANTHROPIC_VERSION,
  createAnthropicProvider,
  createOpenAiCompatibleProvider,
  createProviderFromEnv,
  isAllowedBaseUrl,
  type FetchLike,
} from "./providers";

const KEY = "sk-test-secret-key-123";
const REQ = {
  system: "You are a coach.",
  messages: [{ role: "user" as const, content: "How is my bench?" }],
  maxTokens: 500,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function mockFetch(res: Response | (() => Promise<Response>)) {
  return vi.fn<FetchLike>(async () => (typeof res === "function" ? res() : res));
}

async function caught(p: Promise<unknown>): Promise<AiProviderError> {
  try {
    await p;
  } catch (err) {
    if (err instanceof AiProviderError) return err;
    throw err;
  }
  throw new Error("expected rejection");
}

describe("Anthropic provider", () => {
  it("sends a Messages API request with the right URL, headers and body", async () => {
    const fetchImpl = mockFetch(
      jsonResponse({
        content: [
          { type: "thinking", thinking: "" },
          { type: "text", text: "Add one rep " },
          { type: "text", text: "next session." },
        ],
        stop_reason: "end_turn",
        usage: { input_tokens: 120, output_tokens: 45 },
      }),
    );
    const p = createAnthropicProvider({ apiKey: KEY, model: "claude-opus-5-6", fetchImpl });
    const out = await p.complete(REQ);
    expect(out).toEqual({ text: "Add one rep next session.", inputTokens: 120, outputTokens: 45 });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers["x-api-key"]).toBe(KEY);
    expect(headers["anthropic-version"]).toBe(ANTHROPIC_VERSION);
    expect(headers["content-type"]).toBe("application/json");
    expect(headers["anthropic-beta"]).toBe("server-side-fallback-2026-07-01");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(init.body as string);
    expect(body).toEqual({
      model: "claude-opus-5-6",
      max_tokens: 500,
      system: "You are a coach.",
      messages: [{ role: "user", content: "How is my bench?" }],
      output_config: { effort: "low" },
      fallbacks: "default",
    });
    // The 2026-10-21 API version rejects sampling parameters.
    expect(body).not.toHaveProperty("temperature");
  });

  it("omits effort and fallbacks for models that don't take them", async () => {
    const fetchImpl = mockFetch(jsonResponse({ content: [{ type: "text", text: "ok" }], usage: {} }));
    await createAnthropicProvider({ apiKey: KEY, model: "claude-haiku-4-5", fetchImpl }).complete(REQ);
    const [, init] = fetchImpl.mock.calls[0];
    const body = JSON.parse(init.body as string);
    expect(body).not.toHaveProperty("output_config");
    expect(body).not.toHaveProperty("fallbacks");
    expect((init.headers as Record<string, string>)["anthropic-beta"]).toBeUndefined();
  });

  it("maps a refusal stop reason to 'refused'", async () => {
    const fetchImpl = mockFetch(jsonResponse({ content: [], stop_reason: "refusal", usage: {} }));
    const err = await caught(createAnthropicProvider({ apiKey: KEY, model: "m", fetchImpl }).complete(REQ));
    expect(err.code).toBe("refused");
  });

  it.each([
    [401, "auth"],
    [403, "auth"],
    [429, "rate_limited"],
    [529, "overloaded"],
    [500, "server"],
    [400, "bad_request"],
    [404, "bad_request"],
  ] as const)("maps HTTP %i to %s without leaking the body or key", async (status, code) => {
    const fetchImpl = mockFetch(
      jsonResponse({ type: "error", error: { type: "x", message: "UPSTREAM-SECRET-DETAIL" } }, status),
    );
    const err = await caught(createAnthropicProvider({ apiKey: KEY, model: "m", fetchImpl }).complete(REQ));
    expect(err.code).toBe(code);
    expect(err.status).toBe(status);
    expect(err.message).not.toContain("UPSTREAM-SECRET-DETAIL");
    expect(err.message).not.toContain(KEY);
  });

  it("times out via AbortController", async () => {
    const fetchImpl = vi.fn<FetchLike>(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    const err = await caught(
      createAnthropicProvider({ apiKey: KEY, model: "m", fetchImpl, timeoutMs: 10 }).complete(REQ),
    );
    expect(err.code).toBe("timeout");
  });

  it("maps network failures and unparseable/empty responses", async () => {
    const net = vi.fn<FetchLike>(async () => {
      throw new TypeError("fetch failed");
    });
    expect(
      (await caught(createAnthropicProvider({ apiKey: KEY, model: "m", fetchImpl: net }).complete(REQ))).code,
    ).toBe("network");
    const bad = mockFetch(new Response("not json", { status: 200 }));
    expect(
      (await caught(createAnthropicProvider({ apiKey: KEY, model: "m", fetchImpl: bad }).complete(REQ))).code,
    ).toBe("bad_response");
    const empty = mockFetch(jsonResponse({ content: [{ type: "thinking", thinking: "" }], usage: {} }));
    expect(
      (await caught(createAnthropicProvider({ apiKey: KEY, model: "m", fetchImpl: empty }).complete(REQ)))
        .code,
    ).toBe("bad_response");
  });
});

describe("OpenAI-compatible provider", () => {
  it("posts chat/completions with a bearer key and the system message first", async () => {
    const fetchImpl = mockFetch(
      jsonResponse({
        choices: [{ message: { role: "assistant", content: " Eat more protein. " }, finish_reason: "stop" }],
        usage: { prompt_tokens: 90, completion_tokens: 12 },
      }),
    );
    const p = createOpenAiCompatibleProvider({ apiKey: KEY, model: "some-model", fetchImpl });
    expect(await p.complete(REQ)).toEqual({ text: "Eat more protein.", inputTokens: 90, outputTokens: 12 });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect((init.headers as Record<string, string>).authorization).toBe(`Bearer ${KEY}`);
    expect(JSON.parse(init.body as string)).toEqual({
      model: "some-model",
      max_tokens: 500,
      messages: [
        { role: "system", content: "You are a coach." },
        { role: "user", content: "How is my bench?" },
      ],
    });
  });

  it("uses a custom base URL and maps content filtering and errors", async () => {
    const fetchImpl = mockFetch(
      jsonResponse({ choices: [{ message: { content: "" }, finish_reason: "content_filter" }] }),
    );
    const p = createOpenAiCompatibleProvider({
      apiKey: KEY,
      model: "m",
      baseUrl: "https://llm.example.com/v1/",
      fetchImpl,
    });
    expect((await caught(p.complete(REQ))).code).toBe("refused");
    expect(fetchImpl.mock.calls[0][0]).toBe("https://llm.example.com/v1/chat/completions");

    const limited = mockFetch(jsonResponse({ error: { message: "quota" } }, 429));
    expect(
      (
        await caught(
          createOpenAiCompatibleProvider({ apiKey: KEY, model: "m", fetchImpl: limited }).complete(REQ),
        )
      ).code,
    ).toBe("rate_limited");
  });
});

describe("createProviderFromEnv", () => {
  it("returns null when AI is off or incomplete", () => {
    expect(createProviderFromEnv({})).toBeNull();
    expect(createProviderFromEnv({ AI_PROVIDER: "none", AI_API_KEY: KEY })).toBeNull();
    expect(createProviderFromEnv({ AI_PROVIDER: "anthropic", AI_API_KEY: "" })).toBeNull();
    expect(createProviderFromEnv({ AI_PROVIDER: "something-else", AI_API_KEY: KEY })).toBeNull();
    // OpenAI-compatible needs an explicit model.
    expect(createProviderFromEnv({ AI_PROVIDER: "openai", AI_API_KEY: KEY })).toBeNull();
    // Plain http is only allowed for localhost.
    expect(
      createProviderFromEnv({
        AI_PROVIDER: "openai",
        AI_API_KEY: KEY,
        AI_MODEL: "m",
        AI_BASE_URL: "http://evil.example",
      }),
    ).toBeNull();
  });

  it("builds providers with defaults", () => {
    const a = createProviderFromEnv({ AI_PROVIDER: "Anthropic", AI_API_KEY: KEY });
    expect(a?.name).toBe("anthropic");
    expect(a?.model).toBe("claude-opus-5-6");
    const o = createProviderFromEnv({
      AI_PROVIDER: "openai",
      AI_API_KEY: KEY,
      AI_MODEL: "local-model",
      AI_BASE_URL: "http://localhost:11434/v1",
    });
    expect(o?.name).toBe("openai");
    expect(o?.model).toBe("local-model");
  });

  it("does not send Anthropic requests to AI_BASE_URL", async () => {
    const fetchImpl = mockFetch(jsonResponse({ content: [{ type: "text", text: "ok" }], usage: {} }));
    const a = createProviderFromEnv(
      { AI_PROVIDER: "anthropic", AI_API_KEY: KEY, AI_BASE_URL: "https://llm.example.com" },
      { fetchImpl },
    );
    await a!.complete(REQ);
    expect(fetchImpl.mock.calls[0][0]).toBe("https://api.anthropic.com/v1/messages");
  });

  it("validates base URLs", () => {
    expect(isAllowedBaseUrl("https://api.example.com/v1")).toBe(true);
    expect(isAllowedBaseUrl("http://127.0.0.1:8080")).toBe(true);
    expect(isAllowedBaseUrl("http://api.example.com")).toBe(false);
    expect(isAllowedBaseUrl("https://user:pass@api.example.com")).toBe(false);
    expect(isAllowedBaseUrl("not a url")).toBe(false);
  });
});
