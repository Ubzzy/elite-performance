-- =============================================================================
-- TEST STUB — THIS IS NOT SUPABASE.
--
-- A minimal stand-in for the platform objects that Supabase provides, so the
-- real migrations in supabase/migrations/ run unmodified on vanilla
-- PostgreSQL and their row-level security can be tested locally and in CI.
--
-- It recreates only what the migrations and tests touch:
--   * roles anon / authenticated / service_role (service_role BYPASSRLS)
--   * auth.users, auth.uid(), auth.role(), auth.jwt()
--   * storage.buckets, storage.objects (RLS enabled), storage.foldername()
--   * current Supabase privileges on schema public (no automatic table grants)
--
-- It does NOT emulate GoTrue, PostgREST, the Storage API server, JWT
-- signature verification or Supabase's internal triggers. Never run this file
-- against a real Supabase project.
--
-- Idempotent: safe to apply more than once to the same database.
-- =============================================================================

-- Roles ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end;
$$;

-- auth schema ----------------------------------------------------------------
create schema if not exists auth;

create table if not exists auth.users (
  id                 uuid primary key default gen_random_uuid(),
  email              text,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at         timestamptz not null default now()
);

-- Same shape as Supabase: read the caller from the PostgREST request settings,
-- either the legacy per-claim GUC or the JSON claims GUC.
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

create or replace function auth.role()
returns text
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
  )::text
$$;

create or replace function auth.jwt()
returns jsonb
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb
$$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid(), auth.role(), auth.jwt() to anon, authenticated, service_role;
grant all on auth.users to service_role;

-- storage schema -------------------------------------------------------------
create schema if not exists storage;

create table if not exists storage.buckets (
  id                 text primary key,
  name               text not null unique,
  owner              uuid,
  public             boolean not null default false,
  file_size_limit    bigint,
  allowed_mime_types text[],
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table if not exists storage.objects (
  id         uuid primary key default gen_random_uuid(),
  bucket_id  text references storage.buckets (id),
  name       text,
  owner      uuid,
  metadata   jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket_id, name)
);

alter table storage.objects enable row level security;
alter table storage.buckets enable row level security;

-- Supabase's implementation: all path segments except the file name.
create or replace function storage.foldername(name text)
returns text[]
language plpgsql
immutable
as $$
declare
  _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[1:array_length(_parts, 1) - 1];
end;
$$;

grant usage on schema storage to anon, authenticated, service_role;
grant all on storage.objects, storage.buckets to anon, authenticated, service_role;
grant execute on function storage.foldername(text) to anon, authenticated, service_role;

-- public schema privileges ----------------------------------------------------
-- Current Supabase behaviour: new tables in `public` get NO automatic grants
-- (the "tables not exposed automatically" change, default for new projects
-- since mid-2026 and for all projects' new tables since 2026-10-30), so the
-- migrations must grant what the app needs. The stub mirrors that, which
-- makes the RLS tests fail if a migration forgets a grant.
-- Postgres itself still grants EXECUTE on new functions to PUBLIC; the
-- migrations revoke that explicitly.
grant usage on schema public to anon, authenticated, service_role;
