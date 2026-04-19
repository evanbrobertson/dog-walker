# systemd timers

Four recurring jobs on the VPS:

| Timer | Cadence | What it does |
|---|---|---|
| `dogwalker-drain` | every 60 s | Drains `app.outbox_events` → Cal.com + Invoice Ninja API calls |
| `dogwalker-inbox` | every 60 s | Processes `app.webhook_events` → updates BillingCycle status, walks on Cal cancels |
| `dogwalker-materialize` | nightly 02:00 | Expands StandingOrders → concrete Walk rows for the next 14 days |
| `dogwalker-billing` | Sunday 22:00 | Creates weekly BillingCycles + enqueues Invoice Ninja invoice-creation events |

## Install

```bash
# 1. Env file — MUST match the app's CRON_SECRET
sudo install -d -m 0700 /etc/dogwalker
sudo install -m 0600 dogwalker-cron.env.example /etc/dogwalker/cron.env
sudo vim /etc/dogwalker/cron.env   # set CRON_SECRET + DOGWALKER_BASE_URL

# 2. Unit files
sudo install -m 0644 dogwalker-*.service /etc/systemd/system/
sudo install -m 0644 dogwalker-*.timer /etc/systemd/system/
sudo systemctl daemon-reload

# 3. Enable & start
for unit in drain inbox materialize billing; do
  sudo systemctl enable --now dogwalker-$unit.timer
done

# 4. Verify
systemctl list-timers 'dogwalker-*'
sudo journalctl -u dogwalker-drain.service -n 50 --no-pager
```

## Operations

- **Force a run**: `sudo systemctl start dogwalker-billing.service`
- **Watch logs**: `sudo journalctl -fu dogwalker-drain.service`
- **Disable**: `sudo systemctl disable --now dogwalker-billing.timer`

## Notes

- All timers are idempotent via `UNIQUE` constraints (see `supabase/migrations/0002_schema.sql`).
  Running the billing job twice on the same Sunday is a no-op, not a double-charge.
- Timers use `OnCalendar` (wall-clock) except `drain` and `inbox` which use `OnUnitActiveSec`
  so they run every 60 s regardless of clock drift.
- `RandomizedDelaySec=5min` on the daily timers spreads out load if multiple VPSes share a DB.
- `Persistent=true` ensures a missed run (e.g. VPS reboot on Sunday 22:00) fires on boot.
