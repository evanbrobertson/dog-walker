# TASKS — things I can't do for you

Ordered by when you'll hit them. Each task says **what to do**, **where to paste the result**, and **why** — so you can skip around if something's already done.

Anything I _could_ do is already done. Anything I _couldn't_ do (account signup, payment, physical hardware, decisions) is listed here.

---

## 0 · VAPID keys (done — paste these in)

I generated a keypair for you. Put these in `apps/web/.env.local` (dev) and `infra/.env` (prod):

```dotenv
NEXT_PUBLIC_VAPID_PUBLIC_KEY=BCnO0fukURLn1IZchs30NeP3Csjy-SDR6vp5zop1aYGJdgCjiXAfyvkk8EONDjVQWUZ_sUO7cNO78y_ozxLw-z0
VAPID_PRIVATE_KEY=fXQtcbL9jQebhKi-TsEsumspzDrnQoMN1Jmvj_SRRiU
VAPID_SUBJECT=mailto:YOUR_EMAIL@example.com
```

Change `VAPID_SUBJECT` to your real contact email. Push providers reject `localhost:`, `http://`, and unset subjects — a real `mailto:` or `https://` is required.

Regenerate later with `node -e "console.log(require('web-push').generateVAPIDKeys())"` — **note:** rotating these invalidates every existing subscription, so every installed PWA will need to re-opt-in. Do it once at launch, then leave them alone.

---

## 1 · Hetzner VPS

- [ ] **Sign up** at <https://www.hetzner.com/cloud> → create a **CPX31** (4 vCPU, 8 GB, 160 GB SSD, ≈ €13-15/mo).
- [ ] **Add your SSH public key** in the Hetzner console before you create the server. If you skip this you'll get a root password by email instead — less safe.
- [ ] **Note the IPv4 address**. You'll use it in §2.
- [ ] **First SSH** + base hardening:
  ```bash
  ssh root@YOUR_IPV4
  adduser deploy
  usermod -aG sudo deploy
  rsync -a ~/.ssh/ /home/deploy/.ssh/ && chown -R deploy:deploy /home/deploy/.ssh
  sed -i 's/^#*PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config
  sed -i 's/^#*PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
  systemctl restart ssh
  ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp && ufw enable
  ```
- [ ] **Install Docker**: follow <https://docs.docker.com/engine/install/ubuntu/> as the `deploy` user.

---

## 2 · Domain + DNS

- [ ] **Register a domain** (Namecheap / Porkbun / Cloudflare Registrar — ~$10-15/yr).
- [ ] **Decide the subdomain layout**. Default in `infra/Caddyfile`:
  - `walkingbusiness.com` + `www.walkingbusiness.com` → Next.js (public)
  - `cal.walkingbusiness.com` → Cal.diy admin (basic-auth)
  - `billing.walkingbusiness.com` → Invoice Ninja admin (basic-auth)
  - `db.walkingbusiness.com` → Supabase Studio (basic-auth)
- [ ] **Edit `infra/Caddyfile`** — replace every `walkingbusiness.com` with your domain.
- [ ] **Set A records** at your registrar for the apex + each subdomain above, pointing at the VPS IPv4.
- [ ] **(Recommended) Cloudflare** in front: free tier, 5 min setup. Set the DNS records to **Proxy status = DNS only** for now — Caddy needs direct HTTP-01 challenges. Can flip to proxied later once issued.

---

## 3 · Email provider for magic-link login

This is what unblocks the "log in to the app" step in your test walkthrough. Without it, GoTrue never sends the magic link.

Pick **one**:

- [ ] **Resend** (<https://resend.com>) — free tier 3,000/mo, 100/day. Simplest DX.
- [ ] **Postmark** (<https://postmarkapp.com>) — 100/mo free, $15/mo for 10k. Best deliverability.
- [ ] **Amazon SES** — cheapest at scale, most setup.

Whichever you pick:
- [ ] **Add a sending domain** (your domain from §2) and **add the SPF + DKIM DNS records** they give you.
- [ ] **Grab the SMTP credentials** (host, port, user, pass).
- [ ] **Paste into `infra/.env`**:
  ```dotenv
  SMTP_HOST=smtp.resend.com           # or smtp.postmarkapp.com
  SMTP_PORT=587
  SMTP_USER=resend                    # or your Postmark server token
  SMTP_PASS=re_YOUR_API_KEY           # or your Postmark server token
  SMTP_ADMIN_EMAIL=hello@yourdomain.com
  SMTP_SENDER_NAME=Dog Walker
  ```

**Test it before trusting it**: after the stack is up, go to `/login` → submit your email → check the inbox. Check Postmark's "Message Streams → Activity" (or Resend's "Emails" log) to confirm delivery.

---

## 4 · Map tiles

**Do not ship against `tile.openstreetmap.org`** — the policy bans prefetching/heavy use and you'll get 429'd mid-walk. Pick one:

- [ ] **MapTiler** (<https://www.maptiler.com>) — free tier: 100k tile requests/mo. More than enough.
- [ ] **Stadia Maps** (<https://stadiamaps.com>) — free tier: non-commercial only. Great maps.

Grab the API key and paste into `apps/web/.env.local` + `infra/.env`:

```dotenv
NEXT_PUBLIC_MAPTILER_KEY=YOUR_KEY_HERE
```

The Report Card's Leaflet map picks up this env automatically (see `components/report-card/route-map.tsx:28`).

---

## 5 · Backup storage (Backblaze B2)

- [ ] **Sign up** at <https://www.backblaze.com/cloud-storage>. Free tier: 10 GB.
- [ ] **Create an application key** with "Read and Write" to a new bucket called `dogwalker-backups`.
- [ ] **Note the S3-compatible endpoint** — it's the value shown next to "S3 API" in the bucket settings (e.g., `s3.us-west-001.backblazeb2.com`).
- [ ] **On the VPS**, install `rclone` or `awscli` and write a nightly `pg_dumpall` → B2 script. The runbook entry is in `docs/OPERATIONS.md` (Backups section) — you'll just need to paste the B2 endpoint + keys.

**Important**: **test a restore** before launch. An untested backup is a fiction.

---

## 6 · Deploy the stack on the VPS

Once §1-§5 are done:

- [ ] **Clone the repo** onto the VPS as the `deploy` user.
- [ ] **Create `infra/.env`** by copying `infra/.env.example` and filling in:
  - The SMTP block (§3)
  - `NEXT_PUBLIC_SITE_URL=https://yourdomain.com`
  - `POSTGRES_PASSWORD` — a long random string
  - `SUPABASE_JWT_SECRET` — 32+ chars random (`openssl rand -hex 32`)
  - `SUPABASE_ANON_KEY` + `SUPABASE_SERVICE_ROLE_KEY` — rotate the demo values by regenerating JWTs against your new `SUPABASE_JWT_SECRET` (Supabase's [self-hosting docs § "API Keys"](https://supabase.com/docs/guides/self-hosting/docker#generate-api-keys))
  - `SUPABASE_DASHBOARD_USER` + `SUPABASE_DASHBOARD_PASSWORD` — change from defaults
  - `CRON_SECRET` — `openssl rand -hex 32`
  - VAPID keys from §0
  - Map key from §4
- [ ] **Boot the stack**:
  ```bash
  docker compose -f infra/docker-compose.yml up -d postgres
  # wait for the multi-DB init script to finish (~10s)
  docker compose -f infra/docker-compose.yml up -d
  ```
- [ ] **Apply migrations** from your laptop, pointing at the VPS:
  ```bash
  DATABASE_URL="postgres://postgres:YOUR_PASS@YOUR_VPS_IP:5432/app" \
    pnpm --dir apps/web db:migrate
  ```
  (Open port 5432 temporarily in UFW, or SSH-tunnel: `ssh -L 5432:localhost:5432 deploy@YOUR_VPS_IP`.)
- [ ] **Verify Caddy obtained certs** for all 4 subdomains:
  ```bash
  docker compose -f infra/docker-compose.yml logs caddy | grep 'certificate obtained'
  ```

### Subtask — encrypt the secrets

Don't commit `infra/.env`. Options:

- [ ] **SOPS + age** (recommended, what `docs/OPERATIONS.md` references). Encrypt once, commit the encrypted file, decrypt on deploy:
  ```bash
  sops --encrypt --age <YOUR_AGE_PUBKEY> infra/.env > infra/.env.sops.yaml
  ```
- **Alternative**: keep `infra/.env` in a password manager, never in git. Whatever stops you from pasting secrets in Slack.

---

## 7 · Cal.diy setup

The `cal` container is in `infra/docker-compose.yml` but it boots empty. You need to complete its setup wizard once:

- [ ] **After `docker compose up`, visit `https://cal.yourdomain.com`** (basic-auth first — that user/pass is in `infra/Caddyfile`; generate a hash with `docker run --rm caddy caddy hash-password --plaintext 'YOUR_PASS'`).
- [ ] **Complete the Cal.com setup wizard**: admin email, password, time zone, default availability.
- [ ] **Generate an API key** in Cal.diy: Settings → Developer → API Keys → "Create".
- [ ] **Paste into `infra/.env`**:
  ```dotenv
  CAL_API_URL=https://cal.yourdomain.com/api/v2
  CAL_API_KEY=cal_live_xxxxxxxxxxxxx
  ```
- [ ] **Configure a webhook in Cal**: Settings → Developer → Webhooks → URL = `https://yourdomain.com/api/webhooks/cal`. Subscribe to `BOOKING_CREATED`, `BOOKING_REQUESTED`, `BOOKING_CANCELLED`, `BOOKING_RESCHEDULED`. Copy the secret into `CAL_WEBHOOK_SECRET`.
- [ ] **Sync your ServiceTypes to Cal event types**: after the app is running, go to `/admin/services` and (TODO: I left the "Push to Cal" button for you — it's listed in the admin Services page as a Cal-synced badge; the actual button needs a one-line server action. I'll finish this once you have a working Cal instance and can confirm the v2 `/event-types` endpoint behaves as documented).

---

## 8 · Invoice Ninja setup

Same pattern:

- [ ] **Visit `https://billing.yourdomain.com`** (basic-auth).
- [ ] **Complete the Invoice Ninja setup wizard**: admin account, company info, currency (CAD or whatever).
- [ ] **In Settings → Account Management → API Tokens**, generate a token.
- [ ] **Paste into `infra/.env`**:
  ```dotenv
  INVOICE_NINJA_BASE_URL=https://billing.yourdomain.com
  INVOICE_NINJA_API_TOKEN=YOUR_TOKEN
  ```
- [ ] **Configure the webhook**: Settings → Subscriptions (the docs call it "API Webhooks" in some UIs) → add a subscription for `invoice.paid`, `invoice.late`, `invoice.sent` pointing at `https://yourdomain.com/api/webhooks/invoice-ninja?secret=YOUR_SHARED_SECRET`. Put that same shared secret in `INVOICE_NINJA_WEBHOOK_SECRET`.

---

## 9 · Stripe (inside Invoice Ninja)

- [ ] **Stripe account** (<https://stripe.com>) — no fees to create.
- [ ] **Verify your business + bank account** — this takes 1-2 days for Stripe to approve.
- [ ] **In Invoice Ninja** → Settings → Online Payments → Add Stripe. Paste the Stripe **publishable + secret API keys** from <https://dashboard.stripe.com/apikeys>.
- [ ] **Test flow** with Stripe's test card (`4242 4242 4242 4242`) before flipping to live mode.

Once this is done, every Invoice Ninja invoice email will include a "Pay now" button that drops into Stripe Checkout.

---

## 10 · Systemd timers

After the web app is reachable on your domain:

- [ ] **SCP the unit files**:
  ```bash
  scp infra/systemd/*.{service,timer} deploy@YOUR_VPS:/tmp/
  scp infra/systemd/dogwalker-cron.env.example deploy@YOUR_VPS:/tmp/
  ```
- [ ] **Install them**:
  ```bash
  ssh deploy@YOUR_VPS
  sudo install -d -m 0700 /etc/dogwalker
  sudo install -m 0600 /tmp/dogwalker-cron.env.example /etc/dogwalker/cron.env
  sudo vim /etc/dogwalker/cron.env   # set CRON_SECRET (must match infra/.env) + BASE_URL
  sudo install -m 0644 /tmp/dogwalker-*.service /etc/systemd/system/
  sudo install -m 0644 /tmp/dogwalker-*.timer /etc/systemd/system/
  sudo systemctl daemon-reload
  for unit in drain inbox materialize billing; do
    sudo systemctl enable --now dogwalker-$unit.timer
  done
  systemctl list-timers 'dogwalker-*'
  ```

Runbook: `infra/systemd/README.md`.

---

## 11 · Analytics + uptime (optional, recommended)

- [ ] **Plausible** (<https://plausible.io>) — $9/mo hosted, or self-host on the same VPS via `docker compose`. Set these env vars in `infra/.env`:
  ```dotenv
  NEXT_PUBLIC_PLAUSIBLE_DOMAIN=yourdomain.com
  NEXT_PUBLIC_PLAUSIBLE_HOST=https://plausible.yourdomain.com
  ```
  The `<Plausible />` component already lives in `app/layout.tsx` — it renders nothing until these are set.
- [ ] **Uptime Kuma** — also docker-composable on the same VPS. Add a monitor for `https://yourdomain.com/api/health` every 60s; add monitors for `cal.`, `billing.`, `db.` too.

---

## 12 · Legal pages

Can't write these for you — too jurisdiction-specific.

- [ ] **Terms of Service** — use [Termly](https://termly.io/), [iubenda](https://www.iubenda.com/), or a lawyer. Add a `/terms` page to `apps/web/app/(marketing)/terms/page.tsx`.
- [ ] **Privacy Policy** — same tooling, same place: `/privacy`.
- [ ] **Liability waiver** specific to dog walking — ask a lawyer. Pet-care businesses have a thin layer of extra legal exposure (bites, escapes, injuries in care). Worth the ~$200-400 for a real waiver.
- [ ] **Add both links to the marketing footer** (`apps/web/app/(marketing)/layout.tsx` line ~32).

---

## 13 · Physical-device smoke test

Can't do this from here — needs your actual devices:

- [ ] **iPhone** — open `https://yourdomain.com/app` in **Safari** (not Chrome on iOS — different browser engine, different story). Tap share sheet → "Add to Home Screen". Confirm:
  - Report card renders (photo + map polyline)
  - Install prompt banner disappears after A2HS
  - Camera-capture works for photo upload (test `/walker` if you made yourself a walker)
  - Push subscribe button appears and asks permission
  - After subscribe: trigger a walk report and confirm the push arrives even when app is closed
- [ ] **Android phone** — same flow in Chrome. A2HS banner should appear natively.
- [ ] **Desktop Chrome / Firefox** — verify hover/focus states look right at `lg` breakpoints.
- [ ] **Mid-walk signal-loss test**: walker PWA, airplane mode on mid-walk, take 2 photos, end walk, submit report. Airplane mode OFF. Within a few seconds the report should appear in the owner's `/app/walks`.

---

## 14 · Design assets (placeholders today)

These are cosmetic but matter for launch:

- [ ] **Favicon + touch icons** — I wrote `apps/web/public/icons/README.md` listing the 7 PNGs the manifest expects. Use [realfavicongenerator.net](https://realfavicongenerator.net) with a 1024×1024 source.
- [ ] **OG / social-preview image** — 1200×630 PNG at `apps/web/public/og.png`, then add `openGraph.images` to the metadata in `apps/web/app/layout.tsx`.
- [ ] **Hero photo** for the marketing home — replace the `🐕` emoji block in `app/(marketing)/page.tsx`. A real dog photo (ideally one of the dogs you'll be walking) lifts the page more than anything else here.

---

## 15 · Closed beta

- [ ] **2-3 friends with dogs.** Tell them it's a beta.
- [ ] **Run one real week end-to-end**: book → walk → report → Sunday billing → payment. Watch `/admin/sync-health` for drift.
- [ ] **Fix what breaks.** Write up anything surprising in a `docs/learnings/YYYY-MM-DD-beta-findings.md`.
- [ ] **Only then**: public launch.

---

## Known gaps I noticed but didn't fix

These are small, would be nice, not blocking:

- [ ] **ServiceType → Cal event-type "Push to Cal" button in /admin/services** — I ran out of certainty about Cal.diy's exact v2 `/event-types` payload shape. Wire this when you have a live Cal instance to poke at.
- [ ] **Invoice Ninja invoice.overdue cron** — the `invoice.overdue` event fires on IN's own daily scheduler. If yours isn't running (a common self-host misconfig), our reconciliation cron won't help either. Worth verifying their scheduler is enabled during Cal/IN setup.
- [ ] **Walker role dev bypass** — right now, `/walker/**` routes require a JWT with `user_role=walker`, which means you need GoTrue + a signed-in walker user. Testing locally without auth needs either (a) the supabase profile running + a walker sign-in, or (b) the SQL impersonation trick in `docs/OPERATIONS.md`. Not a code gap, just a dev-ergonomics note.
- [ ] **Image optimization for walk photos** — I used plain `<img>` for walk-photo URLs (Supabase Storage signed URLs + the dev `/uploads/` fallback). Next.js `<Image>` would give you responsive sizing and AVIF, but needs the Supabase domain in `images.remotePatterns` in `next.config.mjs`. One-line fix once you know the actual domain.

---

## When you get stuck

Send me:
- The command you ran
- The error message (full text)
- Which task number you're on

I'll pick back up from there.
