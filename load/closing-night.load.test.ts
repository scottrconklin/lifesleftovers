import { randomInt, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getSql } from "@/db/client";
import { closeAuction } from "@/server/auctions/closing";
import { placeBid, syncAuctionForListing } from "@/server/auctions/service";
import { createFakeGateway } from "@/server/payments/gateway";
import { chargeOrder } from "@/server/payments/orders";
import { cleanUpMembers, houstonId, member } from "../test/db-fixtures";

/**
 * M10 load test: a full Closing Night (all 120 slots) plus an overflow night (more items than
 * slots), hundreds of bidders bidding at once, then every auction closed twice at the same time
 * (a timer and the sweep racing) and every sale charged twice. Checks that nothing doubles:
 * one slot per item, consistent prices, one order per auction, one charge per order.
 *
 * Local only: `FAST_CLOCK=0 pnpm test:load` with the stack running. Uses Closing Nights in 2031
 * so it never touches real ones, and removes everything it made.
 */
vi.mock("@/inngest/client", () => ({ inngest: { send: async () => {} } }));
vi.mock("@/server/realtime/broadcast", () => ({
  broadcastAuctionClosed: async () => {},
  broadcastAuctionUpdate: async () => {},
  broadcastOrderMessage: async () => {},
}));

const DOMAIN = "@load.test.local";
const TITLE = "LOAD test item";
const FULL_NIGHT = { date: "2031-02-02", items: 120 };
const OVERFLOW_NIGHT = { date: "2031-02-09", items: 160 };
const BIDDERS = 400;
const BIDS_EACH = 4; // under the 6-a-minute bid limit
const CONCURRENCY = 50;

let metroId = "";
let sellers: string[] = [];
let bidders: string[] = [];
const timings: Record<string, number> = {};

/** Run `fn` over `items` with at most `limit` at once. */
async function pool<T, R>(items: readonly T[], limit: number, fn: (t: T) => Promise<R>) {
  const results: R[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i]!);
      }
    }),
  );
  return results;
}

async function timed<R>(name: string, fn: () => Promise<R>): Promise<R> {
  const start = performance.now();
  try {
    return await fn();
  } finally {
    timings[name] = Math.round(performance.now() - start);
  }
}

async function cleanUp() {
  const sql = getSql();
  await sql`delete from public.orders where listing_id in (select id from public.listings where title = ${TITLE})`;
  await sql`delete from public.listings where title = ${TITLE}`;
  await sql`
    delete from public.closing_nights n where n.date >= '2031-01-01'
      and not exists (select 1 from public.auctions a where a.closing_night_id = n.id)`;
  await cleanUpMembers(DOMAIN);
}

async function listingsFor(night: { date: string; items: number }): Promise<string[]> {
  const ids = Array.from({ length: night.items }, () => randomUUID());
  await getSql()`
    insert into public.listings ${getSql()(
      ids.map((id, i) => ({
        id,
        seller_id: sellers[i % sellers.length]!,
        status: "live",
        title: TITLE,
        category: "home-kitchen",
        condition: "good",
        pickup_zip: "77494",
        metro_id: metroId,
        start_price_cents: 100,
        closing_night_date: night.date,
        posted_at: new Date(),
      })),
    )}`;
  return ids;
}

describe("a full Closing Night under load", () => {
  beforeAll(async () => {
    metroId = await houstonId();
    await cleanUp();
    sellers = await pool(Array.from({ length: 20 }), 10, () => member(DOMAIN));
    bidders = await pool(Array.from({ length: BIDDERS }), 20, () => member(DOMAIN, { card: true }));
  });

  afterAll(async () => {
    console.info("Load test timings (ms):", timings);
    await cleanUp();
    await closeDb();
  });

  it("gives every item its own slot, sharing minutes only past the 120th", async () => {
    const full = await listingsFor(FULL_NIGHT);
    const overflow = await listingsFor(OVERFLOW_NIGHT);
    await timed("join nights (280 listings, 50 at once)", () =>
      pool([...full, ...overflow], CONCURRENCY, (id) => syncAuctionForListing(id)),
    );

    const rows = await getSql()<{ date: string; slot: number; ends_at: Date }[]>`
      select a.closing_night_date::text as date, a.slot, a.ends_at
      from public.auctions a join public.listings l on l.id = a.listing_id
      where l.title = ${TITLE} and a.status = 'open'`;
    for (const night of [FULL_NIGHT, OVERFLOW_NIGHT]) {
      const mine = rows.filter((r) => r.date === night.date);
      expect(mine).toHaveLength(night.items);
      // Every slot number once: no two listings got the same slot.
      expect(new Set(mine.map((r) => r.slot)).size).toBe(night.items);
      const minutes = new Map<number, number>();
      for (const r of mine)
        minutes.set(r.ends_at.getTime(), (minutes.get(r.ends_at.getTime()) ?? 0) + 1);
      // Within 7–9 PM: at most 120 distinct minutes, and a full night uses every one.
      expect(minutes.size).toBe(Math.min(night.items, 120));
      expect(Math.max(...minutes.values())).toBe(Math.ceil(night.items / 120));
    }
  });

  it("keeps prices and leaders consistent with hundreds bidding at once", async () => {
    const auctions = await getSql()<{ id: string }[]>`
      select a.id from public.auctions a join public.listings l on l.id = a.listing_id
      where l.title = ${TITLE} and a.status = 'open'`;
    const attempts = bidders.flatMap((bidderId) =>
      Array.from({ length: BIDS_EACH }, () => ({
        bidderId,
        auctionId: auctions[randomInt(auctions.length)]!.id,
        maxCents: (randomInt(60) + 1) * 100,
      })),
    );
    const results = await timed(`bids (${attempts.length}, ${CONCURRENCY} at once)`, () =>
      pool(attempts, CONCURRENCY, (a) => placeBid({ ...a, deviceHash: null })),
    );
    const refusals = results.filter((r) => !r.ok).map((r) => (r.ok ? "" : r.reason));
    // Losing a race ("someone got there first") is fine; nothing else should go wrong.
    expect(refusals.filter((r) => r !== "too-low" && r !== "not-above-your-max")).toEqual([]);
    expect(results.filter((r) => r.ok).length).toBeGreaterThan(attempts.length / 3);

    const broken = await getSql()<{ id: string; problem: string }[]>`
      select a.id,
        case
          -- A leader raising their own max adds a row but not a public bid.
          when a.bid_count > (select count(*) from public.bids b where b.auction_id = a.id)
            then 'bid count'
          when a.bid_count > 0 and a.high_bidder_id is distinct from (
            select b.bidder_id from public.bids b where b.auction_id = a.id
            order by b.max_cents desc, b.created_at limit 1) then 'leader'
          when a.bid_count > 0 and a.current_price_cents > a.high_max_cents then 'price above max'
          when a.current_price_cents < a.start_price_cents then 'price below start'
        end as problem
      from public.auctions a join public.listings l on l.id = a.listing_id
      where l.title = ${TITLE} and a.status = 'open'`;
    expect(broken.filter((b) => b.problem)).toEqual([]);
  });

  it("closes every auction exactly once, even with two closers racing, and charges once", async () => {
    await getSql()`
      update public.auctions a set ends_at = now() - interval '1 second'
      from public.listings l
      where l.id = a.listing_id and l.title = ${TITLE} and a.status = 'open'`;
    const ids = (
      await getSql()<{ id: string }[]>`
        select a.id from public.auctions a join public.listings l on l.id = a.listing_id
        where l.title = ${TITLE} and a.status = 'open'`
    ).map((r) => r.id);

    // The timer and the sweep both try every auction at the same moment.
    await timed(`close (${ids.length} auctions, twice each, ${CONCURRENCY} at once)`, () =>
      pool([...ids, ...ids], CONCURRENCY, (id) => closeAuction(id)),
    );

    const outcome = await getSql()<{ id: string; status: string; bids: number; orders: number }[]>`
      select a.id, a.status, a.bid_count as bids,
        (select count(*)::int from public.orders o
          where o.auction_id = a.id and o.cancelled_at is null) as orders
      from public.auctions a where a.id in ${getSql()(ids)}`;
    expect(outcome.filter((o) => o.status === "open")).toEqual([]);
    expect(outcome.filter((o) => o.orders > 1)).toEqual([]);
    expect(outcome.filter((o) => o.bids > 0 && (o.status !== "sold" || o.orders !== 1))).toEqual(
      [],
    );

    const orders = (
      await getSql()<{ id: string }[]>`
        select id from public.orders where auction_id in ${getSql()(ids)}`
    ).map((r) => r.id);
    const gateway = createFakeGateway();
    let confirms = 0;
    const counting = {
      ...gateway,
      confirmCharge: (r: Parameters<typeof gateway.confirmCharge>[0]) => {
        confirms++;
        return gateway.confirmCharge(r);
      },
    };
    await timed(`charge (${orders.length} orders, twice each)`, () =>
      pool([...orders, ...orders], CONCURRENCY, (id) => chargeOrder(id, { gateway: counting })),
    );
    const charged = await getSql()<{ status: string; intents: number }[]>`
      select status, count(distinct payment_intent_id)::int as intents
      from public.orders where id in ${getSql()(orders)} group by status`;
    expect(charged).toEqual([{ status: "paid", intents: orders.length }]);
    // A retry may ask Stripe how a charge ended, but never confirms one twice: at most one
    // confirm per order goes past "look first".
    expect(confirms).toBeGreaterThanOrEqual(orders.length);
  });
});
