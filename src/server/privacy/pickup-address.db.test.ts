import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getSql } from "@/db/client";
import {
  cleanUpMembers,
  closedAuction,
  houstonId,
  member,
  paidSale,
} from "../../../test/db-fixtures";
import { pickupAddressForBuyer, sellerPickupAddress } from "./pickup-address";

// Integration: needs `pnpm db:start && pnpm db:migrate && pnpm db:seed`.
vi.mock("@/inngest/client", () => ({ inngest: { send: async () => {} } }));
vi.mock("@/server/realtime/broadcast", () => ({ broadcastAuctionClosed: async () => {} }));

const DOMAIN = "@address.db-test.local";
let metroId = "";

describe("pickup address privacy (database)", () => {
  beforeAll(async () => {
    metroId = await houstonId();
    await cleanUpMembers(DOMAIN);
  });
  afterAll(async () => {
    await cleanUpMembers(DOMAIN);
    await closeDb();
  });

  it("is stored encrypted, never as plain text", async () => {
    const seller = await member(DOMAIN);
    const { listingId } = await closedAuction(metroId, seller, {
      bids: [[await member(DOMAIN, { card: true }), 500]],
      street: "77 Secret Bayou Ln",
    });
    const [row] = await getSql()<{ enc: string }[]>`
      select pickup_address_enc as enc from public.listings where id = ${listingId}`;
    expect(row!.enc).toMatch(/^v1\./);
    expect(row!.enc).not.toContain("Bayou");
  });

  it("shows the address to the paid winner only", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const stranger = await member(DOMAIN);
    const { orderId } = await paidSale(metroId, seller, buyer, { street: "12 Pecan Ct" });
    expect(await pickupAddressForBuyer(orderId, buyer)).toEqual({
      street: "12 Pecan Ct",
      zip: "77494",
    });
    expect(await pickupAddressForBuyer(orderId, seller)).toBeNull();
    expect(await pickupAddressForBuyer(orderId, stranger)).toBeNull();
  });

  it("hides it before payment and after a refund", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const { orderId } = await closedAuction(metroId, seller, { bids: [[buyer, 500]] });
    expect(await pickupAddressForBuyer(orderId, buyer)).toBeNull(); // awaiting payment
    await getSql()`update public.orders set status = 'refunded' where id = ${orderId}`;
    expect(await pickupAddressForBuyer(orderId, buyer)).toBeNull();
  });

  it("shows a free item's address to whoever won the draw", async () => {
    const seller = await member(DOMAIN);
    const winner = await member(DOMAIN);
    const { orderId } = await closedAuction(metroId, seller, {
      free: true,
      wants: [winner],
      street: "5 Cedar Way",
    });
    expect((await pickupAddressForBuyer(orderId, winner))?.street).toBe("5 Cedar Way");
  });

  it("stops showing it two weeks after the money is released", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const { orderId } = await paidSale(metroId, seller, buyer);
    await getSql()`
      update public.orders set status = 'released', released_at = now() - interval '15 days'
      where id = ${orderId}`;
    expect(await pickupAddressForBuyer(orderId, buyer)).toBeNull();
  });

  it("prefills a seller's form with their own last address, never someone else's", async () => {
    const seller = await member(DOMAIN);
    const other = await member(DOMAIN);
    await closedAuction(metroId, seller, {
      bids: [[await member(DOMAIN, { card: true }), 500]],
      street: "9 Live Oak Dr",
    });
    await closedAuction(metroId, other, {
      bids: [[await member(DOMAIN, { card: true }), 500]],
      street: "1 Not Yours St",
    });
    expect(await sellerPickupAddress(seller, "00000000-0000-0000-0000-000000000000")).toBe(
      "9 Live Oak Dr",
    );
    expect(
      await sellerPickupAddress(await member(DOMAIN), "00000000-0000-0000-0000-000000000000"),
    ).toBeNull();
  });
});
