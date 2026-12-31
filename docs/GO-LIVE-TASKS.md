# Test site setup: one task per session

The accounts in [GO-LIVE.md](GO-LIVE.md) are created. This file splits the rest into tasks small
enough for one Claude Code session each. Do them in order.

**To run a task:** open a new session in this project folder and paste that task's prompt. When it
finishes, the session ticks the box, adds a note to the [log](#log), and you close it.

| Done | Task | Needs |
| --- | --- | --- |
| [x] | 1. Database | nothing |
| [x] | 2. Cloudflare: photos, bot check, email forwarding | nothing |
| [x] | 3. Email, texts and sign-in | 1, 2 |
| [x] | 4. Code changes: contact address, hide from search | nothing |
| [x] | 5. Vercel: project, settings, first deploy | 1–4 |
| [x] | 6. Scheduled jobs and Stripe notifications | 5 |
| [x] | 7. Automatic deploys and backups | 6 |
| [ ] | 8. Full run on the live site | 7 |

## Rules for every session

Read this section, your task and the whole log before doing anything.

- **Keys** are in `.env.golive` (git-ignored). Load them inside scripts. Never print them, put them
  on a command line that gets logged, or ask for them in chat.
- **Test-site settings** collect in `.env.testsite` (git-ignored), one line per variable, using the
  names in `.env.example`. Task 5 uploads them to Vercel. Add to the file; don't overwrite it.
- **This repository is public.** No keys, account IDs or email addresses in any tracked file,
  including this one.
- **Personal accounts only.** Never use or change any company account, project or credential.
- **Pretend money:** Stripe test keys only. No paid plans or purchases without asking.
- **The local database is separate.** Before any database command, print the host it will use
  (never the password). Never run `db:seed` or `db:reset` against the hosted database.
- Settings that only the owner can change (dashboard clicks, verification emails, GitHub secrets):
  give short, exact steps and wait.
- Check your own work against the service (read it back) before ticking the box.
- **When done:** tick the box, add a log entry (done / learned / left over), and tell the owner
  which task is next. Commit only this task's files. Push only if your task's prompt says so.

## Facts

- Address: `https://lifesleftovers.com` (registered at Cloudflare; DNS there).
- Database: Supabase project `lifesleftovers-test`, US East, Data API off (keep it off).
- Vercel: Hobby plan, token is limited to one team, **not** linked to GitHub. Deploys use the
  token. The commit author on this repo matches the Vercel account.
- Cloudflare: `CLOUDFLARE_API_TOKEN` is for setup (DNS, zone settings, WAF, Turnstile, R2, email
  routing). The R2 keys are object read/write only, so they can't list or create buckets.
- Twilio: upgraded, prepaid, auto-recharge off.
- Decided: the test site has no login lock. It is unadvertised and hidden from search engines.
- Google sign-in stays off (the button hides itself). Apple sign-in was dropped.

## Task 1: Database

```
Do Task 1 in docs/GO-LIVE-TASKS.md. Read its rules and log first. You have my go-ahead to create
the tables and load the area data in the hosted Supabase test database.
```

- Apply the Drizzle migrations (`db:migrate`) and load geography (`db:geo`) using the **session
  pooler** (port 5432; the direct host is IPv6 only). Get the pooler details from the Management
  API with `SUPABASE_ACCESS_TOKEN`.
- Check that the scripts really use that database and not `.env.local`.
- Verify: PostGIS in `extensions`, every `public` table has row-level security on, areas and zip
  codes are loaded.
- Add to `.env.testsite`: `DATABASE_URL` (**transaction** pooler, port 6543; check the app works
  with it), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
  `SUPABASE_SECRET_KEY`.

## Task 2: Cloudflare

```
Do Task 2 in docs/GO-LIVE-TASKS.md. Read its rules and log first. You have my go-ahead to set up
storage, DNS, the bot check and email forwarding in my Cloudflare account.
```

- R2 buckets `listings-test` and `backups-test` (private).
- Photo address on a subdomain (suggest `img.lifesleftovers.com`) for the listings bucket only.
  Block `/u/*` there with a WAF rule (raw uploads must never be public); leave `r2.dev` off.
- CORS on the listings bucket: `https://lifesleftovers.com` only, with what the signed upload
  needs (see `src/lib/client` and `src/server/images`).
- Turn on image transformations for the zone and check a `/cdn-cgi/image/...` URL works.
- Turnstile widget for the domain.
- Email Routing: `hello@` forwards to `FORWARD_EMAIL_TO`. The owner clicks a verification email.
- Add to `.env.testsite`: `S3_ENDPOINT`, `S3_REGION=auto`, `S3_ACCESS_KEY_ID`,
  `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`, `BACKUP_BUCKET`, `NEXT_PUBLIC_IMAGE_BASE_URL`,
  `IMAGE_TRANSFORMS=cloudflare`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`.
- Verify with a test object: upload with the R2 keys, load it from the photo address, confirm a
  `u/` object is blocked, delete both.

## Task 3: Email, texts and sign-in

```
Do Task 3 in docs/GO-LIVE-TASKS.md. Read its rules and log first. You have my go-ahead to set up
sending in Resend (with its DNS records), a Twilio Verify service, and the Supabase sign-in
settings.
```

- Resend: add the domain, create its DNS records in Cloudflare, wait for "verified". Keep the
  email-forwarding records intact. Make a **sending-only** key for the app and Supabase.
- Twilio: create the Verify service.
- Supabase Auth: site URL and redirect URLs for the live address; Turnstile as the bot check;
  custom SMTP through Resend from `hello@`; the sign-in email from
  `supabase/templates/sign-in.html` (match `supabase/config.toml` for the other auth settings, but
  keep sensible production rate limits).
- Add to `.env.testsite`: `RESEND_API_KEY`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`,
  `TWILIO_VERIFY_SERVICE_SID`.
- Send one test email to the owner. Don't send test texts; Task 8 covers them.

## Task 4: Code changes

```
Do Task 4 in docs/GO-LIVE-TASKS.md. Read its rules and log first. You have my go-ahead to change
the code, commit and push to main.
```

- Show `hello@lifesleftovers.com` on the Terms, Privacy and Account pages ("write to us" has no
  address today).
- A hide-from-search switch (an environment variable, off by default): `robots.txt` disallows
  everything and pages send `noindex`. Add it to `.env.example`, `src/lib/env.ts`, and set it on in
  `.env.testsite`.
- Tests, a Decisions log row, lint, typecheck, unit and DB tests, then push and check CI.
  `docs/GO-LIVE-TASKS.md` may still be uncommitted; include it.

## Task 5: Vercel and first deploy

```
Do Task 5 in docs/GO-LIVE-TASKS.md. Read its rules and log first. You have my go-ahead to create
the Vercel project, upload its settings, connect lifesleftovers.com and deploy the test site.
```

- Create project `lifesleftovers`, functions in `iad1` (next to the database). No GitHub link.
- Generate a new `ADDRESS_ENCRYPTION_KEY` and a web push key pair
  (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`). Ask the owner to save a copy of the
  encryption key from the file; without it stored addresses can't be read.
- Add to `.env.testsite`: `APP_URL`, the Stripe **test** keys from `.env.local`,
  `ANTHROPIC_API_KEY`, the Inngest keys. Make sure `FAKE_CARDS`, `FAST_CLOCK`, `ALLOW_DEV_OTP`,
  `AI_FAKE`, `NO_IP_RATE_LIMITS` and `INNGEST_DEV` are unset or off.
- Upstash (rate limits) has no account; the app falls back to in-memory limits, which are weak on
  serverless. Tell the owner and offer the free tier; don't block on it.
- Upload the variables (production), add the domain and its DNS records, deploy from a clean
  `main`.
- Verify: home page, a sign-in email arrives, photos address set, `robots.txt` disallows all.

## Task 6: Scheduled jobs and Stripe notifications

```
Do Task 6 in docs/GO-LIVE-TASKS.md. Read its rules and log first. You have my go-ahead to connect
Inngest and create the Stripe test webhooks.
```

- Register `https://lifesleftovers.com/api/inngest` with Inngest; confirm the functions and the
  5-minute closing sweep run.
- Two Stripe **test** webhooks to `/api/webhooks/stripe`: one for the platform account and one for
  "Events on Connected accounts". Read the route to decide which events go where (the list is in
  the `stripe:listen` script). Set `STRIPE_WEBHOOK_SECRET` and `STRIPE_CONNECT_WEBHOOK_SECRET`
  in `.env.testsite` and Vercel, redeploy, and check a delivery succeeds.

## Task 7: Automatic deploys and backups

```
Do Task 7 in docs/GO-LIVE-TASKS.md. Read its rules and log first. You have my go-ahead to change
the GitHub workflows, commit and push to main.
```

- After CI passes on `main` only: apply migrations to the hosted database, then deploy to Vercel
  with the token. Pull requests and forks must never see the secrets.
- The repo's push token can't write secrets. Give the owner the exact list to add under GitHub →
  Settings → Secrets and variables → Actions, including the backup ones named at the top of
  `.github/workflows/backup.yml`.
- Run the backup once and prove it restores (`db:restore-check`; README "Monitoring and backups").
- Update GO-LIVE.md: Vercel isn't linked to GitHub, and its token is **kept** (deploys need it).

## Task 8: Full run

```
Do Task 8 in docs/GO-LIVE-TASKS.md. Read its rules and log first, then walk me through testing
the live site on my phone, one step at a time, and fix what breaks.
```

- Sign in, verify a phone (first real text), list an item with AI (first real run of
  `src/server/ai/listing-ai.ts`), bid from a second account, close, pay with `4242…`, message,
  pick up, rate.
- Make the owner an admin (`admin:grant` against the hosted database).
- Finish: revoke the Supabase and Cloudflare setup tokens (and Resend's full-access key), and give
  the owner the notes for testers from GO-LIVE.md.

## Owner reminders

- Stripe: choose **Radar Lite** before January 22, 2027, or be charged from that date.
- Vercel: the token that deploys use expires December 29, 2027. Make a new one before then and
  update `VERCEL_TOKEN` in `.env.golive` and in the GitHub secrets.

## Log

Newest last. One entry per session.

- **Dec 29, 2026, account setup:** all accounts created. Checked from `.env.golive`: Supabase
  (database connects, no tables yet), Vercel (no projects), Cloudflare setup token and R2 keys,
  Resend (no domain yet), Twilio (upgraded), Anthropic (a test request to `claude-haiku-5-5`
  worked), Inngest (both production keys accepted). Nothing has been set up inside any of them.
- **Dec 29, 2026, task 1 (database):** done. All 23 migrations applied and geography loaded through
  the session pooler: PostGIS in `extensions`, 30 `public` tables, all with row-level security,
  4 metros, 17 areas (only Houston has areas), 33,791 zip codes, no users or listings. Data API
  still off. The four database and Supabase settings are in `.env.testsite`; both API keys work, and
  the app ran locally against the transaction pooler. Learned: the database password in
  `.env.golive` contains `#` and is unquoted, so Node's `.env` loaders cut it short; read that line
  as written. In `.env.testsite` it is URL-encoded inside `DATABASE_URL`, which also has
  `sslmode=require` (keep it, or the connection is not encrypted). Migrations need the same address
  on port 5432. Left over: nothing.
- **Dec 29, 2026, task 2 (Cloudflare):** done. Private buckets `listings-test` and `backups-test`
  (`r2.dev` off on both); photos at `img.lifesleftovers.com` (listings bucket only); upload CORS for
  `https://lifesleftovers.com` only (PUT, `content-type`); image transformations on; Turnstile
  widget (managed); Email Routing on, `hello@` forwarding, destination already verified. The ten
  storage and Turnstile settings are in `.env.testsite`. Checked with test images, since deleted: a
  browser-style signed upload works, `p/` loads and resizes, raw `u/` uploads get 403 directly,
  through the resize address and with encoded paths, and the backup bucket refuses reads without
  keys. Learned: the one WAF custom rule also has to cover `/cdn-cgi/image/`, which can name a
  raw upload as its source. Uploads are allowed from the bare domain only, so task 5 should redirect
  `www` to it, and must keep the `img`, `MX` and `TXT` records. Left over: forwarding has not been
  tried with a real message (the owner can email `hello@` from another address).
- **Dec 29, 2026, task 3 (email, texts, sign-in):** done. Domain verified in Resend (US East);
  records added for it plus a monitor-only `_dmarc`, email-forwarding records unchanged. A
  sending-only key for the app and Supabase, and a Twilio Verify service (6 digits), are in
  `.env.testsite`. Supabase Auth: live site and redirect addresses, Turnstile, Resend SMTP from
  `hello@`, the sign-in email, 6-digit codes, 30 emails an hour, one a minute per address,
  authenticator-app MFA off. Checked with Resend's test inbox (test accounts since deleted):
  requests without a real bot check are refused; first and returning sign-ins arrive from `hello@`
  and both the link token and the code work. One test email to the owner was delivered. Learned:
  Twilio refuses an apostrophe in the service name, so texts say "Lifes Leftovers"; "Confirm
  email" stays on (Decisions log). Left over: the link in the email leads nowhere until task 5; no
  text has been sent (task 8). The app calls Supabase from the server, so Supabase's per-address
  limits (30 sign-in requests and 30 code checks in 5 minutes) are shared by visitors; raise them,
  and the hourly email limit, if a busy day hits them.
- **Dec 29, 2026, task 4 (code changes):** done. Terms, Privacy and Account show
  `hello@lifesleftovers.com` (Terms had no "write to us" line, so it has a new Questions section;
  Terms and Privacy are dated December 29). New switch `HIDE_FROM_SEARCH`, set to 1 in
  `.env.testsite`: robots.txt disallows everything and every response sends
  `X-Robots-Tag: noindex, nofollow` (checked on a local build). Learned: it is read at build time,
  so task 5 must upload it before the first deploy, and changing it needs a redeploy. While it is
  on, link previews in apps that obey robots.txt may be blank. Left over: nothing.
- **Dec 29, 2026, task 5 (Vercel and first deploy):** done. Project `lifesleftovers` (`iad1`, Node 24, no GitHub link), 29
  production settings, `lifesleftovers.com` with `www` redirecting to it (DNS only; photo and email
  records unchanged). New address encryption and web push keys are in `.env.testsite`. Checked: home
  and other pages load, robots.txt disallows everything, responses say `noindex`, the database
  answers, the photo address is set, no server errors logged; the owner signed in on the live site
  with the emailed message. Learned: deploy with `vercel deploy
  --prod` from a fresh clone of `main`, so the local key files can't be uploaded; the CLI takes
  `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` from the environment. Secrets are stored as
  "sensitive" (they can't be read back), so task 7 must let Vercel do the build, not build in CI.
  `ENABLE_EXPERIMENTAL_COREPACK=1` is set for pnpm. Upstash is not needed: rate limits are in
  Postgres (Decisions log). The project's `.vercel.app` address is also public (hidden from search
  too; uploads and the bot check are set up for the real domain only). Until task 6 the Stripe
  webhook answers 500 ("secret not configured"). Left over: the owner saving a copy of the
  encryption key.
- **Dec 29, 2026, task 6 (jobs and Stripe notifications):** done. Inngest is registered at
  `/api/inngest`; on the live site the smoke job ran and all three sweeps ran on schedule, the
  5-minute closing sweep twice. Two Stripe test webhooks on `/api/webhooks/stripe`: platform (card
  saved, charge succeeded and failed, refund) and connected accounts (account updated, payout paid
  and failed). Their secrets are in `.env.testsite` and Vercel; redeployed (same commit). A real
  test event through each was delivered and handled, and a forged signature gets 400; the test
  customer and seller account are deleted. Learned: nothing re-syncs Inngest after a deploy, so
  task 7 must send `PUT /api/inngest` after each one. A Vercel redeploy through its API picks up
  changed settings. **Left over, fix before testers:** with no traffic the sweeps use about 1,540
  Inngest executions a day (each run and each `step.run` counts), 46,000 to 48,000 a month of the
  free 50,000, and jobs pause at the limit, so auctions would stop closing. Fewer steps per sweep
  would fix it.
- **Dec 29, 2026, task 7 (automatic deploys and backups):** done. A push to `main` that passes CI
  now applies migrations, deploys to Vercel, re-syncs Inngest and checks the home page (the
  `deploy` job in `ci.yml`; README "Deploying"). The owner added the eight repository secrets. The
  first deploy from GitHub succeeded (no migrations were waiting, so none has run from there yet);
  afterwards the home page loaded, the site was still hidden from search and the Stripe webhook
  refused a forged signature. The backup was run from GitHub and restored locally (1 account, 1
  member, no listings or orders). Learned: hosted Supabase dumps carry a column setting,
  `pg_attver`, that other Postgres servers reject, so `db:restore-check` now leaves it out. Check
  workflow runs through the public GitHub API, not `gh`, whose sign-in here is not a personal one.
  Left over: the Inngest usage problem from task 6, still to fix before testers.
- **Dec 29, 2026, before task 8 (Inngest usage):** fixed. The sweeps run without steps, so an idle
  month costs about 16,000 executions instead of 47,000 (a unit test holds it under 20,000), and
  the charge and notification jobs cost one each instead of two. Checked against a local Inngest
  server: every changed job ran as a single execution, and the closing sweep closed an overdue
  auction, which queued its charge and notices. Database tests now get 20 seconds: one timed out on
  GitHub at 5 and blocked a deploy. Left over: nothing; a look at Inngest's usage page after a day
  would confirm the live rate.
- **Dec 30, 2026, task 8 (full run), first part:** not finished; the box stays unticked. Done on the
  live site: sign-in, the first real text, listing with AI (also from the phone's camera), the owner
  made admin, bids from a second account, questions, and a contact form message answered as
  `hello@` from Gmail (through a sending-only Resend key). Fixed and deployed on the way: sign-in
  says to check spam and can resend; the top bar updates after saving a profile; the AI fills
  "What's included" and form errors name the field; photos open full screen with arrows; the tab
  bar shows on your own listing; question links open at the questions; Closing Night shows the whole
  photo; new footer and Help page; wording no longer says Houston. Learned: Twilio only texts other
  numbers once its compliance profile is approved, and it refused a Google Voice number, so the
  second account's phone was marked verified by hand in the test database. Accounts that share a
  saved card or a device can't bid on each other's items. Some emails land in junk or Yahoo's
  "Offers" tab. With `FAST_CLOCK=1` in `.env.local`, one end-to-end test fails; run with
  `FAST_CLOCK=0`. Left over: closing, payment, pickup, chat, payouts, ratings and revoking the setup
  keys, all tracked in [PILOT.md](PILOT.md).

