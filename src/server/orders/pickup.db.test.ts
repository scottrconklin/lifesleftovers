import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb, getSql } from "@/db/client";
import {
  cleanUpMembers,
  closedAuction,
  houstonId,
  member,
  paidSale,
} from "../../../test/db-fixtures";
import { choosePickupTime, optionsForOrder } from "./pickup";

// Integration: needs `pnpm db:start && pnpm db:migrate && pnpm db:seed`.
const sent = vi.hoisted(() => ({ events: [] as Array<{ name: string; data: unknown }> }));
vi.mock("@/inngest/client", () => ({
  inngest: {
    send: async (e: { name: string; data: unknown } | Array<{ name: string; data: unknown }>) => {
      for (const one of Array.isArray(e) ? e : [e]) sent.events.push(one);
    },
  },
}));
vi.mock("@/server/realtime/broadcast", () => ({ broadcastAuctionClosed: async () => {} }));

const DOMAIN = "@pickup.db-test.local";
const HOUR = 60 * 60 * 1000;
let metroId = "";

async function orderRow(id: string) {
  const [row] = await getSql()<
    { pickup_starts_at: Date | null; pickup_ends_at: Date | null; release_after: Date | null }[]
  >`select pickup_starts_at, pickup_ends_at, release_after from public.orders where id = ${id}`;
  return row!;
}

/** The times on offer for an order, as the page computes them. */
async function offered(orderId: string) {
  const [o] = await getSql()<
    { closing_night_date: string; pickup_windows: never[]; time_zone: string }[]
  >`
    select a.closing_night_date::text as closing_night_date, l.pickup_windows, m.time_zone
    from public.orders o join public.auctions a on a.id = o.auction_id
    join public.listings l on l.id = o.listing_id join public.metros m on m.id = a.metro_id
    where o.id = ${orderId}`;
  return optionsForOrder({
    closingNightDate: o!.closing_night_date,
    pickupWindows: o!.pickup_windows,
    timeZone: o!.time_zone,
  });
}

describe("picking a pickup time (database)", () => {
  beforeAll(async () => {
    metroId = await houstonId();
    await cleanUpMembers(DOMAIN);
  });
  beforeEach(() => {
    sent.events.length = 0;
  });
  afterAll(async () => {
    await cleanUpMembers(DOMAIN);
    await closeDb();
  });

  it("saves the winner's pick and releases the money 72 hours after it", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const { orderId } = await paidSale(metroId, seller, buyer, {
      windows: [
        { dayOffset: 1, block: "evening" },
        { dayOffset: 2, block: "morning" },
      ],
    });
    const options = await offered(orderId);
    expect(options.length).toBeGreaterThanOrEqual(2);
    const pick = options[1]!;
    sent.events.length = 0;

    expect(await choosePickupTime(orderId, buyer, pick.startsAt.toISOString())).toBe("saved");
    const row = await orderRow(orderId);
    expect(row.pickup_starts_at).toEqual(pick.startsAt);
    expect(row.pickup_ends_at).toEqual(pick.endsAt);
    expect(row.release_after).toEqual(new Date(pick.endsAt.getTime() + 72 * HOUR));
    expect(sent.events.map((e) => e.name)).toEqual(["order/check"]);
  });

  it("refuses a time the seller didn't offer, and anyone but the paid winner", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const { orderId } = await paidSale(metroId, seller, buyer);
    const [first] = await offered(orderId);
    const other = new Date(first!.startsAt.getTime() + HOUR).toISOString();
    expect(await choosePickupTime(orderId, buyer, other)).toBe("not-offered");
    expect(await choosePickupTime(orderId, seller, first!.startsAt.toISOString())).toBe(
      "not-allowed",
    );
    expect(
      await choosePickupTime(orderId, await member(DOMAIN), first!.startsAt.toISOString()),
    ).toBe("not-allowed");

    const unpaid = await closedAuction(metroId, seller, { bids: [[buyer, 500]] });
    expect(await choosePickupTime(unpaid.orderId, buyer, first!.startsAt.toISOString())).toBe(
      "not-allowed",
    );
  });

  it("lets the winner change the time until it starts", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const { orderId } = await paidSale(metroId, seller, buyer, {
      windows: [
        { dayOffset: 1, block: "evening" },
        { dayOffset: 2, block: "evening" },
      ],
    });
    const [a, b] = await offered(orderId);
    expect(await choosePickupTime(orderId, buyer, a!.startsAt.toISOString())).toBe("saved");
    expect(await choosePickupTime(orderId, buyer, b!.startsAt.toISOString())).toBe("saved");
    expect((await orderRow(orderId)).pickup_starts_at).toEqual(b!.startsAt);

    const started = { now: new Date(b!.startsAt.getTime() + 60_000) };
    expect(await choosePickupTime(orderId, buyer, a!.startsAt.toISOString(), started)).toBe(
      "too-late",
    );
  });

  it("works for a free item's draw winner, with no money to release", async () => {
    const seller = await member(DOMAIN);
    const winner = await member(DOMAIN);
    const { orderId } = await closedAuction(metroId, seller, { free: true, wants: [winner] });
    const [first] = await offered(orderId);
    expect(await choosePickupTime(orderId, winner, first!.startsAt.toISOString())).toBe("saved");
    const row = await orderRow(orderId);
    expect(row.pickup_starts_at).toEqual(first!.startsAt);
    expect(row.release_after).toBeNull();
  });
});
