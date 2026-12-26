# 0004. Testing RLS on vanilla PostgreSQL with a Supabase platform stub

- Status: Accepted
- Date: 2026-12-26

## Context

Row-level security is the whole authorization model ([0002](0002-rls-authorization-boundary.md)), so it must be tested by running the real migrations, not by mocking queries. The tests also have to run in CI and on a laptop without a Supabase account or Docker.

## Decision

- `tests/db/supabase-stub.sql` recreates only what the migrations depend on: the `anon`, `authenticated` and `service_role` (`BYPASSRLS`) roles; a minimal `auth.users`; `auth.uid()`, `auth.role()` and `auth.jwt()` reading the same request settings PostgREST sets; `storage.buckets`, `storage.objects` and `storage.foldername()`; and Supabase-style default grants on `public`.
- `scripts/test-db.sh` applies the stub and every migration in filename order to a throwaway cluster (local) or to an empty `postgres:16` service (CI), and refuses URLs that look like a Supabase project.
- Each test query runs in a transaction that sets the JWT claims and `set local role authenticated`, as PostgREST does, and rolls back.

## Alternatives considered

- **`supabase start` (Docker).** Closer to production, but heavier and not available everywhere the tests run.
- **A shared hosted test project.** Needs credentials in CI and leaves state behind.
- **Unit tests with a mocked client only.** Cannot prove anything about policies, grants or foreign keys.

## Consequences

- `npm run test:db` ran 141 tests on 2026-12-26 (1 file, all passed, PostgreSQL 16) covering isolation on every table, `anon` lockout, check constraints, cascades, the AI tables, storage policies and account deletion.
- The stub is not Supabase: there is no PostgREST, GoTrue or Storage API, so HTTP behaviour, JWT signatures and the Storage server's size and MIME limits are not tested. A migration that depends on Supabase internals could pass here and fail on a hosted project. These limits are listed in `tests/db/README.md` and [../DATABASE.md](../DATABASE.md).
