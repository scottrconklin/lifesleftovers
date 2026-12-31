# Plan: a seller's page, and following a seller

Written for: the owner, and the session that builds it. **Not built yet.**

## Why

- A seller can post one link ("here's what I just listed") on Facebook or in a text, and it shows
  their auctions as a group.
- A buyer can get back to a favorite seller and hear when that seller lists more.

The two halves stand alone, so build them in two steps. The seller's page comes first: it helps with
the first Closing Night and needs no notifications.

## Step 1: the seller's page

**Address:** `/s/7K3Q9`. A short code per member, made the first time it's needed, the same way item
links work (`/a/7K3Q9`). It doesn't change when the member renames themselves.

**What's on it**

- The seller's name, initials circle, ratings and the phone-verified shield, as on the item page.
- Their live auctions as the usual wall cards, grouped by Closing Night ("Ends Sunday, Jan 10"),
  ending soonest first.
- Cards show the area name, plus the distance when the visitor has shared a location. The radius
  doesn't apply: someone who follows a link sees everything.
- Nothing live: "Nothing up right now", with a link to Browse.
- No account needed. Sold and ended items are left off.

**How people get there**

- On an item page, the seller's name becomes a link: "See all 6 from Dana L."
- **Share my auctions** on Your listings and on the member's own seller page, and offered again
  after "Posted!".

**Sharing on Facebook**

- The link preview is one picture with up to four cover photos, the name, the count and when bidding
  ends.
- Facebook doesn't let a site fill in the text of a post. So the button offers **Copy message**:
  "I've listed 12 things on Life's Leftovers. Bidding ends Sunday at 7 pm." plus the link. On a
  phone it can also open the share sheet.
- Facebook keeps old previews. The shared link carries the Closing Night date
  (`/s/7K3Q9?night=2027-01-10`) so each week's post gets a fresh one. Confirm this with Facebook's
  Sharing Debugger.
- Shared links are tagged (`utm_source=share`), so the admin metrics show what they bring in.

**Under the hood**

- One new column, `users.public_code` (unique), and a migration.
- A query for one seller's live listings in open metros, built like `nearbyLiveListings`.
- A new page, its share image, and the share button. Reuses `ListingCard`, `Avatar`, ratings and
  the short-code alphabet.

**Done when**

- [ ] A signed-out visitor sees all of a seller's live auctions, and no drafts, listings in review,
      removed, cancelled, sold or ended items.
- [ ] A suspended or deleted member's page says "not found".
- [ ] The page never shows an address, zip code, phone number or email address.
- [ ] The item page links to the seller's page.
- [ ] Share my auctions copies a tagged link and the message.
- [ ] A shared link shows the preview picture in Facebook.

## Step 2: follow a seller

- A **Follow** button on the seller's page and beside the seller on the item page. It needs sign-in
  only: no phone check, no card.
- Followed sellers are listed on the Watching page, with a way to unfollow.
- **One notice per seller per Closing Night, never one per item.** It goes out after the seller has
  posted nothing new for two hours: "Dana L. listed 8 new things". Relists don't count.
- Email and push, with its own on/off switch in Account.
- Under the hood: a `follows` table (follower, seller), a new notification kind, and a debounced
  Inngest job keyed by seller.

**Done when**

- [ ] A member can follow and unfollow, and can't follow themselves.
- [ ] A seller posting ten items in an hour sends each follower one notice.
- [ ] A retried job sends nothing twice.
- [ ] Turning the switch off stops the notices.

## Things to know before building

- **The test site blocks preview fetchers.** `HIDE_FROM_SEARCH=1` makes `robots.txt` disallow
  everything, so Facebook previews may be blank there, for item links too. To test them, let
  Facebook's fetcher (`facebookexternalhit`) through while keeping search engines out.
- **A seller's page gathers one household's things in one place.** Addresses stay hidden, but
  visitors can see how much is for sale in one area under one name.
- **Email sign-ins have no name.** Ask for one before the first share, or the page reads "A
  neighbor".
- **Email volume.** The free plan sends 100 a day, which follower notices would share with receipts.
- When built, add it to `SPEC.md` with a Decisions log row, and add a line to the privacy page.

## Decided by the owner (Dec 30, 2026)

- Every seller's page is public, with no switch to turn it on. Item pages already show the name.
- Sold items are left off for now. Ratings cover the track record.
- Sellers don't see how many followers they have, for now.
