-- Verifies the billing-cycle + walk-attachment flow:
--   * A second INSERT with the same (household_id, period_start) is a no-op
--     (the UNIQUE constraint, not a runtime check).
--   * A walk becomes "billed" by setting billing_cycle_id; reading back shows
--     sum(price_cents) match the cycle total.
begin;

select plan(4);

-- Setup
insert into public.households (id, name) values
  ('a0000000-0000-0000-0000-000000000001', 'Billing Test')
on conflict do nothing;

insert into public.service_types (id, name, duration_minutes, default_price_cents) values
  ('b0000000-0000-0000-0000-000000000001', 'Billing Test Walk', 30, 2500)
on conflict do nothing;

-- 1. First cycle creation succeeds.
insert into public.billing_cycles (id, household_id, period_start, period_end, total_cents)
values ('c0000000-0000-0000-0000-000000000001',
        'a0000000-0000-0000-0000-000000000001',
        '2026-04-13', '2026-04-19', 5000);

select ok(
  (select count(*) from public.billing_cycles
    where household_id = 'a0000000-0000-0000-0000-000000000001'
      and period_start = '2026-04-13') = 1,
  'billing cycle for household+period created'
);

-- 2. ON CONFLICT DO NOTHING leaves the first row untouched.
insert into public.billing_cycles (household_id, period_start, period_end, total_cents)
values ('a0000000-0000-0000-0000-000000000001', '2026-04-13', '2026-04-19', 9999)
on conflict (household_id, period_start) do nothing;

select ok(
  (select total_cents from public.billing_cycles
    where household_id = 'a0000000-0000-0000-0000-000000000001'
      and period_start = '2026-04-13') = 5000,
  'conflict-do-nothing preserves the original total (no accidental update)'
);

-- 3. Walks attach to a cycle by foreign key; sum matches.
insert into public.walks (id, household_id, service_type_id, scheduled_at, duration_minutes, price_cents, status, billing_cycle_id)
values
  ('d0000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000001',
    'b0000000-0000-0000-0000-000000000001',
    '2026-04-15 11:00:00+00', 30, 2500, 'completed',
    'c0000000-0000-0000-0000-000000000001'),
  ('d0000000-0000-0000-0000-000000000002',
    'a0000000-0000-0000-0000-000000000001',
    'b0000000-0000-0000-0000-000000000001',
    '2026-04-17 11:00:00+00', 30, 2500, 'completed',
    'c0000000-0000-0000-0000-000000000001');

select is(
  (select sum(price_cents)::int from public.walks
    where billing_cycle_id = 'c0000000-0000-0000-0000-000000000001'),
  5000,
  'walks attached to cycle sum to cycle.total_cents'
);

-- 4. Standing-order materialization dedup: UNIQUE(standing_order_id, scheduled_at).
insert into public.standing_orders (id, household_id, service_type_id, recurrence, start_date, price_cents)
values ('e0000000-0000-0000-0000-000000000001',
        'a0000000-0000-0000-0000-000000000001',
        'b0000000-0000-0000-0000-000000000001',
        '{"days":["mon"],"time":"11:00"}'::jsonb,
        '2026-04-01', 2500);

insert into public.walks (household_id, standing_order_id, service_type_id, scheduled_at, duration_minutes, price_cents)
values ('a0000000-0000-0000-0000-000000000001',
        'e0000000-0000-0000-0000-000000000001',
        'b0000000-0000-0000-0000-000000000001',
        '2026-04-27 11:00:00+00', 30, 2500);

insert into public.walks (household_id, standing_order_id, service_type_id, scheduled_at, duration_minutes, price_cents)
values ('a0000000-0000-0000-0000-000000000001',
        'e0000000-0000-0000-0000-000000000001',
        'b0000000-0000-0000-0000-000000000001',
        '2026-04-27 11:00:00+00', 30, 2500)
on conflict (standing_order_id, scheduled_at) do nothing;

select ok(
  (select count(*) from public.walks
    where standing_order_id = 'e0000000-0000-0000-0000-000000000001'
      and scheduled_at = '2026-04-27 11:00:00+00') = 1,
  'materialization is idempotent via on-conflict-do-nothing'
);

select * from finish();
rollback;
