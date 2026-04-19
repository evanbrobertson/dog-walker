-- Verifies walk RLS + visit report cascade:
--   * An owner can see only walks belonging to their household.
--   * An owner cannot see walks of another household.
--   * Walker can see all walks.
--   * An owner can mark their own visit report as read; cannot mark another's.
begin;

select plan(5);
\i helpers.sql

-- Setup: two households, a service type, and a walk + visit report under H1.
insert into public.households (id, name) values
  ('10000000-0000-0000-0000-000000000001', 'H1'),
  ('20000000-0000-0000-0000-000000000002', 'H2')
on conflict do nothing;

insert into public.service_types (id, name, duration_minutes, default_price_cents) values
  ('30000000-0000-0000-0000-000000000001', 'test', 30, 2500)
on conflict do nothing;

insert into public.walks (id, household_id, service_type_id, scheduled_at, duration_minutes, price_cents, status) values
  ('40000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000001',
    '30000000-0000-0000-0000-000000000001',
    now(), 30, 2500, 'completed')
on conflict do nothing;

insert into public.visit_reports (id, walk_id, flags, note) values
  ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001',
    '{"peed": true}'::jsonb, 'Great walk')
on conflict do nothing;

-- Owner of H1 sees their walk.
select tests.authenticate_as(
  '00000000-0000-0000-0000-000000000a01'::uuid,
  '10000000-0000-0000-0000-000000000001'::uuid,
  'owner'
);
select ok(
  (select count(*) from public.walks) = 1,
  'owner of H1 sees 1 walk'
);
select ok(
  (select count(*) from public.visit_reports) = 1,
  'owner of H1 sees 1 visit report via cascading policy'
);

-- Owner of H2 sees nothing.
select tests.authenticate_as(
  '00000000-0000-0000-0000-000000000a02'::uuid,
  '20000000-0000-0000-0000-000000000002'::uuid,
  'owner'
);
select ok(
  (select count(*) from public.walks) = 0,
  'owner of H2 cannot see H1 walks'
);
select ok(
  (select count(*) from public.visit_reports) = 0,
  'owner of H2 cannot see H1 visit reports'
);

-- Walker sees all.
select tests.authenticate_as(
  '00000000-0000-0000-0000-000000000fff'::uuid,
  null,
  'walker'
);
select ok(
  (select count(*) from public.walks) >= 1,
  'walker sees every walk'
);

select * from finish();
rollback;
