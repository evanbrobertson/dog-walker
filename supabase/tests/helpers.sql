-- Re-usable test helpers. Sourced from every test file.
create schema if not exists tests;
grant usage on schema tests to anon, authenticated, public;

-- Impersonate a given auth user for RLS testing. Mimics Supabase's `tests.authenticate_as`
-- pattern from basejump-supabase_test_helpers but trimmed for our needs.
create or replace function tests.authenticate_as(
  p_user_id uuid,
  p_household_id uuid default null,
  p_role text default 'owner'
) returns void
language plpgsql
as $$
declare
  v_claims jsonb;
begin
  v_claims := jsonb_build_object(
    'sub', p_user_id::text,
    'role', 'authenticated',
    'user_role', p_role,
    'household_id', coalesce(p_household_id::text, null)
  );

  perform set_config('request.jwt.claims', v_claims::text, true);
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

create or replace function tests.clear_auth() returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('role', 'postgres', true);
end;
$$;

grant execute on function tests.authenticate_as(uuid, uuid, text),
                         tests.clear_auth()
  to anon, authenticated, public;
