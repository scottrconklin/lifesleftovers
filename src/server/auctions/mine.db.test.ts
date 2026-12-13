import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getSql } from "@/db/client";
import { cleanUpMembers, closedAuction, houstonId, member } from "../../../test/db-fixtures";
import { myOpenBids, sellerAuctions, sellingSummary } from "./mine";

// Integration: needs `pnpm db:start && pnpm db:migrate && pnpm db:seed`.
vi.mock("@/inngest/client", () => ({ inngest: { send: async () => {} } }));
vi.mock("@/server/realtime/broadcast", () => ({ broadcastAuctionClosed: async () => {} }));

const DOMAIN = "@mine.db-test.local";

describe("my bids and my items (database)", () => {
  beforeAll(async () => {
    await cleanUpMembers(DOMAIN);
  });
  afterAll(async () => {
    await cleanUpMembers(DOMAIN);
    await closeDb();
  });

  it("shows a bidder their own max and the seller counts, without names or anyone's max", async () => {
    const seller = await member(DOMAIN);
    const ann = await member(DOMAIN, { card: true });
    const bo = await member(DOMAIN, { card: true });
    const { auctionId, listingId } = await closedAuction(await houstonId(), seller, {
      bids: [
        [ann, 1000],
        [bo, 500],
      ],
    });
    // Put it back in play: these reads are about running auctions.
    await getSql()`update public.auctions set status = 'open', ends_at = now() + interval '1 hour'
      where id = ${auctionId}`;

    const [mine] = await myOpenBids(bo);
    expect(mine).toMatchObject({ listingId, myMaxCents: 500, leading: false, bidCount: 2 });
    expect((await myOpenBids(ann))[0]).toMatchObject({ myMaxCents: 1000, leading: true });
    expect(await myOpenBids(seller)).toEqual([]);

    expect((await sellerAuctions(seller)).get(listingId)).toMatchObject({
      currentPriceCents: 600,
      bidCount: 2,
      open: true,
    });

    const summary = await sellingSummary(auctionId, seller);
    expect(summary).toMatchObject({ bidders: 2, watchers: 0 });
    expect(summary!.history.map((h) => [h.bidder, h.priceCents])).toEqual([
      ["Bidder 2", 600],
      ["Bidder 1", 100],
    ]);
    expect(JSON.stringify(summary)).not.toContain(ann);
    expect(await sellingSummary(auctionId, ann)).toBeNull();
  });
});
