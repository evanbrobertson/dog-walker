-- Row-level security.
--
-- Posture: default DENY everywhere. Revoke broad grants on public + app schemas, then
-- grant explicitly per-table to `anon` and `authenticated`. Every user-scoped table
-- has RLS enabled with policies keyed on the JWT claims populated by the auth hook.
--
-- Walkers (JWT.user_role = 'walker') have unrestricted access to every domain table.
-- Owners (default role) see only their household's data.
-- Anon is read-only on very few tables (public service menu).
--
-- Policy style: we use `auth.jwt() ->> 'household_id'` (claim-based) rather than
-- subselects into a memberships table. This is the performance path Supabase
-- recommends and it avoids per-row query amplification.

-- ---------------------------------------------------------------------------
-- Lock down grants
-- ---------------------------------------------------------------------------
revoke all on schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated;

revoke all on schema app from public, anon, authenticated;
-- app schema is server-only for writes, but RLS policies call helper functions from it.
-- Grant USAGE + EXECUTE on the specific helpers so policies can resolve `app.is_walker()`.
grant usage on schema app to authenticated, anon;
grant execute on function app.is_walker(), app.current_role(), app.current_household_id()
  to authenticated, anon;

-- Default privileges for future tables (if we forget one, it still denies).
alter default privileges in schema public revoke all on tables from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS on every table
-- ---------------------------------------------------------------------------
alter table public.service_types              enable row level security;
alter table public.households                 enable row level security;
alter table public.humans                     enable row level security;
alter table public.pets                       enable row level security;
alter table public.standing_orders            enable row level security;
alter table public.standing_order_pets        enable row level security;
alter table public.standing_order_exceptions  enable row level security;
alter table public.walks                      enable row level security;
alter table public.walk_pets                  enable row level security;
alter table public.visit_reports              enable row level security;
alter table public.billing_cycles             enable row level security;
alter table public.push_subscriptions         enable row level security;

-- Force-apply RLS even to the table owner (catches migrations that accidentally bypass).
alter table public.households              force row level security;
alter table public.humans                  force row level security;
alter table public.pets                    force row level security;
alter table public.walks                   force row level security;
alter table public.visit_reports           force row level security;
alter table public.billing_cycles          force row level security;
alter table public.standing_orders         force row level security;

-- ---------------------------------------------------------------------------
-- Grants per table
-- ---------------------------------------------------------------------------
-- Service types: readable by anon (powers the public menu), writable only by walkers.
grant select on public.service_types to anon, authenticated;
grant insert, update, delete on public.service_types to authenticated;

grant select, insert, update, delete on
  public.households, public.humans, public.pets,
  public.standing_orders, public.standing_order_pets, public.standing_order_exceptions,
  public.walks, public.walk_pets, public.visit_reports,
  public.billing_cycles, public.push_subscriptions
to authenticated;

-- ---------------------------------------------------------------------------
-- Walker "sees all" policies (apply to every user-scoped table)
-- ---------------------------------------------------------------------------
create policy walker_all_households     on public.households
  for all to authenticated using (app.is_walker()) with check (app.is_walker());
create policy walker_all_humans         on public.humans
  for all to authenticated using (app.is_walker()) with check (app.is_walker());
create policy walker_all_pets           on public.pets
  for all to authenticated using (app.is_walker()) with check (app.is_walker());
create policy walker_all_standing       on public.standing_orders
  for all to authenticated using (app.is_walker()) with check (app.is_walker());
create policy walker_all_standing_pets  on public.standing_order_pets
  for all to authenticated using (app.is_walker()) with check (app.is_walker());
create policy walker_all_standing_exc   on public.standing_order_exceptions
  for all to authenticated using (app.is_walker()) with check (app.is_walker());
create policy walker_all_walks          on public.walks
  for all to authenticated using (app.is_walker()) with check (app.is_walker());
create policy walker_all_walk_pets      on public.walk_pets
  for all to authenticated using (app.is_walker()) with check (app.is_walker());
create policy walker_all_reports        on public.visit_reports
  for all to authenticated using (app.is_walker()) with check (app.is_walker());
create policy walker_all_billing        on public.billing_cycles
  for all to authenticated using (app.is_walker()) with check (app.is_walker());
create policy walker_all_service_types  on public.service_types
  for all to authenticated using (app.is_walker()) with check (app.is_walker());

-- ---------------------------------------------------------------------------
-- Owner policies: scoped to their household via JWT claim.
-- ---------------------------------------------------------------------------
create policy owner_read_household on public.households
  for select to authenticated
  using (id = app.current_household_id());
create policy owner_update_household on public.households
  for update to authenticated
  using (id = app.current_household_id())
  with check (id = app.current_household_id());
-- Households are created by the booking API via service role; owners never INSERT.

create policy owner_rw_humans on public.humans
  for all to authenticated
  using (household_id = app.current_household_id())
  with check (household_id = app.current_household_id());

create policy owner_rw_pets on public.pets
  for all to authenticated
  using (household_id = app.current_household_id())
  with check (household_id = app.current_household_id());

create policy owner_rw_standing_orders on public.standing_orders
  for all to authenticated
  using (household_id = app.current_household_id())
  with check (household_id = app.current_household_id());

create policy owner_rw_standing_order_pets on public.standing_order_pets
  for all to authenticated
  using (exists (
    select 1 from public.standing_orders s
    where s.id = standing_order_id and s.household_id = app.current_household_id()
  ))
  with check (exists (
    select 1 from public.standing_orders s
    where s.id = standing_order_id and s.household_id = app.current_household_id()
  ));

create policy owner_rw_standing_order_exceptions on public.standing_order_exceptions
  for all to authenticated
  using (exists (
    select 1 from public.standing_orders s
    where s.id = standing_order_id and s.household_id = app.current_household_id()
  ))
  with check (exists (
    select 1 from public.standing_orders s
    where s.id = standing_order_id and s.household_id = app.current_household_id()
  ));

create policy owner_read_walks on public.walks
  for select to authenticated
  using (household_id = app.current_household_id());
-- Walks are created/mutated by walker or server-side jobs; owners don't insert/update directly.

create policy owner_read_walk_pets on public.walk_pets
  for select to authenticated
  using (exists (
    select 1 from public.walks w
    where w.id = walk_id and w.household_id = app.current_household_id()
  ));

create policy owner_read_visit_reports on public.visit_reports
  for select to authenticated
  using (exists (
    select 1 from public.walks w
    where w.id = walk_id and w.household_id = app.current_household_id()
  ));
create policy owner_mark_read_visit_reports on public.visit_reports
  for update to authenticated
  using (exists (
    select 1 from public.walks w
    where w.id = walk_id and w.household_id = app.current_household_id()
  ))
  with check (exists (
    select 1 from public.walks w
    where w.id = walk_id and w.household_id = app.current_household_id()
  ));

create policy owner_read_billing on public.billing_cycles
  for select to authenticated
  using (household_id = app.current_household_id());

-- Push subscriptions — every auth user manages their own; no household scoping.
create policy users_rw_own_push on public.push_subscriptions
  for all to authenticated
  using (auth_user_id = auth.uid())
  with check (auth_user_id = auth.uid());
