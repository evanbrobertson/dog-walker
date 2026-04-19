-- Enable extensions used by the app schema, RLS helpers, and pgTAP tests.
create extension if not exists "uuid-ossp";
create extension if not exists pgcrypto;
create extension if not exists citext;
-- pgTAP is only loaded when running tests; guard so prod migrations don't require it.
do $$ begin
  if current_setting('app.load_pgtap', true) = 'on' then
    create extension if not exists pgtap;
  end if;
end $$;

-- Roles: Supabase ships `anon`, `authenticated`, `service_role`. Create them as no-ops
-- if they don't exist so RLS migrations can GRANT without error in Postgres-only dev.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end $$;

-- Schemas: `public` holds domain tables; `app` holds internal infra (outbox, helpers).
create schema if not exists app;

-- Stub `auth` schema + users table. When Supabase GoTrue is running it manages this
-- schema; when we're in Postgres-only dev mode, we still need the schema for FK targets
-- and RLS helper functions. GoTrue's own migrations are compatible with this stub.
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email citext unique,
  created_at timestamptz not null default now()
);

-- `auth.uid()` + `auth.jwt()`: Supabase provides these; emulate for Postgres-only dev so
-- our policies and test helpers can call them without a GoTrue JWT context.
create or replace function auth.uid() returns uuid
  language sql stable as $$
    select nullif(
      coalesce(
        current_setting('request.jwt.claim.sub', true),
        (current_setting('request.jwt.claims', true)::jsonb ->> 'sub')
      ), ''
    )::uuid
$$;
create or replace function auth.jwt() returns jsonb
  language sql stable as $$
    select coalesce(
      nullif(current_setting('request.jwt.claims', true), '')::jsonb,
      '{}'::jsonb
    )
$$;

-- Expose the auth helpers to anon + authenticated so RLS policies can resolve them.
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid(), auth.jwt() to anon, authenticated;

-- Helper: trigger function that stamps `updated_at`. Reused by every table with that column.
create or replace function app.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
