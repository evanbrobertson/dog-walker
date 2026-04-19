-- Auth hook function used by Supabase GoTrue's `custom_access_token_hook`.
-- Populates `household_id` and `role` custom claims in the JWT so RLS policies can
-- read them via `auth.jwt() ->> 'household_id'` without subselects per-row.
--
-- Enable in Supabase: Auth → Hooks → "Custom Access Token" → app.custom_access_token_hook
-- When running directly against Postgres (self-host), configure via GOTRUE_HOOK_* env.
--
-- The `walker` role is granted to humans linked to an auth.users row whose email
-- appears in app.walker_emails. For a solo operator, this is a one-row table.

create table if not exists app.walker_emails (
  email      citext primary key,
  added_at   timestamptz not null default now()
);
comment on table app.walker_emails is
  'Email allowlist for the walker/admin role. Solo operator = one row. Modifying requires the service role.';

create or replace function app.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, app
as $$
declare
  v_user_id uuid := (event #>> '{user_id}')::uuid;
  v_email   citext;
  v_role    text := 'owner';
  v_household_id uuid;
  v_claims  jsonb;
begin
  v_claims := coalesce(event -> 'claims', '{}'::jsonb);

  -- Look up email from auth.users (the function is security-definer so it can read this).
  select u.email::citext into v_email from auth.users u where u.id = v_user_id;

  if v_email is not null and exists (select 1 from app.walker_emails where email = v_email) then
    v_role := 'walker';
  end if;

  -- For owners, resolve their household via humans.auth_user_id.
  if v_role = 'owner' then
    select h.household_id into v_household_id
    from public.humans h
    where h.auth_user_id = v_user_id
    limit 1;
  end if;

  v_claims := jsonb_set(v_claims, '{user_role}', to_jsonb(v_role), true);
  if v_household_id is not null then
    v_claims := jsonb_set(v_claims, '{household_id}', to_jsonb(v_household_id::text), true);
  end if;

  return jsonb_set(event, '{claims}', v_claims, true);
end;
$$;

-- Convenience accessors for policies.
create or replace function app.current_role() returns text
  language sql stable as $$ select coalesce(auth.jwt() ->> 'user_role', 'owner')::text $$;
create or replace function app.current_household_id() returns uuid
  language sql stable as $$
    select nullif(auth.jwt() ->> 'household_id', '')::uuid
$$;
create or replace function app.is_walker() returns boolean
  language sql stable as $$ select app.current_role() = 'walker' $$;
