import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getSql } from "@/db/client";
import { placeBid } from "@/server/auctions/service";
import { toggleWant } from "@/server/auctions/want";
import { weirdOfTheWeek } from "@/server/listings/landing";
import { askQuestion } from "@/server/listings/questions";
import { draftForSeller, findOwnListing } from "@/server/listings/repo";
import { reportListing } from "@/server/listings/reports";
import { createFakeGateway } from "@/server/payments/gateway";
import { reportProblem } from "@/server/payments/orders";
import { cleanUpMembers, houstonId, member, paidSale } from "../../../test/db-fixtures";
import { approveListing, removeListing } from "./listings";
import { suspendMember, unsuspendMember } from "./members";
import { adminRefund, dismissProblem, moderationQueue, pickWeirdOfTheWeek } from "./queue";

// Integration: needs `pnpm db:start && pnpm db:migrate && pnpm db:seed`.
vi.mock("@/inngest/client", () => ({ inngest: { send: async () => {} } }));
vi.mock("@/server/realtime/broadcast", () => ({ broadcastAuctionClosed: async () => {} }));
vi.mock("@/server/payments/deps", async (original) => {
  const real = await original<typeof import("@/server/payments/deps")>();
  return { ...real, gatewayFrom: () => createFakeGateway() };
});

const DOMAIN = "@admin.db-test.local";
let metroId = "";

/** A live listing with an open auction ending tomorrow. */
async function liveAuction(sellerId: string, opts: { free?: boolean; why?: string } = {}) {
  const listingId: string = randomUUID();
  const auctionId: string = randomUUID();
  const free = opts.free ?? false;
  await getSql()`
    insert into public.listings (id, seller_id, status, title, category, condition, pickup_zip,
      metro_id, is_free, start_price_cents, posted_at, why_its_here, size_hint)
    values (${listingId}, ${sellerId}, 'live', 'Admin test lamp', 'collectibles-kitsch', 'good',
      '77494', ${metroId}, ${free}, ${free ? 0 : 100}, now(), ${opts.why ?? null},
      ${free ? "trunk" : null})`;
  await getSql()`
    insert into public.auctions (id, listing_id, metro_id, closing_night_date, is_free,
      start_price_cents, current_price_cents, ends_at, scheduled_ends_at)
    values (${auctionId}, ${listingId}, ${metroId}, current_date, ${free}, ${free ? 0 : 100},
      ${free ? 0 : 100}, now() + interval '1 day', now() + interval '1 day')`;
  return { listingId, auctionId };
}

async function statusOf(listingId: string) {
  const [row] = await getSql()<{ listing: string; auction: string }[]>`
    select l.status as listing, a.status as auction
    from public.listings l join public.auctions a on a.listing_id = l.id
    where l.id = ${listingId} order by a.created_at desc limit 1`;
  return row!;
}

describe("admin (database)", () => {
  beforeAll(async () => {
    metroId = await houstonId();
    await cleanUpMembers(DOMAIN);
  });
  afterAll(async () => {
    await cleanUpMembers(DOMAIN);
    await closeDb();
  });

  it("suspending blocks bids, claims and questions and takes listings down; existing bids stay", async () => {
    const admin = await member(DOMAIN);
    const seller = await member(DOMAIN);
    const target = await member(DOMAIN);
    const theirs = await liveAuction(target);
    const someoneElses = await liveAuction(seller);
    const free = await liveAuction(seller, { free: true });

    expect(await suspendMember(admin, admin, "self")).toBe(false); // never yourself
    expect(await suspendMember(target, admin, "Shill bidding")).toBe(true);
    expect(await suspendMember(target, admin, "again")).toBe(false);

    expect(await statusOf(theirs.listingId)).toEqual({ listing: "removed", auction: "cancelled" });
    expect(
      await placeBid({
        auctionId: someoneElses.auctionId,
        bidderId: target,
        maxCents: 500,
        deviceHash: null,
      }),
    ).toEqual({ ok: false, reason: "suspended" });
    expect(await toggleWant(free.auctionId, target)).toMatchObject({
      ok: false,
      reason: "suspended",
    });
    expect(
      await askQuestion({
        listingId: someoneElses.listingId,
        askerId: target,
        body: "Still there?",
      }),
    ).toBe("suspended");

    const [logged] = await getSql()<{ action: string; note: string }[]>`
      select action, note from public.admin_actions where target_id = ${target}`;
    expect(logged).toEqual({ action: "suspend", note: "Shill bidding (1 listings taken down)" });

    expect(await unsuspendMember(target, admin)).toBe(true);
    expect(
      (
        await placeBid({
          auctionId: someoneElses.auctionId,
          bidderId: target,
          maxCents: 500,
          deviceHash: null,
        })
      ).ok,
    ).toBe(true);
    // Taken-down listings stay down.
    expect((await statusOf(theirs.listingId)).listing).toBe("removed");
  });

  it("reports land in the queue; approving clears them, removing ends the auction even with bids", async () => {
    const admin = await member(DOMAIN);
    const seller = await member(DOMAIN);
    const reporter = await member(DOMAIN);
    const bidder = await member(DOMAIN);
    const fine = await liveAuction(seller);
    const bad = await liveAuction(seller);

    expect(
      await reportListing({ listingId: fine.listingId, reporterId: seller, reason: "other" }),
    ).toBe("own");
    expect(
      await reportListing({
        listingId: fine.listingId,
        reporterId: reporter,
        reason: "misleading",
      }),
    ).toBe("reported");
    expect(
      await reportListing({ listingId: fine.listingId, reporterId: reporter, reason: "banned" }),
    ).toBe("already");
    await reportListing({
      listingId: bad.listingId,
      reporterId: reporter,
      reason: "banned",
      note: "It's a vape",
    });

    const queued = (await moderationQueue()).listings.filter((l) =>
      ([fine.listingId, bad.listingId] as string[]).includes(l.id),
    );
    expect(queued).toHaveLength(2);
    expect(queued.find((l) => l.id === bad.listingId)!.reports).toEqual([
      { reason: "banned", note: "It's a vape" },
    ]);

    expect(await approveListing(fine.listingId, admin)).toBe(true);
    await placeBid({ auctionId: bad.auctionId, bidderId: bidder, maxCents: 400, deviceHash: null });
    expect(await removeListing(bad.listingId, admin, "Vapes are banned")).toBe(true);
    expect(await statusOf(bad.listingId)).toEqual({ listing: "removed", auction: "cancelled" });
    const left = (await moderationQueue()).listings.map((l) => l.id);
    expect(left).not.toContain(fine.listingId);
    expect(left).not.toContain(bad.listingId);
  });

  it("decides reported problems: refund, or back to paid", async () => {
    const admin = await member(DOMAIN);
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const a = await paidSale(metroId, seller, buyer);
    const b = await paidSale(metroId, seller, buyer);
    await reportProblem(a.orderId, buyer, "Cracked bowl");
    await reportProblem(b.orderId, buyer, "Not as shown");
    const problems = (await moderationQueue()).problems.map((p) => p.orderId);
    expect(problems).toEqual(expect.arrayContaining([a.orderId, b.orderId]));

    expect(await adminRefund(a.orderId, admin)).toBe(true);
    expect(await dismissProblem(b.orderId, admin)).toBe(true);
    const rows = await getSql()<{ id: string; status: string }[]>`
      select id, status from public.orders where id in (${a.orderId}, ${b.orderId})`;
    expect(Object.fromEntries(rows.map((r) => [r.id, r.status]))).toEqual({
      [a.orderId]: "refunded",
      [b.orderId]: "paid",
    });
  });

  it("an admin's Weird of the Week pick wins over the automatic one", async () => {
    const admin = await member(DOMAIN);
    const seller = await member(DOMAIN);
    const odd = await liveAuction(seller, { why: "It sings. I can't take it anymore." });
    expect(await pickWeirdOfTheWeek(odd.listingId, admin)).toBe(true);
    expect((await weirdOfTheWeek())?.id).toBe(odd.listingId);
  });

  it("an admin can work on a listing made for a seller only until the seller approves it", async () => {
    const admin = await member(DOMAIN);
    const seller = await member(DOMAIN);
    const stranger = await member(DOMAIN);
    const listingId = await draftForSeller(seller, admin);
    expect((await findOwnListing(listingId, seller))?.sellerId).toBe(seller);
    expect((await findOwnListing(listingId, admin))?.listedBy).toBe(admin);
    expect(await findOwnListing(listingId, stranger)).toBeUndefined();

    await getSql()`
      update public.listings set status = 'awaiting_approval', title = 'Made for you',
        category = 'home-kitchen', condition = 'good', pickup_zip = '77494', metro_id = ${metroId},
        posted_at = now()
      where id = ${listingId}`;
    expect(await findOwnListing(listingId, admin)).toBeDefined();
    await getSql()`update public.listings set status = 'live' where id = ${listingId}`;
    expect(await findOwnListing(listingId, admin)).toBeUndefined(); // it's the seller's now
    expect(await findOwnListing(listingId, seller)).toBeDefined();
  });
});
