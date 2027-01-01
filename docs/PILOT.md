# Pilot: testing the live site with a few people

The test site is up at `https://lifesleftovers.com`, with pretend money, and hidden from search
engines. This file tracks what is left to check, what is broken, and what would be nice.

**To start a session:** open it in this project folder and say "Read docs/PILOT.md and do …". Give
each session one job: a test from "Next up", a bug, or a batch of three to five ideas.

## Rules

- **Keys** are in `.env.golive` and `.env.testsite` (both git-ignored). Load them inside scripts.
  Never print them, put them on a command line, or ask for them in chat.
- **This repository is public.** No keys, account IDs, email addresses, phone numbers or people's
  names in any tracked file.
- **Personal accounts only.** Never use or change a company account, project or credential.
- **Pretend money:** Stripe test keys only. No paid plans or purchases without asking.
- **The hosted database is not the local one.** Print the host before any database command. Never
  run `db:seed` or `db:reset` against the hosted database.
- **A push to `main` goes live** once CI passes. Push only with the owner's go-ahead.
- **Ideas are collected, not built.** "Add to ideas" means one line below. Build one only when the
  owner picks it.
- **Bugs that block testing** are fixed right away. Other bugs go under "Bugs".
- **At the end of a session**, add a log entry: done, learned, left over.

## Next up

### Before Sunday, January 3

- [ ] Write the message to the family member before sending anything: a short but complete
      introduction and primer to the whole site, to be fleshed out with the owner, plus the testing
      steps. It should say that the money is pretend, to use the test card below with any future date
      and code, to use their own phone, and to check spam and "Offers" for emails. Then the owner
      sends it.
- [ ] A family member signs up on their own phone and bids, with the test card
      `5555 5555 5555 4444` (not `4242`, which the first bidder account uses). Bidding against that
      account also checks the outbid notice.
- [ ] List something or bid from a phone, then try "Add to Home screen" and notifications.

### The two test listings (closed early, on December 31)

This finishes task 8 in [GO-LIVE-TASKS.md](GO-LIVE-TASKS.md). Both have sold, so the family member
needs a new listing to bid on.

- [x] Both auctions close on their own, with one order each.
- [x] The winner's saved test card is charged and the winner gets the email.
- [x] The winner sees the pickup address; the two sides agree a pickup time and chat.
- [x] The seller sets up payouts (Stripe test mode). In test mode the bank step shows pretend
      banks: tap "Enter test bank account credentials instead" (routing `110000000`, account
      `000123456789`). Anyone who sells during testing needs to be told this.
- [x] The buyer confirms pickup, which releases the money. The payout itself runs on Mondays,
      $15 minimum (anything smaller goes after 30 days).
- [x] Both sides rate each other.

### After that

- [ ] Revoke the Supabase access token, the Cloudflare setup token and Resend's **full-access** key.
      Keep the Vercel token (deploys use it), the app's sending-only Resend key and the sending-only
      key Gmail uses for `hello@`.
- [ ] Confirm a copy of `ADDRESS_ENCRYPTION_KEY` is saved somewhere safe. Without it, stored pickup
      addresses can't be read.
- [ ] Tick task 8 and add its log entry.
- [ ] Invite testers, with the notes under "Then invite testers" in [GO-LIVE.md](GO-LIVE.md).

## Bugs

- [ ] Leaving a new listing before "Post it" loses the typed address, price, "What's included" and
      size. Only the photos and the AI's fill are saved to the draft.
- [x] The payout run treats a sale as settled 3 days after the charge, but Stripe can take longer
      (test sales charged December 31 are available January 7). The payout then fails, shows the
      seller a failed payout and waits for the next weekly run. (Fixed December 31: the run pays
      only what Stripe says has cleared. Expect the test payout of $18 on Monday, January 11.)

## Ideas

- A page for each seller's live auctions, with one link to post on Facebook, then "Follow" to hear
  when a favorite seller lists more. Plan: [plans/seller-page.md](plans/seller-page.md).
- Instagram and Facebook icons in the footer, once those accounts exist.
- Address suggestions while typing, from a free service. Candidates: Geoapify and PlaceKit (check
  their terms and limits first, and call them from the server).
- Check a pickup address when the listing is saved, with the free US Census geocoder: warn "We
  couldn't find that address. Double-check it?" without blocking the post. Server side only; never
  log the address or store coordinates.
- Real photo suggestions when testing locally (needs an Anthropic key in `.env.local`; about a tenth
  of a cent per listing).
- A bid confirmation email to the bidder (today the only confirmation is on screen).
- Email the seller on every new bid, not just the first (mind Resend's 100 emails a day).
- Show "You're the high bidder" on auction cards in the grid, as the item page does, so there's no
  need to open each one. A card can already carry two badges (the limit), so it needs its own spot.
- Tell the bidder who lost ("Someone else got this one"), with a link to other items.
- Navigation when there are several orders, for buyers and sellers: a way to cycle through them
  ("Next order", or a to-do list) for pickups and ratings, without pressing Back several times each
  time. For pickups, also marking several picked up together.

## Before real money or a public launch

- [ ] Stripe: choose Radar Lite before January 22, 2027, and check Settings → Plans and fees before
      switching to live keys.
- [ ] Stripe live mode: activate the account, verify identity, confirm the Connect details.
- [ ] Ask a lawyer about the terms, including the Texas governing-law line.
- [ ] Watch where emails land. Some have gone to junk or Yahoo's "Offers" tab.
- [ ] Resend's free plan sends 100 emails a day, shared with replies sent as `hello@`.

## Log

Newest last. One entry per session. Setup history is in
[GO-LIVE-TASKS.md](GO-LIVE-TASKS.md#log).

- **Dec 30, 2026, start of the pilot:** file created from the first live test (task 8's log entry
  has the details). Left over: everything under "Next up".
- **Dec 30, 2026, outbid test:** done. A third account, on the owner's own, outbid the second one
  and the outbid email arrived. Learned: an extra test account needs no real phone. Start it in a
  private window the seller has never signed into, stop at the phone check, then mark a fictional
  number (the reserved 555-01XX range) verified by hand in the test database. A bidder gets no
  confirmation email, and the seller is emailed about the first bid on each item only, both as
  designed. Sign-in emails can show as delivered and still be slow to turn up in a filtered inbox.
  Left over: the family member's test on their own phone, and "Add to Home screen" with
  notifications.
- **Dec 31, 2026, closing run:** the two test auctions were moved from January 3 to about 15
  minutes out (both end times changed in the test database, then an `auction/scheduled` event sent
  for each). Seen working: the "ends in an hour" email to the seller and a bidder; a late bid
  extending the close; both sales closing on their own; the winner's card charged, with the paid
  email; the seller's "Sold!" email; the pickup address and offered times on the order. To review:
  the bidder who lost gets no message and sees only "Sold for $X" (no notice is planned in the
  spec). Pickup times still follow the original Closing Night date, an effect of moving only the end
  time. Then, the same day: pickup times, chat both ways, payout setup, "Picked up" on both ($18 in
  the seller's Stripe test balance) and ratings from both sides. Chat messages sent no email and had
  no unread marker, so a "new message" email was added (at most one an hour per chat). Five desktop
  end-to-end tests failed late in one full run and passed when their two files were run again. Left
  over: the bank payout (see the payout bug), then the family member's test with a new listing.
- **Dec 31, 2026, weekly payouts:** sellers are now paid every Monday, a balance under $15 goes
  after 30 days, Payouts shows the expected date and Help explains each step. Left over: check
  that Payouts on the test site shows Monday, January 11, and that the $18 is sent that day.
- **Dec 31, 2026, $2 minimum premium:** raised from $1, because sales of $10 or less lost money
  for a typical seller at any volume. The bid sheet and Help say why. Still 10% from $20 up.
