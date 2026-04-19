# OPERATIONS

Runbook for the Dog Walker platform. Covers local dev, deploy, backups, common ops tasks, and incident response.

> This document should grow with experience. If you fix something that took > 15 minutes to figure out, add a runbook entry.

---

## Local development

```bash
pnpm install
pnpm db:up                # Postgres (multi-db) on localhost:54322
pnpm db:migrate
pnpm db:seed
pnpm dev                  # Next.js on http://localhost:3000
```

Reset local DB from scratch:

```bash
pnpm db:reset
```

Run RLS tests (requires pgTAP extension — installed automatically by the init script):

```bash
pnpm db:test
```

## Production deploy (Hetzner VPS)

**First-time provisioning**
1. Create Hetzner CPX31 with Ubuntu LTS, add SSH key.
2. `ufw allow 22,80,443/tcp && ufw enable`.
3. Point A/AAAA records for `@`, `www`, `cal`, `billing`, `db` at VPS IP.
4. Install Docker: <https://docs.docker.com/engine/install/ubuntu/>.
5. Copy `infra/.env` (decrypted from SOPS) onto the box.
6. `docker compose -f infra/docker-compose.yml up -d`.
7. Verify Caddy obtained certs for all subdomains (`docker compose logs caddy | grep 'certificate obtained'`).
8. Rotate ALL Supabase demo secrets (JWT secret, anon key, service-role key, Studio password) before opening to the internet.
9. Run `pnpm db:migrate` against the remote DB.

**Subsequent deploys** (via GitHub Actions on merge to `main`):
```bash
ssh deploy@vps 'cd dog-walker && git pull && docker compose pull && docker-rollout web'
```

## Backups

Nightly `pg_dump` of all databases → Backblaze B2.

**Test a restore** (do this before every production launch and quarterly after):
```bash
# On a scratch VPS or local
aws s3 cp s3://dogwalker-backups/YYYY-MM-DD.sql.gz . --endpoint https://s3.us-west-001.backblazeb2.com
gunzip -c YYYY-MM-DD.sql.gz | psql -U postgres postgres
# Verify row counts match expectation
```

## Common tasks

### Manually trigger weekly billing

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://walkingbusiness.com/api/cron/bill-weekly
```

### Force standing-order materialization

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://walkingbusiness.com/api/cron/materialize
```

### Reset a user's password (magic-link only — no passwords stored)

```sql
-- connect to supabase_auth DB
DELETE FROM auth.identities WHERE user_id = 'THE_UUID';
DELETE FROM auth.users WHERE id = 'THE_UUID';
-- user re-registers via booking flow or direct magic-link request
```

### Rotate Supabase secrets

1. Generate new JWT secret (32+ chars random).
2. Update `infra/.env`, re-encrypt with SOPS.
3. `docker compose up -d` to restart services with new env.
4. **Every existing JWT becomes invalid**; users must re-auth.

### Tail logs

```bash
docker compose logs -f caddy web
docker compose logs -f --tail=100 realtime   # common RAM-blowout suspect
```

### Inspect outbox backlog

```sql
SELECT aggregate_type, op, attempts, last_error, created_at
FROM outbox_events
WHERE delivered_at IS NULL
ORDER BY created_at DESC
LIMIT 50;
```

### Replay a failed outbox event

```sql
UPDATE outbox_events SET attempts = 0, last_error = NULL WHERE id = 'THE_UUID';
```

The drain worker picks it up on next tick.

## Monitoring

- **Uptime Kuma** on same VPS monitors all subdomains + a synthetic booking ping.
- **Container health**: `docker compose ps` shows health status.
- **Supabase Realtime OOM**: watch `docker stats realtime` — if RSS consistently > 800 MB, something is wrong. `mem_limit: 1g` kills it cleanly; restart_policy brings it back.

## Incident response

| Symptom | First action |
|---|---|
| Site down, all subdomains show Caddy self-signed cert | Check `caddy_data` volume is mounted. Rate-limit risk — wait 1 h before forcing renewal. |
| Sunday billing didn't run | Check cron systemd timer on VPS. Trigger manually (see above). Double-billing is prevented by UNIQUE constraint. |
| Owner reports "didn't get push" | Check `push_subscriptions` row exists; check `webhook_events` for delivery attempt; check `/api/push/debug` endpoint. iOS push requires home-screen install — confirm owner did that step. |
| Walker reports "walk wouldn't start" | Check `outbox_events` for stuck rows. Check browser console in walker PWA. Confirm JWT isn't expired. |
| Duplicate invoice created | Check `BillingCycle` UNIQUE constraint is still in place (`\d+ billing_cycles`). This should not happen — report as bug. |
| `Realtime` container keeps OOMing | Reduce subscribed tables; increase `mem_limit` only as last resort. Investigate what's publishing. |

## Contacts

- **Operator**: (owner of the business)
- **On-call**: same person for now
- **Hosting**: Hetzner support
- **Payments**: Stripe dashboard (accessed via Invoice Ninja admin)

## Escalation

For urgent infra issues (VPS unreachable): Hetzner rescue console → boot into recovery → mount disk → `docker compose up`. If disk is hosed, restore from latest B2 backup on a fresh VPS (expected recovery time: ~60 min).
