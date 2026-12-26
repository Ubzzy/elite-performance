# 0002. Row-level security as the authorization boundary; server routes only for AI

- Status: Accepted
- Date: 2026-12-26

## Context

With [0001](0001-client-side-datastore.md), the browser talks to Supabase (PostgREST and Storage) directly. Any check that lives only in the UI can be skipped by calling the API by hand, so authorization has to be enforced where the data is.

## Decision

- Row-level security is enabled on every table in `public`. Owner policies for select, insert, update and delete compare `(select auth.uid())` with `user_id` (`id` for `profiles`), and updates check both `using` and `with check` (`supabase/migrations/20261226000001_init.sql`).
- `anon` has no table privileges. Composite foreign keys such as `(session_id, user_id) → workout_sessions(id, user_id)` stop a row from pointing at another user's data, for every role.
- `ai_usage` is read-only for its owner; `ai_cache` is service-role only.
- Storage policies limit each user to their own top-level folder in the private `progress-photos` bucket (`20261226000002_storage.sql`).
- The only server code is the AI coach (`/api/coach`, `/api/coach/status`). It needs a server because it holds the provider key and the service-role key, and it writes the usage ledger users cannot write.
- The redirect in `AppShell` for signed-out visitors is navigation only, not a security control.

## Alternatives considered

- **API routes for all data access** with authorization in TypeScript. Duplicates what Postgres already does and adds a second place for mistakes.
- **Service-role access from the server for everything.** Bypasses RLS, so one missing filter would leak data.

## Consequences

- Authorization can be tested against real SQL ([0004](0004-rls-tests-on-vanilla-postgres.md)); `tests/db/rls.test.ts` covers isolation on every table.
- Every future table needs RLS enabled, owner policies and `revoke all … from anon`, because Supabase grants new `public` tables to `anon` by default.
- Business rules that must not be bypassed (for example AI caps) cannot live in the browser and go through the coach routes.
- The policies have been tested on vanilla PostgreSQL 16 with a stub, not yet on a hosted Supabase project.
