import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getSql } from "@/db/client";
import { placeBid } from "@/server/auctions/service";
import { cleanUpMembers, closedAuction, houstonId, member } from "../../../test/db-fixtures";
import { biddingFlags, dismissFlag } from "./flags";

// Integration: needs `pnpm db:start && pnpm db:migrate && pnpm db:seed`.
vi.mock("@/inngest/client", () => ({ inngest: { send: async () => {} } }));
vi.mock("@/server/realtime/broadcast", () => ({ broadcastAuctionClosed: async () => {} }));

const DOMAIN = "@flags.db-test.local";
let metroId = "";

async function openAuction(sellerId: string): Promise<string> {
  const listingId = randomUUID();
  const auctionId: string = randomUUID();
  await getSql()`
    insert into public.listings (id, seller_id, status, title, category, condition, pickup_zip,
      metro_id, start_price_cents, posted_at)
    values (${listingId}, ${sellerId}, 'live', 'Flag test', 'home-kitchen', 'good', '77494',
      ${metroId}, 100, now())`;
  await getSql()`
    insert into public.auctions (id, listing_id, metro_id, closing_night_date, is_free,
      start_price_cents, current_price_cents, ends_at, scheduled_ends_at)
    values (${auctionId}, ${listingId}, ${metroId}, current_date, false, 100, 100,
      now() + interval '1 day', now() + interval '1 day')`;
  return auctionId;
}

const flagsFor = async (userId: string) =>
  (await biddingFlags()).filter((f) => f.userId === userId).map((f) => f.signal);

describe("bidding flags (database)", () => {
  beforeAll(async () => {
    metroId = await houstonId();
    await cleanUpMembers(DOMAIN);
  });
  afterAll(async () => {
    await cleanUpMembers(DOMAIN);
    await closeDb();
  });

  it("flags a refused bid from an account on the seller's device", async () => {
    const seller = await member(DOMAIN, { name: "Sam Seller" });
    const sock = await member(DOMAIN);
    await getSql()`
      insert into public.user_devices (user_id, device_hash)
      values (${seller}, 'flag-test-device'), (${sock}, 'flag-test-device')`;
    const auctionId = await openAuction(seller);
    expect(
      await placeBid({ auctionId, bidderId: sock, maxCents: 900, deviceHash: "flag-test-device" }),
    ).toEqual({ ok: false, reason: "linked-to-seller" });
    const [flag] = (await biddingFlags()).filter((f) => f.userId === sock);
    expect(flag).toMatchObject({
      signal: "linked",
      sellerName: "Sam Seller",
      evidence: "1 refused bids",
    });
  });

  it("flags a new account bidding only on one seller, and one who keeps losing their auctions", async () => {
    const seller = await member(DOMAIN);
    const fan = await member(DOMAIN);
    for (let i = 0; i < 3; i++) {
      await placeBid({
        auctionId: await openAuction(seller),
        bidderId: fan,
        maxCents: 300,
        deviceHash: null,
      });
    }
    expect(await flagsFor(fan)).toContain("one-seller");

    const runner = await member(DOMAIN);
    const winner = await member(DOMAIN, { card: true });
    for (let i = 0; i < 3; i++) {
      await closedAuction(metroId, seller, {
        bids: [
          [runner, 400],
          [winner, 900],
        ],
      });
    }
    expect(await flagsFor(runner)).toContain("run-up");
    expect(await flagsFor(winner)).not.toContain("run-up");
  });

  it("flags repeat non-payers, and a dismissed flag stays hidden", async () => {
    const admin = await member(DOMAIN);
    const seller = await member(DOMAIN);
    const flake = await member(DOMAIN, { card: true });
    for (let i = 0; i < 2; i++) {
      const { orderId } = await closedAuction(metroId, seller, { bids: [[flake, 500]] });
      await getSql()`
        update public.orders set status = 'cancelled', cancelled_at = now(),
          cancel_reason = 'payment_failed'
        where id = ${orderId}`;
    }
    expect(await flagsFor(flake)).toContain("non-payer");
    await dismissFlag(flake, "non-payer", admin);
    expect(await flagsFor(flake)).not.toContain("non-payer");
  });
});
