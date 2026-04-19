-- Seed data for local development. Idempotent — safe to re-run.
-- Invoke via: pnpm db:seed

begin;

-- ---------------------------------------------------------------------------
-- Operator (walker) allowlist
-- ---------------------------------------------------------------------------
insert into app.walker_emails (email) values ('evanr@fdm4.com')
  on conflict (email) do nothing;

-- ---------------------------------------------------------------------------
-- Service menu
-- ---------------------------------------------------------------------------
insert into public.service_types (id, name, duration_minutes, default_price_cents, description)
values
  ('11111111-1111-1111-1111-111111111111', '30-minute walk', 30, 2500, 'A brisk half-hour around the block.'),
  ('22222222-2222-2222-2222-222222222222', '60-minute walk', 60, 4500, 'A long adventure walk — great for energetic dogs.'),
  ('33333333-3333-3333-3333-333333333333', 'Puppy visit', 20, 2000, 'Short visit for puppies and senior dogs.')
on conflict (id) do update
  set name = excluded.name,
      duration_minutes = excluded.duration_minutes,
      default_price_cents = excluded.default_price_cents,
      description = excluded.description;

-- ---------------------------------------------------------------------------
-- Sample households / pets / humans for dev
-- ---------------------------------------------------------------------------
insert into public.households (id, name, address, access_notes) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'The Henderson Family',
    '123 Maple St, Toronto', 'Lockbox by back door, code 4412'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Kim Household',
    '45 Ossington Ave, Toronto', 'Buzzer 403 · rear entrance'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'Rivera & Chen',
    '789 Bloor W, Toronto', 'Key left with neighbour at #791 when out of town')
on conflict (id) do nothing;

insert into public.humans (id, household_id, name, email, phone, is_primary_billing_contact) values
  ('11111111-2222-3333-4444-555555555551', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'Jane Henderson', 'jane@example.com', '+14165551001', true),
  ('11111111-2222-3333-4444-555555555552', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    'Soo-jin Kim', 'sj@example.com', '+14165551002', true),
  ('11111111-2222-3333-4444-555555555553', 'cccccccc-cccc-cccc-cccc-cccccccccccc',
    'Diego Rivera', 'diego@example.com', '+14165551003', true)
on conflict (id) do nothing;

insert into public.pets (id, household_id, name, breed, weight_lbs, sex, temperament_notes, active) values
  ('dddddddd-1111-1111-1111-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'Biscuit', 'Golden Retriever', 68, 'male', 'Friendly, loves squirrels', true),
  ('dddddddd-1111-1111-1111-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'Rex', 'Shiba Inu', 22, 'male', 'Skittish around strangers', true),
  ('dddddddd-2222-2222-2222-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    'Mochi', 'Toy Poodle', 9, 'female', 'Hates other dogs', true),
  ('dddddddd-3333-3333-3333-000000000004', 'cccccccc-cccc-cccc-cccc-cccccccccccc',
    'Pepper', 'Mixed breed', 35, 'female', 'Meds at 2pm — 1 tablet w/ food', true)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Standing orders (one per household)
-- ---------------------------------------------------------------------------
insert into public.standing_orders (id, household_id, service_type_id, recurrence, start_date, price_cents, status)
values
  ('eeeeeeee-0001-0001-0001-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '22222222-2222-2222-2222-222222222222',
    '{"days":["mon","wed","fri"],"time":"11:00"}'::jsonb, '2026-04-01', 4500, 'active'),
  ('eeeeeeee-0002-0002-0002-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    '11111111-1111-1111-1111-111111111111',
    '{"days":["tue","thu"],"time":"14:00"}'::jsonb, '2026-04-01', 2500, 'active')
on conflict (id) do nothing;

insert into public.standing_order_pets (standing_order_id, pet_id) values
  ('eeeeeeee-0001-0001-0001-000000000001', 'dddddddd-1111-1111-1111-000000000001'),
  ('eeeeeeee-0001-0001-0001-000000000001', 'dddddddd-1111-1111-1111-000000000002'),
  ('eeeeeeee-0002-0002-0002-000000000002', 'dddddddd-2222-2222-2222-000000000003')
on conflict do nothing;

commit;
