# 0003. Curated in-repo exercise library instead of runtime wger

- Status: Accepted
- Date: 2026-12-26

## Context

The plan generator needs exercises with fields that public exercise databases don't have in a consistent form: movement limitations to avoid, an ordered list of substitutes, a load increment for progression, primary and secondary muscles mapped to the app's 20 muscle groups. The open wger project was the obvious candidate. Its code is AGPL-licensed and its exercise data carries per-entry Creative Commons licences, so reusing it would bring attribution and share-alike obligations, and calling its API at runtime would add a network dependency to plan generation.

## Decision

Keep an original library in `src/lib/domain/training/exercises.ts`, written for this project: 78 exercises, each with name, primary and secondary muscles, equipment, movement pattern, kind, 2–4 cues, `avoidWith` limitations, ordered `substitutes`, `loadIncrementKg`, difficulty and 1–3 common mistakes. It is plain TypeScript data, imported by the generator and the UI. `exercises.test.ts` checks its integrity (ids, substitutes, muscles).

## Alternatives considered

- **wger API at runtime.** Network dependency, licence obligations, and data that would still need mapping and curation.
- **Import a wger snapshot.** Removes the network dependency but keeps the licence obligations and the mapping work.
- **A larger third-party dataset with media.** See [0009](0009-no-third-party-exercise-media.md).

## Consequences

- The generator is deterministic and works offline; the library is versioned with the code.
- Every entry carries exactly the fields the generator and the muscle map need.
- The library is small (78 exercises) and adding exercises is manual work.
- Technique text is the author's own writing and is not a substitute for in-person coaching; the UI says so.
