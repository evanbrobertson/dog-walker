-- Verifies household RLS:
--   * An owner can read THEIR household only.
--   * An owner cannot read another household.
--   * A walker can read all households.
--   * Anon cannot read any household.
begin;

select plan(6);
\i helpers.sql

-- Setup: two households, two owner user ids, one walker user id.
insert into public.households (id, name)
values ('11111111-0000-0000-0000-000000000001', 'H1'),
       ('22222222-0000-0000-0000-000000000002', 'H2')
on conflict (id) do nothing;

-- Act: authenticate as owner of H1 and check visibility.
select tests.authenticate_as(
  '00000000-0000-0000-0000-0000000000a1'::uuid,
  '11111111-0000-0000-0000-000000000001'::uuid,
  'owner'
);

select ok(
  (select count(*) from public.households where id = '11111111-0000-0000-0000-000000000001') = 1,
  'owner of H1 can see H1'
);

select ok(
  (select count(*) from public.households where id = '22222222-0000-0000-0000-000000000002') = 0,
  'owner of H1 cannot see H2'
);

select ok(
  (select count(*) from public.households) = 1,
  'owner of H1 sees exactly 1 household (no cross-tenant leakage)'
);

-- Walker sees all.
select tests.authenticate_as(
  '00000000-0000-0000-0000-0000000000ff'::uuid,
  null,
  'walker'
);
select ok(
  (select count(*) from public.households) >= 2,
  'walker sees every household'
);

-- Anon has no grants at all on households — deny by lack-of-grant, not RLS filter.
select tests.clear_auth();
set local role anon;
select throws_ok(
  $q$ select count(*) from public.households $q$,
  '42501',
  null,
  'anon is denied by missing grants (defense in depth: below RLS, deny by ACL)'
);

reset role;
select ok(
  (select count(*) from public.households) >= 2,
  'postgres superuser can see all rows (sanity check)'
);

select * from finish();
rollback;
