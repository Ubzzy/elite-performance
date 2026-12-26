# 0001. Client-side DataStore with demo and Supabase adapters

- Status: Accepted
- Date: 2026-12-26

## Context

The app has to work in two very different situations: a reviewer opening a demo with no account and no backend, and a signed-in user whose data lives in Supabase. Writing every screen twice, or branching on the mode inside components, would make the UI hard to change and easy to break. The app also had to build as static pages so the demo can be served from a CDN with no server work.

## Decision

All persistence goes through one TypeScript interface, `DataStore` (`src/lib/data/store.ts`). UI components never call Supabase directly. There are two adapters:

- `LocalDataStore` (`src/lib/data/local-store.ts`) keeps one JSON document in `localStorage` (`ep-demo-v1`) and mirrors the database rules (upserts by id or natural key, one active program, session delete cascades to sets, sets need an existing session).
- `SupabaseDataStore` (`src/lib/data/supabase-store.ts`) sends every query with the signed-in user's token, so row-level security decides what is visible ([0002](0002-rls-authorization-boundary.md)).

`DataStoreProvider` (`src/lib/data/provider.tsx`) picks the adapter in an effect after hydration; a real Supabase session always wins over the demo flag. `/app/*` pages are client components that load data in the browser.

## Alternatives considered

- **Server components fetching from Supabase.** Server-rendered personal data and no loading skeletons, but the demo would need a server-side fake backend and every page would become dynamic.
- **A custom API layer** between the browser and Postgres. More code to secure and test, with no gain while RLS already enforces ownership.
- **Demo mode against a shared Supabase project.** Needs infrastructure, shared data and abuse protection.

## Consequences

- The demo costs nothing to host and needs no environment variables; the deployed demo runs this way.
- The UI behaves the same in both modes, and both adapters are unit-tested (`local-store.test.ts`, `supabase-store.test.ts` with a fake client).
- Every page needs loading, empty and error states, and first paint shows skeletons.
- New persistence features must be added to the interface and both adapters.
- Demo data lives in one browser and is lost when site data is cleared.
