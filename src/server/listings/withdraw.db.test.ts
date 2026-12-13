import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getSql } from "@/db/client";
import { biddingFlags } from "@/server/admin/flags";
import { placeBid } from "@/server/auctions/service";
import { createFakeGateway } from "@/server/payments/gateway";
import {
  cleanUpMembers,
  closedAuction,
  houstonId,
  member,
  paidSale,
} from "../../../test/db-fixtures";
import {
  withdrawalForAuction,
  withdrawAuction,
  withdrawnListingIds,
  withdrawSale,
} from "./withdraw";

// Integration: needs `pnpm db:start && pnpm db:migrate && pnpm db:seed`.
const sent: Array<{ data: { userId: string; data: { kind: string } } }> = [];
vi.mock("@/inngest/client", () => ({
  inngest: {
    send: async (events: unknown) => {
      for (const e of [events].flat() as typeof sent) sent.push(e);
    },
  },
}));
vi.mock("@/server/realtime/broadcast", () => ({
  broadcastAuctionClosed: async () => {},
  broadcastAuctionUpdate: async () => {},
}));

const DOMAIN = "@withdraw.db-test.local";
const told = (kind: string) =>
  sent.filter((e) => e.data?.data?.kind === kind).map((e) => e.data.userId);

/** A running auction with one bid. */
async function running(seller: string, bidder: string) {
  const made = await closedAuction(await houstonId(), seller, { bids: [[bidder, 1000]] });
  const sql = getSql();
  await sql`delete from public.orders where id = ${made.orderId}`;
  await sql`update public.listings set status = 'live' where id = ${made.listingId}`;
  await sql`update public.auctions set status = 'open', closed_at = null,
    ends_at = now() + interval '1 hour' where id = ${made.auctionId}`;
  return made;
}

const state = async (listingId: string, auctionId: string) => {
  const [row] = await getSql()<{ listing: string; auction: string }[]>`
    select l.status as listing, a.status as auction from public.listings l
    join public.auctions a on a.listing_id = l.id
    where l.id = ${listingId} and a.id = ${auctionId}`;
  return row;
};

describe("withdrawing an item (database)", () => {
  beforeAll(async () => {
    await cleanUpMembers(DOMAIN);
  });
  afterAll(async () => {
    await cleanUpMembers(DOMAIN);
    await closeDb();
  });

  it("ends a running auction with no sale and tells bidders and watchers", async () => {
    const seller = await member(DOMAIN);
    const bidder = await member(DOMAIN, { card: true });
    const watcher = await member(DOMAIN);
    const { listingId, auctionId } = await running(seller, bidder);
    await getSql()`insert into public.watches (user_id, listing_id) values (${watcher}, ${listingId})`;
    const input = { reason: "damaged" as const, note: "A leg snapped." };

    expect(await withdrawAuction(listingId, bidder, input)).toBe("not-allowed");
    expect(
      await withdrawAuction(listingId, seller, { reason: "other", note: "text me 713-555-0100" }),
    ).toBe("contact-details");
    sent.length = 0;
    expect(await withdrawAuction(listingId, seller, input)).toBe("withdrawn");

    expect(await state(listingId, auctionId)).toEqual({ listing: "ended", auction: "cancelled" });
    expect(await withdrawalForAuction(auctionId)).toEqual(input);
    expect(await withdrawnListingIds(seller)).toEqual(new Set([listingId]));
    expect(told("withdrawn").sort()).toEqual([bidder, watcher].sort());
    await expect(
      placeBid({ auctionId, bidderId: bidder, maxCents: 2000, deviceHash: null }),
    ).resolves.toMatchObject({ ok: false });
    expect(await withdrawAuction(listingId, seller, input)).toBe("not-allowed");
  });

  it("refunds a paid buyer in full, once", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const { listingId, auctionId, orderId } = await paidSale(await houstonId(), seller, buyer);
    const deps = { gateway: createFakeGateway() };
    sent.length = 0;

    expect(await withdrawSale(orderId, buyer, { reason: "other" }, deps)).toBe("not-allowed");
    expect(await withdrawSale(orderId, seller, { reason: "lost_or_stolen" }, deps)).toBe(
      "withdrawn",
    );

    const [order] = await getSql()<{ status: string }[]>`
      select status from public.orders where id = ${orderId}`;
    expect(order!.status).toBe("refunded");
    expect(await state(listingId, auctionId)).toMatchObject({ listing: "ended" });
    expect(told("sale_withdrawn")).toEqual([buyer]);
    expect(await withdrawSale(orderId, seller, { reason: "other" }, deps)).toBe("not-allowed");
  });

  it("calls off an unpaid sale without charging or offering it to anyone else", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const runnerUp = await member(DOMAIN, { card: true });
    const { orderId, auctionId } = await closedAuction(await houstonId(), seller, {
      bids: [
        [buyer, 1000],
        [runnerUp, 500],
      ],
    });
    // While the card is being charged, the seller has to wait.
    expect(await withdrawSale(orderId, seller, { reason: "damaged" })).toBe("not-allowed");
    await getSql()`update public.orders set status = 'payment_failed',
      payment_due_at = now() + interval '1 day' where id = ${orderId}`;

    expect(await withdrawSale(orderId, seller, { reason: "damaged" })).toBe("withdrawn");

    const orders = await getSql()<{ status: string; cancel_reason: string }[]>`
      select status, cancel_reason from public.orders where auction_id = ${auctionId}`;
    expect([...orders]).toEqual([{ status: "cancelled", cancel_reason: "seller_withdrew" }]);
  });

  it("flags a seller who keeps withdrawing", async () => {
    const seller = await member(DOMAIN);
    const bidder = await member(DOMAIN, { card: true });
    const flagged = async () =>
      (await biddingFlags()).some((f) => f.userId === seller && f.signal === "withdraws");
    for (const [i, expected] of [false, true].entries()) {
      const { listingId } = await running(seller, bidder);
      expect(await withdrawAuction(listingId, seller, { reason: "unavailable" })).toBe("withdrawn");
      expect(await flagged(), `after ${i + 1}`).toBe(expected);
    }
  });
});
