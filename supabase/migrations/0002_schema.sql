-- Domain schema. Mirrors the ERD in
-- docs/plans/2026-04-19-001-feat-dog-walker-platform-plan.md §Domain ERD.
--
-- Naming conventions:
--   * UUID primary keys (`id uuid default gen_random_uuid()`).
--   * `created_at` + `updated_at` timestamptz on every mutable row.
--   * Enum-like status fields use text + CHECK constraints (easier to evolve than Postgres enums).
--   * All user-scoped tables carry `household_id uuid` for RLS.

-- ---------------------------------------------------------------------------
-- Service types (the menu)
-- ---------------------------------------------------------------------------
create table public.service_types (
  id                uuid primary key default gen_random_uuid(),
  name              text not null,
  duration_minutes  integer not null check (duration_minutes > 0),
  default_price_cents integer not null check (default_price_cents >= 0),
  cal_event_type_id text,                              -- sync ref to Cal.diy
  description       text,
  active            boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create trigger service_types_set_updated_at before update on public.service_types
  for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- Households
-- ---------------------------------------------------------------------------
create table public.households (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  address       text,
  lat           double precision,
  lng           double precision,
  access_notes  text,
  vet_name      text,
  vet_phone     text,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger households_set_updated_at before update on public.households
  for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- Humans (people inside a household; one or more may be linked to auth.users)
-- ---------------------------------------------------------------------------
create table public.humans (
  id                          uuid primary key default gen_random_uuid(),
  household_id                uuid not null references public.households(id) on delete cascade,
  auth_user_id                uuid unique,            -- references auth.users(id), nullable pre-signup
  name                        text not null,
  email                       citext,
  phone                       text,
  is_primary_billing_contact  boolean not null default false,
  invoice_ninja_client_id     text,                    -- HASHED id from Invoice Ninja; not an integer
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);
create unique index humans_household_email_idx
  on public.humans(household_id, email) where email is not null;
create index humans_auth_user_idx on public.humans(auth_user_id) where auth_user_id is not null;
create trigger humans_set_updated_at before update on public.humans
  for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- Pets
-- ---------------------------------------------------------------------------
create table public.pets (
  id                 uuid primary key default gen_random_uuid(),
  household_id       uuid not null references public.households(id) on delete cascade,
  name               text not null,
  photo_url          text,
  species            text not null default 'dog' check (species in ('dog', 'cat', 'other')),
  breed              text,
  weight_lbs         numeric(5, 2),
  birth_date         date,
  sex                text check (sex in ('male', 'female', 'unknown')),
  temperament_notes  text,
  medical_notes      text,
  walk_preferences   text,
  active             boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index pets_household_idx on public.pets(household_id);
create trigger pets_set_updated_at before update on public.pets
  for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- Standing orders (the "subscription")
-- ---------------------------------------------------------------------------
create table public.standing_orders (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null references public.households(id) on delete cascade,
  service_type_id uuid not null references public.service_types(id),
  recurrence      jsonb not null,                     -- { days: ['mon','wed','fri'], time: '11:00' }
  start_date      date not null,
  end_date        date,
  price_cents     integer not null check (price_cents >= 0),
  status          text not null default 'active' check (status in ('active', 'paused', 'cancelled')),
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index standing_orders_household_idx on public.standing_orders(household_id);
create trigger standing_orders_set_updated_at before update on public.standing_orders
  for each row execute function app.set_updated_at();

-- Join table: which pets are on a standing order (many-to-many).
create table public.standing_order_pets (
  standing_order_id uuid not null references public.standing_orders(id) on delete cascade,
  pet_id            uuid not null references public.pets(id) on delete cascade,
  primary key (standing_order_id, pet_id)
);

-- Exceptions (skip/reschedule against a standing order).
create table public.standing_order_exceptions (
  id                 uuid primary key default gen_random_uuid(),
  standing_order_id  uuid not null references public.standing_orders(id) on delete cascade,
  exception_date     date not null,
  type               text not null check (type in ('skip', 'reschedule')),
  new_datetime       timestamptz,
  reason             text,
  created_at         timestamptz not null default now(),
  unique (standing_order_id, exception_date)
);

-- ---------------------------------------------------------------------------
-- Billing cycles (weekly in-arrears)
-- ---------------------------------------------------------------------------
create table public.billing_cycles (
  id                       uuid primary key default gen_random_uuid(),
  household_id             uuid not null references public.households(id) on delete cascade,
  period_start             date not null,
  period_end               date not null,
  invoice_ninja_invoice_id text,                      -- HASHED id
  status                   text not null default 'draft'
    check (status in ('draft', 'sent', 'overdue', 'paid', 'void')),
  total_cents              integer not null default 0 check (total_cents >= 0),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  sent_at                  timestamptz,
  paid_at                  timestamptz,
  -- Load-bearing constraint: prevents double-billing when the Sunday cron retries.
  constraint billing_cycles_household_period_key unique (household_id, period_start)
);
create index billing_cycles_household_idx on public.billing_cycles(household_id);
create trigger billing_cycles_set_updated_at before update on public.billing_cycles
  for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- Walks (concrete instances of a service)
-- ---------------------------------------------------------------------------
create table public.walks (
  id                 uuid primary key default gen_random_uuid(),
  household_id       uuid not null references public.households(id) on delete cascade,
  standing_order_id  uuid references public.standing_orders(id) on delete set null,
  service_type_id    uuid not null references public.service_types(id),
  billing_cycle_id   uuid references public.billing_cycles(id) on delete set null,
  scheduled_at       timestamptz not null,
  duration_minutes   integer not null check (duration_minutes > 0),
  status             text not null default 'scheduled'
    check (status in ('scheduled', 'en_route', 'in_progress', 'completed', 'cancelled', 'no_show', 'abandoned')),
  started_at         timestamptz,
  ended_at           timestamptz,
  cal_booking_id     text,                            -- uid from Cal.com
  price_cents        integer not null check (price_cents >= 0),
  synced_at          timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  -- Prevent accidental duplication from the standing-order materialization cron:
  constraint walks_standing_order_scheduled_key unique (standing_order_id, scheduled_at)
);
create index walks_household_idx on public.walks(household_id);
create index walks_scheduled_at_idx on public.walks(scheduled_at);
create index walks_status_idx on public.walks(status) where status in ('scheduled', 'en_route', 'in_progress');
create index walks_billing_cycle_idx on public.walks(billing_cycle_id) where billing_cycle_id is not null;
create trigger walks_set_updated_at before update on public.walks
  for each row execute function app.set_updated_at();

-- Walk ↔ Pet (a walk may involve multiple pets in the same household)
create table public.walk_pets (
  walk_id uuid not null references public.walks(id) on delete cascade,
  pet_id  uuid not null references public.pets(id) on delete cascade,
  primary key (walk_id, pet_id)
);

-- ---------------------------------------------------------------------------
-- Visit reports (1:1 with completed walks)
-- ---------------------------------------------------------------------------
create table public.visit_reports (
  id                 uuid primary key default gen_random_uuid(),
  walk_id            uuid not null unique references public.walks(id) on delete cascade,
  photo_urls         text[] not null default '{}',
  route_polyline     text,                             -- encoded polyline6
  flags              jsonb not null default '{}'::jsonb,
  note               text,
  submitted_at       timestamptz not null default now(),
  read_by_owner_at   timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index visit_reports_walk_idx on public.visit_reports(walk_id);
create trigger visit_reports_set_updated_at before update on public.visit_reports
  for each row execute function app.set_updated_at();

-- ---------------------------------------------------------------------------
-- Push subscriptions
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null,                         -- references auth.users(id)
  endpoint     text not null unique,
  p256dh       text not null,
  auth         text not null,
  user_agent   text,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions(auth_user_id);
