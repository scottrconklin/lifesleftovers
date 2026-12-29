# Life's Leftovers

Life's leftovers, auctioned locally. Too good to toss. Not worth shipping.

A local, timed-auction marketplace: every auction starts at $1 (or a seller's visible start), ends on a weekly Closing Night, and is picked up locally. Launching in Houston.

- What to build and why: [docs/SPEC.md](docs/SPEC.md)
- Build order and checklists: [docs/MILESTONES.md](docs/MILESTONES.md)
- Approved screens: [docs/design/mockups/](docs/design/mockups/)
- How to work in this repo: [CLAUDE.md](CLAUDE.md)

## Machine setup (once)

Native Windows with Docker Desktop is the supported setup (macOS/Linux work the same way).

1. Install **Node.js 24 LTS**, **pnpm 11** (`corepack enable` or `npm i -g pnpm`), **Git** and **Docker Desktop**. Start Docker Desktop.
2. Install the **Stripe CLI** (only needed for payments work): `winget install Stripe.StripeCli`, then `stripe login` with the test-mode account.
3. Clone the repo and install:

   ```sh
   pnpm install
   pnpm exec playwright install chromium
   ```

The Supabase CLI and Inngest CLI are dev dependencies, so there's nothing else to install globally. The first `pnpm db:start` creates `.env.local` and `supabase/.env` from their committed examples and fills in the local Supabase keys; add test keys for other services as milestones need them.

## Run it

**The quick way:** `pnpm local` starts everything for local testing in one terminal: it starts Docker Desktop if needed, runs `pnpm db:start`, then the app with a phone address (`dev:phone`), the background jobs (`jobs:dev`) and, with real Stripe test cards (`FAKE_CARDS=0`), `stripe:listen`. Lines are labeled `[app]`, `[jobs]` and `[stripe]`; Ctrl+C stops them all (the database keeps running until `pnpm db:stop`). Options: `--built` (the faster, no-freeze phone build), `--lan`, `--no-phone` (just http://localhost:3100), `--no-stripe`. The first time on a fresh clone, run `pnpm db:migrate` and `pnpm db:seed` after it starts the database.

The pieces, one by one:

```sh
pnpm db:start      # Supabase (Postgres+PostGIS, Auth, Realtime, Mailpit) + RustFS (local R2)
pnpm db:migrate    # apply migrations
pnpm db:seed       # load local data: geography, Houston open, fake users (grows each milestone)
pnpm dev           # http://localhost:3100
pnpm jobs:dev      # in another terminal: Inngest dev server (closes auctions; nothing closes without it)
pnpm stripe:listen # in another terminal, when working on payments
```

**Watch a Closing Night in minutes:** set `FAST_CLOCK=1` in `.env.local`, restart `pnpm dev`, keep `pnpm jobs:dev` running, and post a listing. It joins a Closing Night that starts about 10 minutes later and closes one item a minute; watch it at http://localhost:3100/closing-night and in the Inngest dashboard. The seeded auctions stay on next Sunday's real night.

`db:start` also writes the local Supabase keys into `.env.local` (the secret key is the CLI's fixed local key, kept out of committed files so GitHub's secret scanning stays quiet).

**Try it on your phone:** install Cloudflare's free tunnel tool once (`winget install --id Cloudflare.cloudflared`, then open a new terminal), and run `pnpm dev:phone` instead of `pnpm dev`. When it's ready it prints a temporary `https://….trycloudflare.com` address: open that on your phone, on any network (Wi-Fi or mobile data). Sign in with the 6-digit code from the email (find it in Mailpit at http://localhost:54324 on the computer); the email's link points at localhost. The address changes each run and stops working when you press Ctrl+C; while it runs anyone with the link can reach your dev app, so don't share it. On a home network where devices can reach each other, `pnpm dev:phone --lan` skips the tunnel and uses the computer's Wi-Fi address instead. For a longer test session, `pnpm dev:phone --built` builds the whole app once (a minute or two) before serving it: pages open quickly through the tunnel and never freeze while compiling, but code changes need a restart.

**Selling locally:** sign in, verify a phone with `000000`, then tap "Sell an item". Photos go to local storage (RustFS). Without `ANTHROPIC_API_KEY` you fill in the listing yourself; with it, the AI fills it in from the photos and checks it (see the Decisions log for cost). `AI_FAKE=1` in `.env.local` gives canned answers for trying the flow for free.

**Bidding locally:** open any item, tap "Place Bid". The first bid asks for a card: with `FAKE_CARDS=1` (the default until Stripe keys exist) it saves a test "Visa ending 4242" without Stripe. Try a second account in a private window to outbid yourself and watch the price update live. Accounts that share a phone, card or browser can't bid on each other's items.

**Winning and paying locally:** with `FAKE_CARDS=1` all money is pretend. When an auction closes (keep `pnpm jobs:dev` running; `FAST_CLOCK=1` makes it minutes), the winner is charged at once and the item page links to the order: "Picked up" releases the money, "Report a problem" holds it, and the seller's side asks them to set up payouts (the fake "Stripe" comes straight back). To try a failed charge, save "a test card that declines" at your first bid; the order page then lets you save another card and try again. Wins and sales are under Account → Wins and sales; seller money under Account → Payouts.

**Admin and notifications locally:** sign in once, then `pnpm admin:grant you@example.com` makes you an admin; open http://localhost:3100/admin (or Account → Admin) for the moderation queue, bidding flags, members (suspend), metros and areas, "List for a seller", and launch metrics per Closing Night. Notifications need `pnpm jobs:dev` running: emails land in Mailpit (http://localhost:54324), and Account → Notifications turns on web push for that browser (on an iPhone, add the site to the home screen first; push needs https, so use `pnpm dev:phone`). `pnpm db:start` makes your local web push keys. Share links look like `/a/7K3Q9`; add `?utm_source=test` to see where-members-come-from on Admin → Members.

**The wall and landing page locally:** signed out, http://localhost:3100 shows the landing page; Browse (`/browse`) shows the wall. Filters, sort and search live in the URL (`/browse?show=nice&cat=furniture&sort=bids&q=lamp`). Signed in, Home is the wall. On a phone (or a narrow window) you get the bottom tab bar. To check a share card, open `/listings/<id>/opengraph-image`; the sitemap is at `/sitemap.xml`.

**Pickup, chat and ratings locally:** the sell form asks for the street address under the pickup zip (encrypted; `pnpm db:start` gives your machine its own `ADDRESS_ENCRYPTION_KEY`). After a paid win, the order page shows the winner the address with "Open in Maps", the seller's pickup times to pick from, and "Message …" for chat; use a second account in a private window to be the other side. Before the sale, questions go on the listing (try a phone number: it's blocked). After "Picked up", both sides can rate each other. To try "They didn't show" without waiting, pick a time, then move it into the past in Studio (http://localhost:54323, table `orders`, `pickup_starts_at`/`pickup_ends_at`) and reload.

**Real Stripe test cards (when you're ready, free):** create a Stripe account, stay in test mode, and copy the two test keys from Developers → API keys into `.env.local` (`STRIPE_SECRET_KEY=sk_test_…`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_…`), set `FAKE_CARDS=0`, and restart `pnpm dev`. Use card 4242 4242 4242 4242 with any future date and CVC; 4000 0000 0000 0341 saves fine but declines when charged (the failed-charge flow). Turn on **Connect** in the Stripe dashboard (Express accounts) so sellers can set up payouts; in test mode Stripe's form accepts its test values (SSN `000-00-0000`, routing `110000000`, account `000123456789`). For webhooks, install the Stripe CLI and run `pnpm stripe:listen`; copy the `whsec_…` it prints into `STRIPE_WEBHOOK_SECRET` (it forwards connected-account events too). E2E tests always use the fake gateway.

**Trying locations locally:** on the home page, enter `77494` (Katy, Houston, full of seeded auctions), `78701` (Austin: open, but empty) or any other US zip, like `90002`: the first time a zip outside every metro is used, the site makes a metro for it ("Los Angeles, CA"). Seeded members `seller01@seed.lifesleftovers.test` … `seller20@…` have verified phones and home zips across Houston; sign in as them through Mailpit.

**Geography in other environments:** `pnpm db:geo` loads the zip centroids (`data/geo/`) and creates any starter metros and areas that don't exist (`src/server/geo/starter-metros.ts`), then maps every zip. It also loads each zip's town and time zone (`data/geo/zip-places.csv.gz`), which name the metros the site makes by itself. It's safe to run anywhere and never changes a metro that already exists. Every metro is open.

**Signing in locally:** go to http://localhost:3100/sign-in, enter any email, and open the sign-in email in Mailpit (http://localhost:54324). The phone check accepts the code `000000` and sends no text (`ALLOW_DEV_OTP=1`, refused on the production deployment).

`pnpm db:stop` stops the stack and keeps its data; `pnpm db:reset` wipes the local database and reseeds it; `pnpm db:reset --empty` leaves out the fake members and listings, so you can walk through the site as its very first member.

### Local URLs

| What                                                                                        | URL                                                       |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| App                                                                                         | http://localhost:3100                                     |
| Supabase Studio (database browser)                                                          | http://localhost:54323                                    |
| Mailpit (every email the app or Auth sends)                                                 | http://localhost:54324                                    |
| RustFS console (image storage; user `lifesleftovers`, password `lifesleftovers-dev-secret`) | http://localhost:9001                                     |
| Inngest dev dashboard                                                                       | http://localhost:8288                                     |
| Postgres                                                                                    | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |

## Turn on Google sign-in

Email sign-in works out of the box; the "Continue with Google" button appears only once Supabase has Google turned on. About 10 minutes, all free:

1. Go to https://console.cloud.google.com, sign in, and create a project (for example "Life's Leftovers").
2. Open **Google Auth Platform** (APIs & Services → OAuth consent screen) and fill in **Branding**: app name "Life's Leftovers", your support email. Under **Audience**, choose **External**. The default scopes (email, profile, openid) need no Google review.
3. Under **Clients**, create a client of type **Web application**:
   - Authorized JavaScript origins: `http://localhost:3100`
   - Authorized redirect URIs: `http://127.0.0.1:54321/auth/v1/callback` (local Supabase Auth)
   - Later, for production, add `https://lifesleftovers.com` and `https://<project-ref>.supabase.co/auth/v1/callback`.
4. Copy the client ID and secret into `supabase/.env` and turn it on:

   ```sh
   SUPABASE_AUTH_EXTERNAL_GOOGLE_ENABLED=true
   SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=<client id>.apps.googleusercontent.com
   SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=<client secret>
   ```

5. Restart: `pnpm db:stop && pnpm db:start`. The button shows up on the sign-in page within a few minutes.
6. While the Audience is in **Testing**, only the test users you list can sign in; click **Publish app** when you're ready for everyone.

Production: paste the same client ID and secret into the hosted Supabase project (Authentication → Sign In / Providers → Google). The app needs no change.

## Deploying

A push to `main` goes live by itself once the CI checks pass (the `deploy` job in `.github/workflows/ci.yml`): it applies the migrations to the hosted database, deploys to Vercel (which does the build), tells Inngest to re-read the functions and checks that the home page answers. Pull requests never deploy and never see the secrets.

- **Repository secrets** (GitHub → Settings → Secrets and variables → Actions): `BACKUP_DATABASE_URL` (the session pooler; also used by backups), `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`.
- **Migrations run while the old code is still live**, so each one has to work with it: add first, and remove or rename in a later push.
- **After changing a setting in Vercel,** redeploy by re-running the `deploy` job of the newest run (Actions → CI).

## Monitoring and backups (once the site is online)

- **Sentry (free Developer plan):** set `NEXT_PUBLIC_SENTRY_DSN` (and `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` for readable stack traces) in Vercel. Jobs that run out of retries (closing, payments, payouts, notifications) and Stripe webhooks that fail are reported with the tag `critical:true`. In Sentry, create one alert: **Alerts → Create Alert → Issues**, condition "A new issue is created" _or_ "The issue changes state from resolved to unresolved", filter **tag `critical` equals `true`**, action "Send a notification to" your email. Nothing is sent locally.
- **Backups:** add repository secrets `BACKUP_DATABASE_URL` (Supabase → Connect → Session pooler, with `?sslmode=require` on the end), `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `BACKUP_BUCKET` (a private R2 bucket). The "Nightly database backup" workflow then runs every night and keeps 14. Run it once by hand (Actions → Nightly database backup → Run workflow), and now and then prove one restores: point `S3_*` and `BACKUP_BUCKET` in `.env.local` at R2 and run `pnpm db:restore-check` (it leaves out a column setting, `pg_attver`, that only hosted Supabase accepts; a restore by hand into another Postgres has to do the same). Locally, `pnpm db:backup` and `pnpm db:restore-check` use RustFS.
- **PostHog (free tier):** set `NEXT_PUBLIC_POSTHOG_KEY` (and `NEXT_PUBLIC_POSTHOG_HOST` for the EU cloud) in Vercel. The server sends four events, in production only: `listing_posted` (`closingNightDate`, `isFree`, `isLot`, `firstListing`), `bid_placed` (`auctionId`, `leading`), `auction_closed` (`closingNightDate`, `outcome`, `bids`, `bidders`, `priceCents`) and `order_paid` (`totalCents`). They carry ids and counts only. For the launch dashboard (**Dashboards → New dashboard**), add these insights:
  - **Listings per Closing Night:** Trends, `listing_posted`, total count, broken down by `closingNightDate`.
  - **Sell-through:** Trends, `auction_closed`, broken down by `outcome` (or a formula: sold ÷ all).
  - **Bidders per item:** Trends, `auction_closed`, property value average of `bidders`.
  - **Repeat sellers:** Trends, `listing_posted`, broken down by `firstListing`, unique users.

  The same numbers, computed from the database, are on the admin **Launch metrics** tab (`/admin/metrics`), which also works locally.

## Checks

```sh
pnpm lint && pnpm typecheck && pnpm test && pnpm test:db && pnpm test:e2e
```

- `pnpm test`: unit tests (Vitest), no services needed.
- `pnpm test:db`: database integration tests; needs `db:start` and `db:migrate`.
- `pnpm test:e2e`: Playwright on mobile and desktop Chromium. It builds the app and serves it on port **3200**, so it won't collide with `pnpm dev` on 3100. Sign-in tests need the local stack (`db:start` + `db:migrate`) and read their emails from Mailpit; test users are deleted afterwards. It also starts its own Inngest dev server on port **8298** (beside any `pnpm jobs:dev`), so closing tests really are closed by the closing job.

GitHub Actions runs the same checks on every push (`.github/workflows/ci.yml`).

## Troubleshooting

- **Port 3100 is taken:** the app runs on 3100 (not Next's usual 3000, so it can run beside other projects). Supabase Auth redirects, `pnpm jobs:dev` and `pnpm stripe:listen` all expect 3100, so stop whatever else is on it.
- **`supabase start` fails:** make sure Docker Desktop is running. `pnpm exec supabase status` shows what's up.
- **Emails don't arrive:** they never leave your machine locally; look in Mailpit at http://localhost:54324.
- **`DATABASE_URL is not set`:** run `pnpm db:start` (it creates `.env.local`), or copy `.env.example` to `.env.local`.
- **`supabase start` says `auth.external.google.enabled ... is not true or false`:** `supabase/.env` is missing; `pnpm db:start` recreates it from `supabase/.env.example`.
- **Pages reload over and over in the dev server** (the terminal repeats `Compiled in …ms` and the same GET): a Next.js bug where Turbopack's on-disk dev cache outlives a changed `NEXT_PUBLIC_` value ([next.js#100267](https://github.com/vercel/next.js/issues/100267)). `next.config.ts` turns that cache off (`turbopackFileSystemCacheForDev: false`), so it shouldn't happen; keep it off until a Next.js upgrade fixes the bug. If it ever does, stop the app, delete the `.next/dev` folder, and start again.
