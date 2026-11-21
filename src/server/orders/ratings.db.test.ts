import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getSql } from "@/db/client";
import { createFakeGateway } from "@/server/payments/gateway";
import { confirmFreePickup, confirmPickup } from "@/server/payments/orders";
import {
  cleanUpMembers,
  closedAuction,
  houstonId,
  member,
  paidSale,
} from "../../../test/db-fixtures";
import { myRating, rateOrder, reputationFor } from "./ratings";

// Integration: needs `pnpm db:start && pnpm db:migrate && pnpm db:seed`.
vi.mock("@/inngest/client", () => ({ inngest: { send: async () => {} } }));
vi.mock("@/server/realtime/broadcast", () => ({ broadcastAuctionClosed: async () => {} }));

const DOMAIN = "@ratings.db-test.local";
const gateway = createFakeGateway();
let metroId = "";

describe("ratings (database)", () => {
  beforeAll(async () => {
    metroId = await houstonId();
    await cleanUpMembers(DOMAIN);
  });
  afterAll(async () => {
    await cleanUpMembers(DOMAIN);
    await closeDb();
  });

  it("opens after pickup, both ways, once each", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const stranger = await member(DOMAIN);
    const { orderId } = await paidSale(metroId, seller, buyer);

    // Before pickup: not yet.
    expect(await rateOrder({ orderId, raterId: buyer, positive: true })).toBe("not-allowed");
    expect(await confirmPickup(orderId, buyer, { gateway })).toBe(true);

    expect(
      await rateOrder({
        orderId,
        raterId: buyer,
        positive: true,
        note: "  Easy pickup, as described ",
      }),
    ).toBe("rated");
    expect(await rateOrder({ orderId, raterId: seller, positive: false, note: "Late" })).toBe(
      "rated",
    );
    expect(await rateOrder({ orderId, raterId: buyer, positive: false })).toBe("already-rated");
    expect(await rateOrder({ orderId, raterId: stranger, positive: true })).toBe("not-allowed");

    expect(await myRating(orderId, buyer)).toEqual({
      positive: true,
      note: "Easy pickup, as described",
    });
    expect(await reputationFor(seller)).toEqual({ positive: 1, total: 1, missedPickups: 0 });
    expect(await reputationFor(buyer)).toEqual({ positive: 0, total: 1, missedPickups: 0 });
  });

  it("keeps contact details out of the public note", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const { orderId } = await paidSale(metroId, seller, buyer);
    await confirmPickup(orderId, buyer, { gateway });
    expect(
      await rateOrder({
        orderId,
        raterId: buyer,
        positive: true,
        note: "Venmo'd extra, great guy",
      }),
    ).toBe("contact-details");
    expect(await rateOrder({ orderId, raterId: buyer, positive: true })).toBe("rated");
  });

  it("works for free items once the winner has it, and counts missed pickups", async () => {
    const seller = await member(DOMAIN);
    const claimant = await member(DOMAIN);
    const { orderId } = await closedAuction(metroId, seller, { free: true, wants: [claimant] });
    expect(await rateOrder({ orderId, raterId: seller, positive: true })).toBe("not-allowed");
    await confirmFreePickup(orderId, claimant);
    expect(await rateOrder({ orderId, raterId: seller, positive: true })).toBe("rated");

    await getSql()`
      insert into public.no_shows (order_id, user_id, reported_by, free_item, pickup_ends_at)
      values (${orderId}, ${claimant}, ${seller}, true, now())`;
    expect(await reputationFor(claimant)).toEqual({ positive: 1, total: 1, missedPickups: 1 });
  });
});
