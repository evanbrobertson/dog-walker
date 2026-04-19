---
title: Dog Walker Platform — Solo-Operator SaaS
type: feat
status: active
date: 2026-04-19
---

# Dog Walker Platform — Solo-Operator SaaS

## Overview

A self-hosted, open-source dog-walking platform for a solo operator. Inverts the incumbent model: **owner experience is the product**; the walker experience is second; everything else (scheduling, billing, payments) is consumed from existing OSS via their APIs. Single Next.js monorepo (marketing + owner PWA + walker PWA + admin) composes self-hosted **Cal.diy** (scheduling), **Invoice Ninja** (billing + Stripe), and **Supabase** (Postgres/Auth/Storage). Deploys as one Docker Compose stack on a Hetzner CPX31 (~$15/mo) fronted by Caddy.

Target ship window: ~4 weeks of focused solo work. Weekly-in-arrears billing; async photo + route report card (no live GPS streaming in v1).

## Problem Statement

**Market problem.** Existing pet-care software (Time to Pet, PetSitterPlus, Scout, ProPet, Gingr) is built walker-first. The owner experience is a bolted-on portal: log in to a cramped desktop dashboard, download a PDF invoice, receive a terse email report. Owners — who are the paying users and the emotional users — are treated as a billing target rather than the primary audience.

**Operator problem.** A solo walker today stitches together Calendly/Cal.com for bookings, QuickBooks/FreshBooks for invoices, a Google Doc for client notes, and text messages for reports. There is no system that gives a walker a single end-of-day workflow and gives the owner a single delightful place to live.

**Technical problem.** Building a full vertical stack from scratch (scheduling engine, billing engine, payment integration, CRM) is a multi-quarter project. It's also the commodity plumbing — no one will pay more for a better invoice module. The defensible product is the **domain model** (`Household → Pets → StandingOrders → Walks → VisitReports`) and the **owner moment of delight** (the photo + route report card).

## Proposed Solution

Compose mature OSS for the commodity layers; build UX and domain logic on top.

| Concern | Commodity OSS | What we build |
|---|---|---|
| Availability, bookings, iCal | Cal.diy (Cal.com self-hosted) | Custom booking UI against Cal's v2 API |
| Invoices, Stripe, client portal | Invoice Ninja (self-hosted) | Weekly-cycle aggregation + webhook reconciliation |
| Postgres, Auth, Storage, Realtime | Supabase (self-hosted) | Domain tables, RLS, storage bucket policies |
| HTTPS + routing | Caddy | Caddyfile, subdomain layout |
| **Domain & product** | — | Households, pets, standing orders, walks, visit reports, two PWAs, marketing site |

**Source of truth.** Supabase Postgres is authoritative for all domain state. Cal.diy and Invoice Ninja hold projections synced via an **outbox pattern** (see §Architecture). Their UIs are admin-only; end users never see them.

**Delivery model.** PWA-first. Owner PWA (`/app`) + Walker PWA (`/walker`) share a single Next.js build, gated by Supabase Auth role + manifest scope.

**Billing model.** Weekly in arrears, not pay-at-booking. Sidesteps Stripe integration complexity (Invoice Ninja owns the Stripe relationship) and matches industry norm.

**Report model.** Async photo + route + flags + note, submitted at walk-end. Not live GPS streaming. Live tracking raises owner anxiety, compromises walker autonomy, and is what owners *say* they want and mostly don't use.

## Technical Approach

### Architecture

#### Runtime topology

```mermaid
flowchart TB
  subgraph VPS["Hetzner CPX31 · Docker Compose"]
    caddy[Caddy v2 · auto-HTTPS]
    web[Next.js web · App Router]
    cal[Cal.diy]
    ninja[Invoice Ninja]
    kong[Supabase Kong]
    auth[GoTrue]
    rest[PostgREST]
    realtime[Realtime]
    storage[Storage API]
    pg[(Postgres 15 · one instance · multi-db)]
  end

  caddy --> web
  caddy --> cal
  caddy --> ninja
  caddy --> kong
  kong --> auth
  kong --> rest
  kong --> realtime
  kong --> storage
  auth --> pg
  rest --> pg
  realtime --> pg
  storage --> pg
  cal --> pg
  ninja --> pg
  web -->|server-side API calls| kong
  web -->|server-side API calls| cal
  web -->|server-side API calls| ninja

  browser[Owner PWA / Walker PWA / Marketing] --> caddy
```

**Single Postgres, multiple databases** (`app`, `cal`, `invoice_ninja`, `supabase_auth`, `supabase_storage`). 3× Postgres instances wastes ~2 GB on 8 GB VPS; a single tuned Postgres with logically separated databases is the sane default on this hardware. Connection pooling via Supavisor (shipped with Supabase) for the `app` DB.

#### Composition pattern: outbox + inbox, not two-way sync

Supabase is the source of truth. Outbound integrations (Cal.diy, Invoice Ninja) are **projections** kept in sync via a transactional outbox:

- **Outbox**: `outbox_events` table (`id, aggregate_type, aggregate_id, op, payload jsonb, attempts, last_error, created_at, delivered_at`). Every domain write that needs external mirroring inserts an outbox row in the **same transaction**. A worker drains the outbox with exponential backoff and writes back the external ID onto the domain row (`walk.cal_booking_id`, `billing_cycle.invoice_ninja_invoice_id`).
- **Inbox**: `webhook_events` table (`id, provider, provider_event_id UNIQUE, event_type, payload jsonb, received_at, processed_at`). Every inbound webhook lands here first with `ON CONFLICT (provider, provider_event_id) DO NOTHING`, then a processor reads and applies it. This makes webhook retries free (already-seen events are no-ops) and lets us replay history after a bug.
- **Write restrictions**: Cal.diy admin UI and Invoice Ninja admin UI are **not used for data entry**. Walker uses our `/admin` and `/walker` routes. Both Cal and IN webhooks are still subscribed to (defense in depth) and treated as authoritative for cancellations/reschedules.
- **Reconciliation cron** (daily): walk domain rows where `synced_at < updated_at`, surface drift in `/admin/sync-health`.

See brainstorm-style research finding: *"The user deletes a booking in Cal.com's UI. Now Cal says cancelled, your DB still says confirmed, a walker shows up to an empty house. Don't try to solve split-brain with clever code; solve it by restricting where writes can originate."*

#### Domain ERD

```mermaid
erDiagram
  Household ||--o{ Human : has
  Household ||--o{ Pet : has
  Household ||--o{ StandingOrder : has
  Household ||--o{ Walk : has
  Household ||--o{ BillingCycle : has
  Pet ||--o{ WalkPet : participates
  Walk ||--o{ WalkPet : participates
  StandingOrder ||--o{ StandingOrderException : has
  StandingOrder ||--o{ Walk : materializes
  Walk ||--o| VisitReport : produces
  ServiceType ||--o{ StandingOrder : categorizes
  ServiceType ||--o{ Walk : categorizes
  BillingCycle ||--o{ Walk : aggregates

  Household {
    uuid id PK
    text name
    text address
    float lat
    float lng
    text access_notes
    text vet_name
    text vet_phone
    timestamptz created_at
  }
  Human {
    uuid id PK
    uuid household_id FK
    uuid auth_user_id FK "Supabase auth.users.id"
    text name
    text email
    text phone
    bool is_primary_billing_contact
    text invoice_ninja_client_id "hashed id"
  }
  Pet {
    uuid id PK
    uuid household_id FK
    text name
    text photo_url
    text species
    text breed
    int weight
    int age
    text sex
    text temperament_notes
    text medical_notes
    text walk_preferences
    bool active
  }
  StandingOrder {
    uuid id PK
    uuid household_id FK
    uuid service_type_id FK
    jsonb recurrence "days, time"
    date start_date
    date end_date "nullable"
    int price_cents
    text status "active|paused|cancelled"
    text notes
  }
  StandingOrderException {
    uuid id PK
    uuid standing_order_id FK
    date date
    text type "skip|reschedule"
    timestamptz new_datetime
    text reason
  }
  Walk {
    uuid id PK
    uuid household_id FK
    uuid standing_order_id FK "nullable"
    uuid service_type_id FK
    uuid billing_cycle_id FK "nullable"
    timestamptz scheduled_at
    int duration_minutes
    text status "scheduled|en_route|in_progress|completed|cancelled|no_show"
    timestamptz started_at
    timestamptz ended_at
    text cal_booking_id "uid from Cal.com"
    int price_cents
    timestamptz synced_at
  }
  WalkPet {
    uuid walk_id FK
    uuid pet_id FK
  }
  VisitReport {
    uuid id PK
    uuid walk_id FK
    text[] photos
    text route_polyline "encoded polyline6"
    jsonb flags "peed, pooped, ate, drank_water..."
    text note
    timestamptz submitted_at
    timestamptz read_by_owner_at
  }
  ServiceType {
    uuid id PK
    text name
    int duration_minutes
    int default_price_cents
    text cal_event_type_id
    text description
    bool active
  }
  BillingCycle {
    uuid id PK
    uuid household_id FK
    date period_start
    date period_end
    text invoice_ninja_invoice_id "hashed id"
    text status "draft|sent|paid|overdue"
    int total_cents
    timestamptz created_at
    timestamptz sent_at
    timestamptz paid_at
  }
```

**Critical constraint:** `UNIQUE (household_id, period_start)` on `BillingCycle`. Without this the Sunday cron can double-invoice on retry. This is load-bearing — see §Risk Analysis.

#### Row-level security design

Every user-scoped table gets a `household_id` column. RLS policies read from **JWT custom claims**, not from a subselect into `memberships` (subselects re-run per row, kill perf at 10k+ rows):

```sql
-- sign-in hook populates JWT claim household_id + role
-- example policy:
create policy "owner_reads_own_household"
  on walks for select to authenticated
  using (household_id = (auth.jwt() ->> 'household_id')::uuid);

create policy "walker_reads_all"
  on walks for all to authenticated
  using (auth.jwt() ->> 'role' = 'walker');
```

Default posture: `REVOKE ALL ON SCHEMA public FROM anon, authenticated;` then re-grant per table. Makes "forgot to enable RLS" impossible — the default is deny. Storage bucket policies mirror the JWT claim (`walks/{household_id}/{walk_id}/...`). Test every policy via **pgTAP + basejump-supabase_test_helpers** in CI.

**Service role warning:** `auth.uid()` returns NULL under the service role; the service role bypasses RLS entirely. Server-side webhook/cron code only — never bundle it to the client.

### Repository layout

```
/
├── apps/
│   └── web/                      # Next.js 14+ App Router
│       ├── app/
│       │   ├── (marketing)/      # SSG public pages
│       │   ├── book/             # Booking wizard
│       │   ├── app/              # Owner PWA (manifest scope "/app")
│       │   ├── walker/           # Walker PWA (manifest scope "/walker")
│       │   ├── admin/            # Solo operator admin
│       │   └── api/
│       │       ├── webhooks/
│       │       │   ├── cal/route.ts
│       │       │   └── invoice-ninja/route.ts
│       │       ├── cron/
│       │       │   ├── materialize/route.ts
│       │       │   ├── bill-weekly/route.ts
│       │       │   └── reconcile/route.ts
│       │       └── push/subscribe/route.ts
│       ├── lib/
│       │   ├── cal/              # Cal.diy client (typed)
│       │   ├── invoice-ninja/    # IN client (typed)
│       │   ├── supabase/         # Server + client helpers
│       │   ├── push/             # web-push wrapper
│       │   ├── outbox/           # outbox writer + drain worker
│       │   └── domain/           # StandingOrder materialization, billing
│       └── sw.ts                 # Serwist service worker source
├── infra/
│   ├── docker-compose.yml
│   ├── Caddyfile
│   ├── .env.example
│   └── backups/pgbackrest.conf
├── supabase/
│   ├── migrations/               # drizzle-kit or supabase migration SQL
│   ├── seed.sql
│   └── tests/rls.test.sql        # pgTAP
└── docs/
    ├── README.md
    ├── OPERATIONS.md
    └── plans/
```

### Implementation Phases

Each phase is a shippable milestone. Integrate continuously; do not leave integration to the last week.

---

#### Phase 0 — Infrastructure & scaffolding (2–3 days)

**Goal:** Hello-world over HTTPS on the target VPS, with every container running.

Tasks:
- Provision Hetzner CPX31 Ubuntu LTS, firewall (UFW: 22/80/443 only), SSH key-only access, DNS records (`@`, `www`, `cal`, `billing`, `db`) pointing at VPS IP.
- Author `infra/docker-compose.yml` with services: `caddy`, `postgres`, supabase (`kong`, `auth`, `rest`, `realtime`, `storage`, `studio`, `meta`, `supavisor`), `cal`, `invoice-ninja`, `web`. One Postgres image, `POSTGRES_MULTIPLE_DATABASES=app,cal,invoice_ninja,supabase_auth,supabase_storage` via init script.
- `mem_limit` on every container. Realtime: **1 GB hard cap** (known OOM risk — see §Risk Analysis). Postgres: `shared_buffers=2GB`, `effective_cache_size=4GB`.
- `Caddyfile`: one site block per subdomain. Persist `caddy_data` named volume (losing it = Let's Encrypt rate-limit disaster).
- SOPS + age for secrets: `.env.sops.yaml` in repo, decrypted on deploy. Rotate **all** Supabase default secrets (JWT secret, anon key, service role key, Studio password) before first exposure.
- Backups: pgBackRest or `pg_dumpall` nightly → Backblaze B2. Retention 30 days. **Test restore once before launch.**
- `docker-rollout` shim for zero-downtime compose redeploys.
- Bootstrap Next.js (`pnpm create next-app`): App Router, Tailwind, shadcn/ui, Biome/ESLint, TypeScript strict, Supabase client (`@supabase/ssr`).
- Wire Supabase auth magic link to an external transactional SMTP (Postmark/Resend). **Magic-link footgun:** email security scanners pre-consume single-use tokens. Mitigation: route through an intermediate "Continue to sign-in" page we control; the magic URL fires only on user click.
- GitHub Actions deploy: on merge to `main`, SSH to VPS → `docker compose pull && docker-rollout web`.

Deliverable: `https://walkingbusiness.com` serves a Next.js "hello world"; `cal.`, `billing.`, `db.` all respond (admin basic-auth gated); pg_dump lands in B2 nightly; CI pipeline deploys.

Acceptance:
- [ ] `curl -sI https://walkingbusiness.com` returns 200 with HSTS + valid Let's Encrypt cert.
- [ ] All five databases exist in the shared Postgres, connectable from their respective services.
- [ ] Supabase Studio is reachable *only* via Caddy basic-auth or Tailscale IP allowlist.
- [ ] Nightly backup lands in B2; restore to a scratch DB completes cleanly.

---

#### Phase 1 — Domain model, RLS, admin (4–5 days)

**Goal:** Walker can onboard a real client end-to-end via `/admin` UI.

Tasks:
- Migrations: schema from the ERD above. Use **drizzle-kit** (TypeScript-first, solo-dev friendly) or Supabase migrations — pick one, don't mix.
- RLS policies on every user-scoped table. JWT claim-based (not subselect). Auth hook (Edge Function or Supabase auth webhook) that attaches `household_id` + `role` to the JWT on sign-in.
- `REVOKE ALL` default-deny grants on `public` schema.
- Storage buckets: `pet-photos`, `walk-photos`. Path convention: `{household_id}/{pet_id}/...` and `{household_id}/{walk_id}/...`. RLS mirrors JWT claim.
- pgTAP RLS tests: `tests.authenticate_as(user_id) → ...`. Cover: owner-of-household reads own walks; owner cannot read other households; walker reads all; anon reads nothing.
- Admin routes (`/admin/**`, walker role only):
  - `households` (list/create/edit)
  - `households/[id]` (detail: pets, standing orders, walks, billing cycles, sync health indicator)
  - `pets/[id]`, `standing-orders`, `services`
  - `sync-health` (drift between domain rows and Cal/IN)
- `ServiceType` → Cal event type sync (admin action: "Push to Cal"): one-way, re-runnable. Idempotent via `cal_event_type_id`.
- Seed script: dev data with 3 households, 5 pets, 2 standing orders, sample walks.

Acceptance:
- [ ] Walker, logged in, can create a household + pet + standing order in under 3 minutes.
- [ ] pgTAP suite: 100% of RLS policies covered, all green.
- [ ] Attempting to read another household's data as an owner returns empty set (not error) — confirming RLS is on.

---

#### Phase 2 — Booking flow + marketing site (5–7 days)

**Goal:** Public site is live; a new client can book online end-to-end.

Tasks:
- Marketing (SSG): `/`, `/services`, `/about`, `/contact`, `/faq`. Custom Tailwind theme (sage / terracotta / cream palette; Fraunces display + Inter body). Shot or licensed real-dog hero photos — not stock.
- Booking wizard at `/book`, one-task-per-screen mobile pattern (see research: *"Cal.com's embed is wrong for this product"*).
  - Step 1: Tell us about your pup (name, photo, breed, size, temperament)
  - Step 2: Where are you? (address via Nominatim autocomplete with proper `User-Agent: dogwalker-prod/1.0 (contact-email)` header and 1 req/sec throttle + 7-day cache)
  - Step 3: When? (standing order vs one-off; time slots queried from Cal.diy `GET /v2/slots`)
  - Step 4: About you (name, email, phone)
  - Step 5: Review + confirm
- On submit (single transaction in `app` DB):
  1. Insert `Household`, `Human`, `Pet`, `StandingOrder`/`Walk`.
  2. Insert outbox rows for: Cal booking creation, Invoice Ninja client creation.
  3. Return confirmation page with "Check your email to set up your account."
- Outbox worker drains: creates Cal booking with `requiresConfirmation: true` for new clients (walker approves via `POST /v2/bookings/{uid}/confirm`); writes `cal_booking_id` back onto `Walk`.
- Push notification to walker: "New booking request from [name]".
- Nominatim: **never** call directly from the browser (rate-limit abuse, User-Agent violations); proxy through `/api/geocode` with server-side throttle + cache.
- Map tiles: **do not use tile.openstreetmap.org in production** (no prefetch policy, will get 429/418 blocked). Sign up for MapTiler or Stadia free tier.

Acceptance:
- [ ] Friend-with-dog books a real walk from a phone in under 4 minutes; walker is notified; walk appears in admin.
- [ ] Booking flow works with JS disabled through Step 3 (progressive enhancement for SEO/crawlers hitting the marketing funnel).
- [ ] Lighthouse: marketing pages ≥ 90 Performance / ≥ 95 Accessibility.

---

#### Phase 3 — Owner PWA (5–7 days)

**Goal:** Owner has a delightful mobile experience. Report card is the showpiece.

Tasks:
- **Serwist** (not `next-pwa` — unmaintained). `@serwist/next` wrapped in `next.config.mjs`. SW in `app/sw.ts`. `manifest.webmanifest` with `scope: "/app"`, `display: "standalone"`.
- Magic-link auth via Supabase; no passwords. Session persistence via `@supabase/ssr` cookies.
- Routes under `/app`:
  - `/app` dashboard: next walk, latest unread report, pet avatars
  - `/app/pets/[id]` (editable)
  - `/app/walks`, `/app/walks/[id]`
  - `/app/schedule` (pause/skip/add-one-off against StandingOrder + StandingOrderException)
  - `/app/billing` (list of BillingCycles; deep link to Invoice Ninja client portal for invoice PDF/pay)
  - `/app/settings` (profile, notification prefs, unsubscribe)
- **Report card UI** — the product's emotional core:
  - Photo carousel with pinch-zoom
  - Leaflet map with decoded polyline via `@mapbox/polyline`; `preferCanvas: true` on the map (SVG chokes past ~1 K points)
  - Flag pill badges (🐕 peed · pooped · ate · drank water)
  - Free-text note, timestamps, duration
  - Tappable "mark as read" (writes `read_by_owner_at`)
- Web Push subscription UX:
  - Gate permission prompt behind **detection of home-screen install** (`window.navigator.standalone === true`). Without this, iOS Safari's push API is `undefined` — asking anyway confuses users and trains them to deny.
  - Install-prompt flow: show a "Add to Home Screen" splash with screenshot/arrow for iOS, plus native A2HS banner on Android/Chrome.
  - Store subscription in `push_subscriptions` table keyed by `auth.uid()`.
  - VAPID: generate once, store private in env, public in client bundle. **Subject MUST be `mailto:` or `https://` — localhost silently fails in dev.**
- Push triggers: walk started, report ready, invoice sent, invoice overdue. TTL ≥ 3600 s. Handle 410/404 by deleting subscription.
- **EU DMA fallback:** under browser-choice forced PWAs, push may not work. Show in-app "What's new" inbox as backup surface.
- Offline shell: cache app shell + most-recent report + today's schedule on open (NetworkFirst for API reads, CacheFirst for assets).

Acceptance:
- [ ] Owner installs PWA from iOS Safari, receives push, opens report card from lock screen.
- [ ] Same flow on Android Chrome.
- [ ] With network off: app loads shell, shows last-seen report, degrades gracefully on newer data.
- [ ] Report card renders a 3 km polyline in < 500 ms on a mid-tier Android phone.

---

#### Phase 4 — Walker PWA (5–7 days)

**Goal:** Walker runs their whole day from one phone.

Tasks:
- Walker-role route group: `/walker/**`, manifest scope `/walker`.
- Screens:
  - `/walker` today's walks, ordered by time
  - `/walker/walks/[id]` detail + "Start Walk" CTA
  - `/walker/walks/[id]/active` GPS recording + photo capture + "End Walk"
  - `/walker/walks/[id]/report` submission form
  - `/walker/pets/[id]` reference
  - `/walker/schedule` weekly calendar
- **GPS capture — design for iOS reality:**
  - `watchPosition({ enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 })`
  - Throttle: keep one point per 5–10 s OR 10 m of movement (whichever first). Drop points with `accuracy > 50 m` or implausible speed.
  - Request **Screen Wake Lock** (Safari 18.4+) on walk start; release on end.
  - UX warning on walk start: "Keep app open and screen on for best tracking."
  - **Known limitation:** iOS kills `watchPosition` when screen locks or user switches apps. Server route reconstruction must tolerate gaps (don't draw straight lines through buildings — render gaps as dashed segments).
  - Buffer to IndexedDB via **Dexie** under a client-generated walk-session UUID (idempotent retry key).
  - On "End Walk": run `simplify-js` (Douglas–Peucker, tolerance ~1e-5°), encode via `@mapbox/polyline` (precision 6), upload.
- **Photo capture:**
  - `<input type="file" accept="image/*" capture="environment">` fallback; `getUserMedia` for in-app camera.
  - Client-side resize/compress (max 1600 px long edge, JPEG q=0.85, ~200 KB target).
  - Direct upload to Supabase Storage with signed URL from a server action.
- **Offline queue (the critical piece):**
  - Writes go to IndexedDB *first*, then a Dexie-backed queue syncs on `online` and `visibilitychange` events. **Do not rely on Workbox Background Sync** — Chrome/Android only; iOS won't run it.
  - Walk-session UUID is the idempotency key — server uses `ON CONFLICT DO NOTHING`.
  - Prefetch today's schedule + pet details on PWA open so a walker who enters a no-signal area already has what they need.
- Report submission:
  - Flag toggles, photo thumbnail reorder/delete, free text.
  - Submit → `VisitReport` row + outbox push to owner.

Acceptance:
- [ ] Walker completes a full day's walks (start → GPS → photos → end → report) entirely from phone.
- [ ] Turn airplane mode on mid-walk; continue walking; turn back on; data syncs with no duplicates.
- [ ] Route polyline renders correctly on owner report card immediately after submit.
- [ ] Battery drain: 60-minute walk with screen on + GPS < 20 % on a 2-year-old iPhone.

---

#### Phase 5 — Billing sync + weekly cron (3–4 days)

**Goal:** Invoices send automatically every Sunday 22:00; payment state reconciles.

Tasks:
- **Standing order materialization cron** (nightly 02:00):
  - For every active `StandingOrder`, ensure `Walk` rows exist for the next 14 days.
  - Apply `StandingOrderException` (skip/reschedule).
  - Insert outbox rows for new Cal bookings.
  - Idempotent via `UNIQUE (standing_order_id, scheduled_at)`.
- **Weekly billing cron** (Sunday 22:00 America/Toronto or operator tz):
  - For each household with completed walks in `[Mon 00:00, Sun 23:59)`:
    - `INSERT ... ON CONFLICT (household_id, period_start) DO NOTHING` on `BillingCycle`. This UNIQUE is **load-bearing** — prevents double-billing if the cron retries or overlaps.
    - Attach completed walks: `UPDATE walks SET billing_cycle_id = ? WHERE completed AND billing_cycle_id IS NULL`.
    - Insert outbox row: `{op: 'invoice_create', aggregate: 'billing_cycle', ...}`.
- **Invoice Ninja client/invoice sync:**
  - `syncHouseholdToInvoiceNinja`: create/update client. Store **hashed ID** (not integer — hashed IDs are what the API accepts as FK references; using integers silently fails).
  - `createInvoiceForBillingCycle`: create invoice with one line item per walk (`product_key` = service name, `cost` = price_cents / 100, `quantity` = 1, `notes` = walk date).
  - `POST /api/v1/invoices/bulk {action:'email', ids:[hashed_id]}` to trigger email.
  - Write `invoice_ninja_invoice_id` back onto `BillingCycle`.
- **Webhook handler** `/api/webhooks/invoice-ninja`:
  - `export const runtime = 'nodejs'` (crypto needed).
  - Read raw body via `await request.text()` **before** any JSON parsing — required for HMAC.
  - Verify signature (if IN supports one per setup; otherwise protect via URL-embedded shared secret + IP allowlist).
  - `INSERT INTO webhook_events ... ON CONFLICT (provider, provider_event_id) DO NOTHING`.
  - Async processor updates `BillingCycle.status` / `paid_at` based on event type (`payment.created` → paid; `invoice.late` → overdue).
  - Remember: IN doesn't have first-class retry semantics. Add a safety-net reconciliation cron (daily) that polls invoice status for any `BillingCycle` with `status != 'paid' AND age > 7d`.
- **Cal.com webhook handler** `/api/webhooks/cal`:
  - Verify HMAC-SHA256 signature against `x-cal-signature-256: sha256=<hex>` with per-webhook secret.
  - Handle `BOOKING_REQUESTED` (opt-in), `BOOKING_CANCELLED`, `BOOKING_RESCHEDULED` as authoritative for that slice.
  - Must include `cal-api-version: 2024-08-13` on all **outbound** Cal calls. **v1 is dead (April 8, 2026).**

Acceptance:
- [ ] One-week dry run: walks happen, Sunday cron fires, invoice arrives in owner's inbox with working Stripe link.
- [ ] Owner pays → webhook fires → `BillingCycle.status = paid` within 60 s.
- [ ] Manually trigger billing cron twice in quick succession — only one invoice created (UNIQUE constraint holds).
- [ ] Delete a Cal.com booking directly in Cal admin — webhook comes in, our `Walk.status = cancelled`, walker is notified.

---

#### Phase 6 — Polish, edge cases, launch (3–5 days)

**Goal:** Ship.

Tasks:
- Error states, empty states, skeleton loaders everywhere.
- Email templates (booking confirmation, report ready, invoice sent/overdue) — prefer plain HTML via Resend; only override Invoice Ninja emails if branded-look matters.
- Favicon, OG images, sitemap, robots.txt, `/api/health` endpoint for Uptime Kuma.
- Analytics: **Plausible** (self-hosted) — cookie-free, no consent banner needed.
- Uptime Kuma on the same VPS (monitor all 4 subdomains + a synthetic booking flow hit).
- README + OPERATIONS.md (how to reset a user password, view logs, trigger a manual billing run, rotate secrets).
- Accessibility pass: keyboard nav, focus-visible, prefers-reduced-motion, WCAG AA contrast, screen-reader labels on icon-only buttons (especially the flag toggles and photo camera).
- iOS Safari specific smoke test: PWA install, push, camera, `watchPosition`, offline shell. Do this on a real iPhone, not the simulator.
- Closed-beta with 2–3 friends with dogs. Fix whatever breaks. Ship only after one clean end-to-end week (book → walk → report → invoice → paid) with real users.

Acceptance:
- [ ] All pages score ≥ 90 Performance / ≥ 95 Accessibility in Lighthouse.
- [ ] Uptime Kuma green on all probes for 72 h prior to launch.
- [ ] Beta users complete the full loop without operator intervention.

---

## Alternative Approaches Considered

**1. Build scheduling + billing from scratch.** Rejected: doubles the timeline, reinvents commodity. Cal.com's scheduling engine alone is > 100k LOC; we'd ship an inferior version in the same time budget.

**2. Hosted Cal.com / hosted Invoice Ninja / Supabase Cloud.** Rejected for v1: the "solo operator / friends-and-family" cost model tolerates self-hosting well; hosted stack would be ~$100-150/mo vs $15. Also: data residency preference. Re-evaluate at 50+ clients.

**3. Stripe direct integration (skip Invoice Ninja).** Rejected: Invoice Ninja gives us the client portal, PDF generation, dunning emails, and tax handling for free. Stripe-only would push all of that onto us. If the operator later wants deposits/subscriptions, revisit.

**4. Native apps via React Native / Capacitor in v1.** Rejected: adds app store review cycles, code signing, release ops. PWA covers 95 % of the UX. Capacitor wrapper is a v2 option if real background GPS becomes required.

**5. Embed Cal.com's booking widget in `/book`.** Rejected: Cal's embed is "pick a 30-min consulting slot" — wrong shape for recurring dog walks, owner sees Cal branding, can't insert walker-approval flow. Use Cal's v2 API as availability engine; own the UI.

**6. Two-way sync between Supabase ↔ Cal ↔ IN.** Rejected: split-brain is unwinnable. Supabase is source of truth; Cal & IN are projections via outbox pattern.

**7. Three separate Postgres instances (one per service).** Rejected: ~2 GB RAM waste on 8 GB VPS. Single Postgres with multiple databases is the standard small-scale pattern.

**8. `next-pwa` for PWA scaffolding.** Rejected: unmaintained (both original and Ducanh fork). **Serwist** (`@serwist/next`) is the current recommendation, Workbox-derived, actively maintained.

**9. Live GPS streaming during walks.** Deferred to v2: owner anxiety, walker privacy, infrastructure cost (Supabase Realtime bandwidth), UX debt ("why did my dog stop for 4 min?"). Async report card is better product.

## System-Wide Impact

### Interaction Graph

**New booking from marketing site (happy path):**
1. `POST /api/bookings` → validate, begin txn
2. Insert `Household`, `Human`, `Pet`, `StandingOrder|Walk` → 4 outbox rows (cal_booking_create, cal_booking_create[], invoice_ninja_client_create, push_to_walker)
3. Commit txn, return 201
4. Outbox worker picks up cal_booking_create → `POST /v2/bookings` to Cal.diy → on success, `UPDATE walks SET cal_booking_id=?, synced_at=now()`
5. Outbox worker picks up invoice_ninja_client_create → `POST /api/v1/clients` → `UPDATE humans SET invoice_ninja_client_id=?` (hashed ID)
6. Outbox worker picks up push_to_walker → `web-push.sendNotification(walker_subscription, ...)`
7. Cal.diy fires `BOOKING_REQUESTED` webhook (opt-in for new clients) → `/api/webhooks/cal` → insert into `webhook_events` → async processor confirms our internal state matches

**Walker completes walk (happy path):**
1. `PATCH /walker/walks/[id]` with `{status:'in_progress', started_at}` → 1 outbox row (push_walk_started) + client begins IndexedDB GPS buffer
2. Client queues photo uploads: direct to Supabase Storage with signed URLs; retries in Dexie queue on failure
3. `POST /walker/walks/[id]/complete` with `{status:'completed', ended_at, route_polyline, photos[], flags, note}` — idempotent on walk-session UUID
4. Server upserts `VisitReport` → 1 outbox row (push_report_ready)
5. Push fires → owner opens `/app/walks/[id]`

**Weekly billing cron (happy path):**
1. Sunday 22:00 handler enumerates active households
2. Per household: txn — `INSERT BillingCycle ... ON CONFLICT DO NOTHING`, `UPDATE walks SET billing_cycle_id=?`, insert outbox row (invoice_create)
3. Commit each household-txn independently (one household's failure doesn't block the others)
4. Outbox worker: `POST /api/v1/invoices` → `UPDATE billing_cycles SET invoice_ninja_invoice_id=?, sent_at=now()` → `POST /api/v1/invoices/bulk {action:'email'}`
5. Owner pays via Stripe link → Invoice Ninja fires `payment.created` webhook → `/api/webhooks/invoice-ninja` → insert `webhook_events` → async update `BillingCycle.status='paid', paid_at=now()` → push owner "Payment received, thanks!"

### Error & Failure Propagation

| Failure | Detection | Recovery |
|---|---|---|
| Cal.diy API 5xx during booking | Outbox worker catches, increments `attempts`, exponential backoff | Retries until success or `attempts > 10` → surfaces in `/admin/sync-health` for manual intervention |
| Invoice Ninja API 5xx during weekly billing | Same outbox pattern | Retries; reconciliation cron re-drives if outbox row stuck |
| Webhook from Cal/IN delivered twice | `UNIQUE (provider, provider_event_id)` | Second insert no-op; processor idempotent |
| Sunday cron runs twice (overlap or k8s restart) | `UNIQUE (household_id, period_start)` on `BillingCycle` | Second INSERT no-op; no double invoice |
| Walker submits walk twice (flaky network, double-tap) | Walk-session UUID idempotency key | Second request is no-op |
| Photo upload fails mid-walk | Dexie queue, retry on `online`/`visibilitychange` | Backoff; user sees "uploading" state; doesn't block walk-end |
| Magic-link email eaten by security scanner | Intermediate "Continue to sign in" page | User clicks explicitly; token fires only on real click |
| Supabase Realtime runaway RAM | Docker `mem_limit: 1g` | Container OOMs cleanly; Postgres + rest of stack survive; restart_policy brings it back |
| Let's Encrypt rate limit hit | Persistent `caddy_data` volume | Avoid the problem; monitor volume health |
| iOS `watchPosition` dies on screen lock | Client detects gap > 60 s | UX warning on walk start + gap rendered as dashed line, not straight through buildings |
| Service role key leaked to browser | Code review + CSP | Treat as incident: rotate immediately, rotate JWT secret, force re-auth |

**Retry policy:** outbox worker uses exponential backoff (1 s, 5 s, 30 s, 2 min, 10 min, 1 h) up to 10 attempts; beyond that, moves row to `outbox_dead` and alerts operator.

### State Lifecycle Risks

- **Orphaned `Walk` with no `VisitReport`:** walker starts walk, forgets to end. Nightly cron flags `Walk.status='in_progress' AND started_at < now()-4h` as `abandoned`, notifies operator for manual cleanup. Critically: do NOT auto-bill abandoned walks.
- **Orphaned `Human` with no `auth.users` row:** booking creates Human before first sign-in. `Human.auth_user_id` nullable; populated on magic-link click. `Human` without auth_user_id after 30 days → soft-delete (GDPR-friendly).
- **Partial photo upload on walk-end:** walk can complete with some photos still in Dexie queue. Server `VisitReport.photos[]` is append-only via outbox; late uploads merge in. Owner push fires only after all queued photos drain OR 5-minute timeout — whichever first.
- **Standing order paused mid-cycle:** existing future walks retained or cancelled? Decision: pausing cancels only *unmaterialized* future dates; existing `Walk` rows remain unless explicitly cancelled.
- **Billing cycle straddles standing-order end_date:** cycle aggregates walks in `[period_start, period_end)`; standing order end is independent. Cancellation mid-week still bills for completed walks that week.
- **Owner deletes account:** cascade? No — soft-delete, retain financial records for tax (CRA 6-year retention for Canadian operator). Nullify PII; keep `BillingCycle` rows with anonymized household reference.

### API Surface Parity

- **Owner PWA `/app`**, **Walker PWA `/walker`**, **Admin `/admin`** all consume the same underlying data via Supabase client with RLS-gated access. Same mutations must be reachable through admin for operator override.
- **Webhook endpoints** are the only surface Cal.diy and Invoice Ninja interact with. Not user-facing.
- **Cron endpoints** (`/api/cron/**`) require a shared-secret Bearer token; invoked by a systemd timer on the VPS (not external).
- **Public booking API** (`POST /api/bookings`) is the only unauthenticated write path. Rate-limit aggressively (per IP and per email); Turnstile on the form.

### Integration Test Scenarios

1. **Retry-safe billing:** Simulate cron crash mid-transaction after outbox insert but before commit. Re-run cron. Assert: exactly one invoice, no duplicate line items, outbox drained once.
2. **Offline walker → online sync:** Launch walker PWA, turn off network, complete a 10-min walk (GPS buffer + 3 photos + flags). Restore network. Assert: walk completes, report uploads, no duplicates even on accidental double-submit.
3. **Cal-side cancellation:** Cancel a `Walk`'s corresponding booking via Cal.diy admin. Assert: our `webhook_events` row lands, `Walk.status = cancelled`, walker and owner both notified, already-sent invoice (if any) gets a credit note.
4. **Payment webhook race:** Deliver the `payment.created` webhook twice (network retry) within 1 s. Assert: single `webhook_events` row, `BillingCycle.paid_at` set once, no duplicate thank-you push.
5. **RLS enforcement under adversarial input:** Authenticate as Owner A; attempt to read Household B's walks via PostgREST filter manipulation. Assert: empty result (not 403 — by design we don't leak existence).
6. **Magic-link link-scanner hostile:** Request magic link; have a bot-simulated GET fetch the URL 200 ms after send; then user clicks 10 s later. Assert: user sign-in succeeds (intermediate-page mitigation).
7. **Realtime OOM:** Fuzz-subscribe to `walks` channel from 50 concurrent clients, trigger 1k inserts. Assert: realtime container OOMs cleanly (under 1 G mem_limit), Postgres survives, stack recovers without intervention.

## Acceptance Criteria

### Functional
- [ ] Public user can discover, book, and receive confirmation for a dog walk with zero operator intervention.
- [ ] Walker can run a full day (N walks, GPS, photos, reports, notifications) from a single phone.
- [ ] Owner receives push notification within 30 s of report submission and can view route + photos on mobile.
- [ ] Weekly invoices auto-generate Sunday 22:00 local operator time, email to clients, and reconcile to paid via webhook.
- [ ] Walker/admin can pause, resume, cancel standing orders and edit any field of any domain entity via `/admin`.
- [ ] Cancelling a standing order does not strand or double-bill completed walks.

### Non-Functional
- [ ] p95 API response time < 300 ms for reads, < 1 s for writes.
- [ ] Report card page loads (with polyline + 4 photos) in < 2 s on 4G on a mid-tier Android.
- [ ] Battery impact: < 20 % drain over a 60-min walk with GPS + screen on.
- [ ] WCAG 2.2 AA compliance across all user-facing surfaces.
- [ ] Lighthouse ≥ 90 Performance / ≥ 95 Accessibility on marketing pages.
- [ ] Zero cross-tenant data leakage under adversarial RLS testing (pgTAP suite).

### Quality Gates
- [ ] pgTAP coverage of every RLS policy.
- [ ] E2E Playwright suite: booking flow, walker day, owner report view, billing cycle.
- [ ] Load test: 10 concurrent walkers streaming GPS + photos; stack stays green.
- [ ] 72-hour soak: Uptime Kuma green on all probes pre-launch.
- [ ] Disaster-recovery drill: restore DB from B2 backup into scratch instance and verify integrity.

## Success Metrics

**Primary (first 90 days post-launch):**
- ≥ 80 % of booked walks result in a VisitReport with ≥ 1 photo.
- ≥ 90 % of invoices paid within 7 days of send.
- ≥ 70 % of active owners have installed the PWA to home screen (iOS + Android combined).

**Secondary:**
- Operator time spent on scheduling + billing admin: < 2 h/week (down from estimated 6–8 h of current stitched-together workflow).
- Median time between walk-end and owner reading report: < 10 min.
- Stack uptime ≥ 99.5 % (≤ ~3.6 h downtime/month).

## Dependencies & Prerequisites

- **External services (free/low-cost tier):**
  - Postmark or Resend for transactional email (magic links, owner notifications, invoice emails — option to delegate to Invoice Ninja's built-in).
  - Backblaze B2 for backup storage (~$1/mo for expected volume).
  - MapTiler or Stadia Maps free tier for map tiles (do NOT use tile.openstreetmap.org — prefetch policy violation + rate limits).
  - Cloudflare or equivalent DNS (for DNS-01 wildcard cert option, plus basic DDoS/WAF).
- **Third-party accounts:**
  - Stripe (operator creates own, connects inside Invoice Ninja admin).
  - Domain registrar with API access (optional, for DNS-01 cert automation).
- **OSS project health checks (confirm pinned versions before Phase 0):**
  - Supabase self-hosted — active, healthy; pin image SHAs.
  - Cal.com — active; confirm self-host `cal.diy` distribution matches Cal.com API v2 docs.
  - Invoice Ninja v5 — active; confirm API token + webhook config surfaces on self-host.
  - Serwist — active; newer than next-pwa.
- **Operator-decided policy items (decide before launch):**
  - Cancellation window + refund rules (implement as booking-flow business rule).
  - Service area / geographic limits for booking form.
  - Pricing (per-service, per-duration, holiday surcharge?).
  - ToS, Privacy Policy, Liability Waiver (Termly / iubenda / lawyer).

## Risk Analysis & Mitigation

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| 1 | **Double-billing** from overlapping Sunday cron runs | Medium | High (trust damage) | `UNIQUE (household_id, period_start)` constraint; outbox + idempotency key |
| 2 | **Supabase Realtime OOM** takes down whole VPS | Medium | High | `mem_limit: 1g` on realtime container; monitor; restart policy |
| 3 | **iOS `watchPosition` dies on screen lock** → walks have gaps | High | Medium | Request Screen Wake Lock; UX warning; render gaps as dashed |
| 4 | **Let's Encrypt rate-limit lockout** after cert storage loss | Low | High | Named Docker volume for `caddy_data`; include in backups |
| 5 | **Magic-link scanner consumes token** → sign-in fails silently | High | Medium | Intermediate "Continue to sign in" page; token fires only on user click |
| 6 | **Cal.com v1 sunset** breaks every outbound call | 100 % | High | v1 is already dead (April 8 2026); build on v2; `cal-api-version: 2024-08-13` header on every call |
| 7 | **Invoice Ninja uses hash IDs, not integers** | 100 % | Medium | Typed IN client asserts string IDs; integration test covers this |
| 8 | **Service-role key accidentally bundled to client** | Low | Critical | Code review + CSP + audit of all `createClient` usages; key only in server-only modules |
| 9 | **RLS policy gap** leaks cross-tenant data | Medium | Critical | Default-deny grants; pgTAP suite; adversarial integration test |
| 10 | **Supabase default secrets unrotated** at launch | Medium | Critical | Phase 0 checklist item; refuse to ship without `grep -r`-style audit |
| 11 | **Nominatim blocks our IP** for policy violation | Medium | Medium | Proxy + throttle + 7-day cache + app-identifying User-Agent |
| 12 | **OSM tile endpoint blocks us** from prefetch / heavy use | High at scale | High | Use MapTiler/Stadia from day one — never ship against tile.openstreetmap.org |
| 13 | **EU DMA PWA regression** breaks push for EU users | Low (small EU footprint) | Medium | In-app "What's new" inbox as fallback surface |
| 14 | **Walker ghosts** — starts walks but never ends | Medium | Medium | `abandoned` detection cron; flag in admin; don't auto-bill |
| 15 | **Backup untested** until disaster | Medium | Critical | Phase 0 acceptance requires successful restore drill |
| 16 | **Sync drift** between Supabase and Cal/IN | High | Medium | Outbox pattern; daily reconciliation cron; `/admin/sync-health` dashboard |
| 17 | **Timeline slip** from scope creep on design polish | High | Low | Hard-gate every phase; Phase 6 polish is time-boxed |

## Resource Requirements

- **People:** 1 engineer (solo operator). Optional: 2–3 friends-with-dogs for closed beta in Phase 6.
- **Infrastructure:**
  - Hetzner CPX31 (4 vCPU, 8 GB RAM, 160 GB SSD) ≈ €13-15/mo.
  - Backblaze B2: ~$1/mo at expected volume.
  - MapTiler/Stadia: free tier to start.
  - Postmark/Resend: free tier (~100 emails/day).
  - Domain: ~$15/year.
  - **Total run cost: < $20/mo.**
- **Time:**
  - Phase 0: 2–3 days
  - Phase 1: 4–5 days
  - Phase 2: 5–7 days
  - Phase 3: 5–7 days
  - Phase 4: 5–7 days
  - Phase 5: 3–4 days
  - Phase 6: 3–5 days
  - **Total: 27–38 days (~4–6 calendar weeks; 4 if focused)**

## Future Considerations

- **Capacitor wrapper** for real background GPS (addresses iOS screen-lock limitation). One codebase, App Store + Play Store presence.
- **Live walk tracking** via Supabase Realtime (when operator size justifies the bandwidth + UX cost).
- **Multi-walker** support: `Walker` entity, walk assignment, walker payouts. Current RLS is already "role"-aware, extends cleanly.
- **Adjacent services**: pet sitting, boarding, grooming — same `ServiceType`-driven domain model.
- **Owner ↔ walker messaging**: start with structured events (preferred walk notes, temperament updates); only add freeform chat if usage justifies moderation burden.
- **Gift cards, packages, referral programs**: Invoice Ninja supports; UI wiring only.
- **Automated follow-ups**: "how was your first walk?" email N days post first completed walk; NPS prompt at 30 days.
- **Content / SEO play**: blog on `/` subdomain; city-specific landing pages.

## Documentation Plan

- `README.md` — overview, quickstart, local dev setup (`pnpm install`, `docker compose up`), test commands.
- `docs/OPERATIONS.md` — deploy, log tails, password resets, manual cron triggers, secret rotation runbook, disaster recovery.
- `docs/ARCHITECTURE.md` — this plan's Architecture section, kept current.
- `docs/RLS.md` — policy catalog with example pgTAP snippet per policy.
- `docs/WEBHOOKS.md` — event catalog, signature verification pattern, retry/idempotency guarantees.
- Inline: Zod schemas for every API boundary.
- Public: `/privacy`, `/terms`, `/contact`.

## Sources & References

### External references (consolidated from research)

**Cal.com / Cal.diy**
- [Cal.com API v2 Introduction](https://cal.com/docs/api-reference/v2/introduction)
- [Confirm opt-in booking](https://cal.com/docs/api-reference/v2/bookings/confirm-booking-that-requires-a-confirmation)
- [Webhooks guide](https://github.com/calcom/cal.com/blob/main/docs/developing/guides/automation/webhooks.mdx)
- ⚠️ v1 permanently shut down April 8, 2026 — mandatory `cal-api-version: 2024-08-13` header.

**Invoice Ninja v5**
- [API Reference](https://api-docs.invoicing.co/)
- [Self-host docs](https://invoiceninja.github.io/docs/)
- ⚠️ Hash IDs, not integer IDs. No built-in idempotency keys.

**Supabase self-hosted**
- [Docker self-hosting](https://supabase.com/docs/guides/self-hosting/docker)
- [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- [Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- [CLI `db push`](https://supabase.com/docs/reference/cli/supabase-db-push) — `--db-url` for self-host
- [Self-hosting issues discussion](https://github.com/orgs/supabase/discussions/39820)
- [Realtime RAM issue](https://github.com/orgs/supabase/discussions/36523)
- [Magic-link self-host guide (supascale.app)](https://www.supascale.app/blog/magic-links-for-selfhosted-supabase-complete-setup-guide)

**Next.js + PWA**
- [Serwist Next.js getting started](https://serwist.pages.dev/docs/next/getting-started)
- [Next.js PWA guide](https://nextjs.org/docs/app/guides/progressive-web-apps)
- [Route Handlers reference](https://nextjs.org/docs/app/api-reference/file-conventions/route)
- ⚠️ `next-pwa` unmaintained — use Serwist.

**Web Push on iOS**
- [web-push npm library](https://github.com/web-push-libs/web-push)
- [WebKit iOS Web Push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- [MagicBell iOS PWA limitations 2026](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide)
- [Mobiloud PWA iOS 2026 guide](https://www.mobiloud.com/blog/progressive-web-apps-ios)

**PWA offline / sync**
- [workbox-background-sync](https://developer.chrome.com/docs/workbox/modules/workbox-background-sync)
- [Offline-First PWA with Next.js + IndexedDB](https://www.wellally.tech/blog/build-offline-first-pwa-nextjs-indexeddb)
- [Dexie.js](https://dexie.org/)

**Maps / Geolocation**
- [Leaflet docs](https://leafletjs.com/reference.html)
- [@mapbox/polyline](https://github.com/mapbox/polyline)
- [simplify-js](https://github.com/mourner/simplify-js)
- [OSM Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/)
- [Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/)
- [mediagis/nominatim-docker](https://github.com/mediagis/nominatim-docker)
- [LogRocket: Geolocation API](https://blog.logrocket.com/what-you-need-know-while-using-geolocation-api/)

**Infrastructure**
- [Caddy Caddyfile patterns](https://caddyserver.com/docs/caddyfile/patterns)
- [Caddy Automatic HTTPS](https://caddyserver.com/docs/automatic-https)
- [docker-rollout](https://github.com/wowu/docker-rollout)
- [Zero-downtime compose deploys (jmh.me)](https://jmh.me/blog/zero-downtime-docker-compose-deploy)
- [pgBackRest](https://pgbackrest.org/)
- [SOPS + age for secrets](https://github.com/getsops/sops)

**RLS & multi-tenancy**
- [MakerKit: Supabase RLS production patterns](https://makerkit.dev/blog/tutorials/supabase-rls-best-practices)
- [Supabase pgTAP extended](https://supabase.com/docs/guides/local-development/testing/pgtap-extended)
- [basejump-supabase_test_helpers](https://usebasejump.com/blog/testing-on-supabase-with-pgtap)

**Outbox / composition pattern**
- [AWS: Transactional Outbox pattern](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)
- [Event-Driven.io: Outbox/Inbox delivery guarantees](https://event-driven.io/en/outbox_inbox_patterns_and_delivery_guarantees_explained/)
- [Decodable: Revisiting the Outbox Pattern](https://www.decodable.co/blog/revisiting-the-outbox-pattern)

**Partial reference implementations (no single repo covers > ~40 %)**
- [GivPenjinun/Pet-Sitter-App](https://github.com/GivPenjinun/Pet-Sitter-App) — React + Supabase pet booking, schema worth reading
- [nikijiandani/critter-sitter-app](https://github.com/nikijiandani/critter-sitter-app) — similar domain
- [Headout PWA booking flow teardown](https://uxdesign.cc/entire-checkout-flow-of-a-theatre-event-booking-with-headout-pwa-1c7ae2fd67f) — one-step-per-screen reference

### Origin

This plan was produced from a detailed user-provided technical specification (see `/compound-engineering:ce-brainstorm` session on 2026-04-19; the brainstorm concluded with the user electing to proceed directly to planning without writing a separate brainstorm document). Key decisions carried forward:

1. **Supabase as source of truth; Cal.diy and Invoice Ninja as projections** via outbox/inbox pattern — protects against split-brain.
2. **One Postgres, multiple databases** — RAM-efficient on 8 GB VPS.
3. **PWA-first, Serwist, manifest-scoped owner + walker experiences** — single Next.js build.
4. **Weekly-in-arrears billing, `UNIQUE(household_id, period_start)`** — no double-invoice.
5. **Async report card, not live GPS streaming** — aligns with owner behavior; protects walker autonomy.
6. **Custom booking UI against Cal v2 API, not embed** — product needs recurring / approval flows Cal's widget doesn't model.
