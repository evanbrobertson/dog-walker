# Dog Walker Platform

A self-hosted dog-walking platform built as a Next.js PWA on top of Cal.diy (scheduling), Invoice Ninja (billing + Stripe), and Supabase (Postgres / Auth / Storage). Single Docker Compose stack, one VPS, one domain — composes mature open-source for the commodity layers and builds the product (domain model + owner experience) on top.

Full design: [`docs/plans/2026-04-19-001-feat-dog-walker-platform-plan.md`](docs/plans/2026-04-19-001-feat-dog-walker-platform-plan.md).

## Quickstart (local dev)

```bash
# 1. Install prerequisites: Node 22+, pnpm 10+, Docker
node --version   # >=22
pnpm --version   # >=10
docker --version

# 2. Install JS deps
pnpm install

# 3. Start local Postgres (plus optional Supabase services)
pnpm db:up

# 4. Apply migrations + seed data
pnpm db:migrate
pnpm db:seed

# 5. Run the Next.js app
pnpm dev                # → http://localhost:3000
```

See [`docs/OPERATIONS.md`](docs/OPERATIONS.md) for deploy, backup, secret rotation, and incident response.

## Repo layout

```
apps/
  web/                     # Next.js 14+ App Router (marketing + owner PWA + walker PWA + admin)
infra/
  docker-compose.dev.yml   # Minimal dev stack (Postgres only by default)
  docker-compose.yml       # Full production stack (Caddy + Supabase + Cal + IN + web)
  Caddyfile
supabase/
  migrations/              # Numbered SQL migrations (drizzle-kit + handwritten RLS)
  seed.sql                 # Dev seed data
  tests/                   # pgTAP tests for RLS policies
docs/
  plans/                   # Implementation plans
  brainstorms/             # Brainstorm docs
  OPERATIONS.md
```

## Architecture (one-liner)

**Supabase is the source of truth.** Cal.diy and Invoice Ninja are projections kept in sync via a transactional outbox. Webhooks land in a deduplicated inbox. End users never see Cal or IN admin UIs.

## Implementation status

- [x] Phase 0 — Infrastructure & scaffolding
- [x] Phase 1 — Domain model, RLS, admin
- [x] Phase 2 — Booking flow + marketing site
- [x] Phase 3 — Owner PWA
- [x] Phase 4 — Walker PWA (GPS, offline queue, photos, report submission)
- [x] Phase 5 — Billing cron, materialization, webhook processor, systemd timers
- [x] Phase 6 — Polish (error/not-found pages, health probe, sitemap, analytics hook)

**Next step:** walk through [`TASKS.md`](TASKS.md) — it's the ordered punch list of the external accounts, API keys, DNS records, and physical devices I couldn't provision from here.

Full design: [`docs/plans/2026-04-19-001-feat-dog-walker-platform-plan.md`](docs/plans/2026-04-19-001-feat-dog-walker-platform-plan.md).

## License

Source-available under your chosen terms — defaults not set. Add a `LICENSE` file before distributing.
