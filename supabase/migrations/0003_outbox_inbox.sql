-- Outbox / Inbox tables implementing the transactional outbox pattern for keeping
-- Cal.diy and Invoice Ninja in sync with our domain state.
--
-- Outbox:  we write here in the same transaction as domain changes; a drain worker
--          ships each event to the correct external API and marks it delivered.
-- Inbox:   webhooks from Cal/IN land here deduplicated; an async processor applies them.
--
-- See plan §System-Wide Impact (Error & Failure Propagation) for retry policy.

create table app.outbox_events (
  id              uuid primary key default gen_random_uuid(),
  aggregate_type  text not null,                      -- 'household' | 'walk' | 'billing_cycle' | ...
  aggregate_id    uuid not null,
  op              text not null,                      -- 'cal_booking_create' | 'invoice_create' | ...
  payload         jsonb not null,
  attempts        integer not null default 0,
  last_error      text,
  available_at    timestamptz not null default now(), -- worker skips rows where available_at > now()
  delivered_at    timestamptz,
  created_at      timestamptz not null default now()
);
create index outbox_events_pending_idx on app.outbox_events(available_at)
  where delivered_at is null;
create index outbox_events_aggregate_idx on app.outbox_events(aggregate_type, aggregate_id);

create table app.outbox_dead (
  like app.outbox_events including all
);

create table app.webhook_events (
  id                 uuid primary key default gen_random_uuid(),
  provider           text not null check (provider in ('cal', 'invoice_ninja')),
  provider_event_id  text not null,
  event_type         text not null,
  payload            jsonb not null,
  signature_valid    boolean not null,
  received_at        timestamptz not null default now(),
  processed_at       timestamptz,
  processing_error   text,
  -- Deduplication key: a provider retrying the same event should be a no-op.
  constraint webhook_events_provider_event_key unique (provider, provider_event_id)
);
create index webhook_events_pending_idx on app.webhook_events(received_at)
  where processed_at is null;

-- Helper: append to outbox in a txn. Used from triggers and app code alike.
create or replace function app.enqueue_outbox(
  p_aggregate_type text,
  p_aggregate_id   uuid,
  p_op             text,
  p_payload        jsonb
) returns uuid
language plpgsql
as $$
declare
  v_id uuid;
begin
  insert into app.outbox_events (aggregate_type, aggregate_id, op, payload)
  values (p_aggregate_type, p_aggregate_id, p_op, p_payload)
  returning id into v_id;
  return v_id;
end;
$$;
