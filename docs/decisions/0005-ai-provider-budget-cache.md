# 0005. AI provider abstraction, fail-closed budget caps and caching

- Status: Accepted
- Date: 2026-12-26

## Context

The optional AI coach calls a paid API. A portfolio app with no revenue must not be able to run up an unbounded bill, must keep working when AI is off or failing, and should not lock the code to one vendor's SDK.

## Decision

- `AiProvider` (`src/lib/ai/providers.ts`) has one method, `complete`. Two adapters use plain `fetch`: Anthropic Messages and OpenAI-compatible chat completions. Upstream errors map to a fixed set of codes; upstream bodies are never returned or logged. A missing or invalid configuration means AI is off.
- Caps (`src/lib/ai/budget.ts`, `config.ts`): per-user daily and monthly request caps and a global monthly estimated-spend cap, computed from the `ai_usage` ledger that users can read but not write. Before each call, a worst-case estimate (prompt characters ÷ 3 as input tokens plus the full 2048-token output allowance) must fit under the budget. Prices are never below the listed price for known models.
- **Fail closed:** if the ledger can't be read or written before the call, there is no provider call (503).
- A 24-hour cache keyed by a SHA-256 of the user id, model, normalized question, and hashes of the summary, history and supplied source ids (`src/lib/ai/cache.ts`). Cache hits are free and don't count against caps.
- A best-effort in-memory burst limit of 5 requests per 60 s per user per server instance.
- Every refusal falls back to the rule-based coach (`src/lib/coach/fallback.ts`), which needs no network.
- `src/lib/ai/handler.ts` takes all dependencies as parameters, so each status path is unit-tested.

## Alternatives considered

- **Vendor SDKs.** Less code per provider, but a dependency per vendor and SDK-specific error handling.
- **Provider-side spending limits only.** Necessary as a backstop but coarse, and they give no per-user fairness.
- **An atomic SQL reservation for spend.** More correct under concurrency; deferred (see consequences).

## Consequences

- Spend is bounded by the app's estimates and, as a hard backstop, by the provider-side limit the deployer must set ([../DEPLOYMENT.md](../DEPLOYMENT.md)).
- The budget check is not atomic, so concurrent requests can overshoot slightly, and the burst limit is per instance on serverless.
- Expired `ai_cache` rows are not purged automatically.
- AI is not configured on the live demo; none of this has run against a real provider in production.
