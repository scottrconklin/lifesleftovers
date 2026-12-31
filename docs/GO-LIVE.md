# Go-live checklist

Two stages:

1. **Test site:** a real address, real email, texts and AI, **pretend money** (Stripe test mode). This is the beta.
2. **Real money:** switch Stripe to live once testers like it.

This is a hobby project for now, so there are no target dates.

## Your tasks (test site)

Do these in order. Anything that needs a card, your identity or "I agree" has to be you. Use a password manager and turn on two-factor sign-in for each account.

- [ ] **Domain:** buy `lifesleftovers.com` at Cloudflare Registrar (creates your Cloudflare account too). The two look-alike spellings are optional.
- [ ] **Cloudflare R2:** open R2 in the dashboard and turn it on (asks for a card; the free allowance covers testing).
- [ ] **Supabase:** create an account (free plan).
- [ ] **Vercel:** create an account with your GitHub sign-in (free Hobby plan). The project isn't linked to GitHub; GitHub Actions deploys with a token.
- [ ] **Resend:** create an account (free plan).
- [ ] **Twilio:** create an account and add a small prepaid balance. A trial account can only text numbers you've verified yourself.
- [ ] **Inngest:** create an account (free plan).
- [ ] **Anthropic API:** create a key at https://platform.claude.com, add a small credit and set a monthly spend limit. This is separate from your Claude subscription.
- [x] **Stripe Radar:** choose **Radar Lite** (free) at https://dashboard.stripe.com/settings/plans-and-fees/plans/radar/choose **before January 22, 2027**. Doing nothing means being charged from that date. (Chosen December 30, 2026.)
- [ ] **Fill in `.env.golive`** (below).
- [ ] **Decide on a lock for the test site.** Suggested: none. Keep the address unadvertised and hidden from search engines, so testers aren't asked for two sign-in codes. The alternative is Cloudflare Access (SPEC "Private beta on Vercel").

## Handing over access

Put keys in the file `.env.golive` in the project folder, not in the chat. Git ignores it (the repository is public) and the app never loads it.

| Service | What to create | Where | What it lets the holder do |
| --- | --- | --- | --- |
| Cloudflare | API token: R2 edit, Turnstile edit, and for the domain: DNS, Zone Settings, WAF and Email Routing edit | My Profile → API Tokens → Custom token | Set up this domain and storage |
| Cloudflare R2 | R2 API token (Object Read & Write): gives an access key ID and secret | R2 → Manage API tokens | Read and write photos and backups |
| Supabase | Personal access token | Account → Access Tokens | Everything in your Supabase account |
| Vercel | Access token | Account Settings → Tokens | Deploy and set settings |
| Resend | API key, full access | API Keys | Set up the domain and send email |
| Twilio | Account SID and Auth Token | Console home | Everything in your Twilio account |
| Inngest | Event key and Signing key | Production environment → Keys | Run the site's jobs |
| Anthropic | API key | platform.claude.com → API keys | Spend up to your limit |

Stripe test keys are already in `.env.local`. When setup is finished, revoke the Cloudflare and Supabase tokens; the site doesn't need them to run. **Keep the Vercel token:** automatic deploys use it (repository secret `VERCEL_TOKEN`). If it expires or you replace it, update the secret.

## Claude's tasks (test site)

- [ ] Supabase project in a US East region: migrations, `db:geo`, sign-in settings (site address, Turnstile, the sign-in email, **send through Resend**).
- [ ] R2 buckets for photos and backups: upload rules (CORS) for the site only, a photo address on the domain, raw uploads (`/u/*`) blocked, image resizing on.
- [ ] Resend domain records, and `hello@lifesleftovers.com` forwarded to your inbox.
- [ ] Twilio Verify service; Turnstile keys; web push keys; a new address encryption key (**you save a copy**: without it stored pickup addresses can't be read).
- [ ] Vercel project and all settings, same region as the database, domain connected.
- [ ] Inngest connected; Stripe test webhooks (two: your account and connected accounts).
- [ ] Contact address on the Terms, Privacy and Account pages (they say "write to us" with no address).
- [ ] A hide-from-search-engines switch for the test period.
- [x] Nightly backup secrets, then run it once and restore it. (You add them in GitHub, or give a token with "Secrets" write access to this repository.)
- [x] Automatic deploys: a push to `main` goes live only after the checks pass, and database changes are applied with it.
- [ ] One full cycle on the live address: sign in, verify a phone, list with AI, bid, close, pay, pick up, rate.

## Then invite testers

- [ ] Run the full cycle yourself on your phone.
- [ ] Tell testers the money is pretend and real cards are refused. Any future date and code work. Give each tester a **different** test card (`4242 4242 4242 4242`, `5555 5555 5555 4444`, `4000 0566 5566 5556`, `6011 1111 1111 1117`): accounts that have saved the same card are treated as one person and can't bid on each other's items. For the same reason, each tester uses their own phone or computer.
- [ ] Note what confuses them; fix it (Milestone 10).

## Before real money

- [ ] Stripe: activate the account and Connect in live mode (identity and bank; an individual can do this without an LLC). Confirm Radar is on Lite.
- [ ] Vercel Pro ($20/month): the free plan is for non-commercial use only.
- [ ] A fresh database for live: test-mode saved cards and payout accounts don't work with live keys.
- [ ] Let search engines in (turn `HIDE_FROM_SEARCH` off in Vercel and redeploy); add the sitemap in Google Search Console.
- [ ] Error alerts (Sentry) and, if wanted, the PostHog dashboard (README "Monitoring").
- [ ] Instagram account and announcement; list your own items first.

**Postponed (owner, Dec 28, 2026):** LLC, EIN, business bank account, lawyer review and CPA call. Until then you're personally liable for anything that goes wrong once strangers pay strangers, and Texas may expect sales tax on sales made through the site whether or not there's a company. Revisit if it takes off.

## Monthly costs

Prices checked December 28, 2026; confirm before paying.

| Service | Test site | Live, small | If it grows |
| --- | --- | --- | --- |
| Vercel (hosting) | $0 | $20 | $20 plus usage |
| Supabase (database, sign-in) | $0 | $0 | $25 |
| Cloudflare (storage, images, bot check, email forwarding) | $0 | $0 | $0–10 |
| Resend (email) | $0 | $0 (3,000 a month, 100 a day) | $20 (50,000 a month) |
| Inngest (jobs) | $0 | $0 (50,000 runs and steps a month, then jobs pause) | paid plan; check the price |
| Twilio (about 7¢ per new person verified) | a few dollars once | $1–5 | $10–30 |
| Anthropic (about 0.1¢ per listing) | under $1 | under $1 | $1–5 |
| Sentry, PostHog, web push, GitHub | $0 | $0 | $0 |
| **Total** | **about $0** | **about $25** | **about $80–110** |

Plus the domain, about $10–15 a year.

**Stripe takes its cost out of each sale:** 2.9% + 30¢ per charge, then $2 per seller in any month you pay them, plus 0.25% + 25¢ per payout. No monthly fee with Radar Lite. A $25 sale earns a $2.50 buyer's premium and costs $1.10 to charge. If that's the seller's only payout that month, payout fees are about $2.31 and you lose about $0.90; with several sales per payout you come out ahead.

Things that would push a free plan into a paid one first: more than 100 emails on a busy Closing Night (Resend), and more than 500 MB of data (Supabase). GitHub also pauses scheduled jobs, including the backup, after 60 days with no commits.
