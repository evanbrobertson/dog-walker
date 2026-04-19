-- Verifies load-bearing UNIQUE constraints from the plan:
--   * UNIQUE (household_id, period_start) on billing_cycles — prevents double-invoicing.
--   * UNIQUE (standing_order_id, scheduled_at) on walks — prevents materialization duplicates.
--   * UNIQUE (provider, provider_event_id) on webhook_events — webhook retry safety.
begin;

select plan(3);

-- 1. Double-billing protection.
insert into public.households (id, name)
values ('60000000-0000-0000-0000-000000000001', 'CFC Test Household');

insert into public.billing_cycles (household_id, period_start, period_end)
values ('60000000-0000-0000-0000-000000000001', '2026-04-13', '2026-04-19');

select throws_ok(
  $$ insert into public.billing_cycles (household_id, period_start, period_end)
       values ('60000000-0000-0000-0000-000000000001', '2026-04-13', '2026-04-19') $$,
  '23505',
  null,
  'duplicate billing cycle for same household+period_start raises unique_violation'
);

-- 2. Standing-order materialization protection.
insert into public.service_types (id, name, duration_minutes, default_price_cents)
values ('70000000-0000-0000-0000-000000000001', 'test', 30, 2500)
on conflict do nothing;

insert into public.standing_orders (id, household_id, service_type_id, recurrence, start_date, price_cents)
values ('80000000-0000-0000-0000-000000000001',
        '60000000-0000-0000-0000-000000000001',
        '70000000-0000-0000-0000-000000000001',
        '{"days":["mon"],"time":"11:00"}'::jsonb,
        '2026-04-01', 2500);

insert into public.walks (household_id, standing_order_id, service_type_id, scheduled_at, duration_minutes, price_cents)
values ('60000000-0000-0000-0000-000000000001',
        '80000000-0000-0000-0000-000000000001',
        '70000000-0000-0000-0000-000000000001',
        '2026-04-20 11:00:00+00', 30, 2500);

select throws_ok(
  $$ insert into public.walks (household_id, standing_order_id, service_type_id, scheduled_at, duration_minutes, price_cents)
       values ('60000000-0000-0000-0000-000000000001',
               '80000000-0000-0000-0000-000000000001',
               '70000000-0000-0000-0000-000000000001',
               '2026-04-20 11:00:00+00', 30, 2500) $$,
  '23505',
  null,
  'duplicate (standing_order_id, scheduled_at) walk raises unique_violation'
);

-- 3. Webhook deduplication.
insert into app.webhook_events (provider, provider_event_id, event_type, payload, signature_valid)
values ('cal', 'evt_abc123', 'BOOKING_CREATED', '{"x":1}'::jsonb, true);

select throws_ok(
  $$ insert into app.webhook_events (provider, provider_event_id, event_type, payload, signature_valid)
       values ('cal', 'evt_abc123', 'BOOKING_CREATED', '{"x":1}'::jsonb, true) $$,
  '23505',
  null,
  'duplicate webhook (provider, provider_event_id) raises unique_violation'
);

select * from finish();
rollback;
