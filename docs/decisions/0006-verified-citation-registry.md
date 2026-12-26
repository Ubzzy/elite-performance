# 0006. Coach citations restricted to a verified registry

- Status: Accepted
- Date: 2026-12-26

## Context

A fitness coach that cites research has to be trustworthy about it. Language models can invent references, mis-attribute findings or write plausible-looking links. Showing such output with citation styling would make it look more authoritative than it is.

## Decision

- A hand-checked registry of sources lives in `src/lib/research/sources.ts` (28 sources across 16 topics on 2026-12-26), with short evidence notes per topic in `src/lib/research/evidence.ts`. `docs/RESEARCH_SOURCES.md` is generated from them by `scripts/build-research-doc.mjs` (`--check` fails if the doc is stale).
- For each question the server picks up to 5 evidence notes with a deterministic keyword matcher (`src/lib/coach/retrieve.ts`), builds the evidence block from the registry (never from the request) and tells the model to cite only with `[src:<id>]` markers.
- Every reply, fresh or cached, goes through `validateCitations` (`src/lib/ai/citations.ts`): markers survive only if the id is in the registry **and** was supplied for this question; Markdown links keep their text and lose the URL; bare URLs and bare domains are removed; a short note tells the user when something was removed. Titles and URLs in the citation list always come from the registry.
- Stored conversations are re-normalized on load (`normalizeCitations`), and the rule-based coach cites the same registry.

## Alternatives considered

- **Let the model cite freely and show links.** Unverifiable and potentially fabricated.
- **Web search or embeddings at request time.** More coverage, but non-deterministic, harder to test and impossible to verify by hand.
- **No citations.** Simpler, but hides which statements rest on evidence.

## Consequences

- A user never sees a link that wasn't checked by hand, and a model cannot cite a source that wasn't in its prompt.
- Coverage is limited to the registry's topics; questions outside them get answers without citations.
- The registry is a curated selection by the author, not a systematic review, and needs maintenance as evidence changes.
- Unit tests cover the stripping rules (`citations.test.ts`, `retrieve.test.ts`, `sources.test.ts`).
