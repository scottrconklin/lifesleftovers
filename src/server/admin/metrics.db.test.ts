import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getSql } from "@/db/client";
import { createFakeGateway } from "@/server/payments/gateway";
import {
  cleanUpMembers,
  closedAuction,
  houstonId,
  member,
  paidSale,
} from "../../../test/db-fixtures";
import { launchMetrics } from "./metrics";

// Integration: needs `pnpm db:start && pnpm db:migrate && pnpm db:seed`.
vi.mock("@/inngest/client", () => ({ inngest: { send: async () => {} } }));
vi.mock("@/server/realtime/broadcast", () => ({ broadcastAuctionClosed: async () => {} }));
vi.mock("@/server/payments/deps", async (original) => {
  const real = await original<typeof import("@/server/payments/deps")>();
  return { ...real, gatewayFrom: () => createFakeGateway() };
});

const DOMAIN = "@metrics.db-test.local";
// Far-future nights, so they're the newest in the table and no other data shares them.
const FIRST = "2099-01-04";
const SECOND = "2099-01-11";
let metroId = "";

beforeAll(async () => {
  metroId = await houstonId();
  await cleanUpMembers(DOMAIN); // leftovers from an interrupted run
});

afterAll(async () => {
  await cleanUpMembers(DOMAIN);
  await closeDb();
});

describe("launch metrics", () => {
  it("counts listings, sell-through, bidders, money and repeat sellers per Closing Night", async () => {
    const seller = await member(DOMAIN);
    const newcomer = await member(DOMAIN);
    const [b1, b2] = [await member(DOMAIN, { card: true }), await member(DOMAIN, { card: true })];

    // Night one: one sale with two bidders, not paid yet.
    await closedAuction(metroId, seller, {
      bids: [
        [b1, 500],
        [b2, 800],
      ],
      closingNightDate: FIRST,
    });
    // Night two: the same seller sells again (paid), and a newcomer's item is still open.
    await paidSale(metroId, seller, b1, { closingNightDate: SECOND });
    const listingId = randomUUID();
    await getSql()`
      insert into public.listings (id, seller_id, status, title, category, condition, pickup_zip,
        metro_id, is_free, start_price_cents, closing_night_date, posted_at)
      values (${listingId}, ${newcomer}, 'live', 'Metrics lamp', 'home-kitchen', 'good', '77494',
        ${metroId}, false, 100, ${SECOND}, now())`;
    await getSql()`
      insert into public.auctions (listing_id, metro_id, closing_night_date, is_free,
        start_price_cents, current_price_cents, ends_at, scheduled_ends_at)
      values (${listingId}, ${metroId}, ${SECOND}, false, 100, 100, now() + interval '1 day',
        now() + interval '1 day')`;

    const rows = await launchMetrics(2);
    expect(rows.map((r) => r.night)).toEqual([SECOND, FIRST]);
    const [second, first] = rows;

    expect(first).toMatchObject({
      items: 1,
      open: 0,
      sold: 1,
      unsold: 0,
      avgBidders: 2,
      soldCents: 600, // second-highest max plus one increment
      paidCents: 0,
      sellers: 1,
      repeatSellers: 0,
    });
    expect(second).toMatchObject({
      items: 2,
      open: 1,
      sold: 1,
      avgBidders: 0.5,
      soldCents: 100,
      sellers: 2,
      repeatSellers: 1,
    });
    // $1 won, plus the $1 minimum buyer's premium.
    expect(second!.paidCents).toBe(200);
  });
});
