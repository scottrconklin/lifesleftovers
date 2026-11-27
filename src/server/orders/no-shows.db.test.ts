import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb, getSql } from "@/db/client";
import { hasActiveAuctions } from "@/server/auctions/service";
import { toggleWant } from "@/server/auctions/want";
import { createFakeGateway } from "@/server/payments/gateway";
import {
  advanceOrder,
  confirmFreePickup,
  disputeNoShow,
  reportNoShow,
} from "@/server/payments/orders";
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

const DOMAIN = "@noshow.db-test.local";
const HOUR = 60 * 60 * 1000;
const gateway = createFakeGateway();
let metroId = "";

type Row = {
  status: string;
  pickup_starts_at: Date | null;
  reschedule_by: Date | null;
  release_after: Date | null;
  missed_pickups: number;
  cancel_reason: string | null;
};

async function row(orderId: string): Promise<Row> {
  const [r] = await getSql()<Row[]>`
    select status, pickup_starts_at, reschedule_by, release_after, missed_pickups, cancel_reason
    from public.orders where id = ${orderId}`;
  return r!;
}

async function noShowsFor(orderId: string) {
  return getSql()<{ id: string; user_id: string; reported_by: string; free_item: boolean }[]>`
    select id, user_id, reported_by, free_item from public.no_shows
    where order_id = ${orderId} order by created_at`;
}

async function listingRow(listingId: string) {
  const [l] = await getSql()<{ status: string; needs_decision: boolean }[]>`
    select status, needs_decision from public.listings where id = ${listingId}`;
  return l!;
}

/** Pick the first time on offer as of `now`, and return it. */
async function pickFirst(orderId: string, buyer: string, now = new Date()) {
  const [o] = await getSql()<
    { closing_night_date: string; pickup_windows: never[]; time_zone: string }[]
  >`
    select a.closing_night_date::text as closing_night_date, l.pickup_windows, m.time_zone
    from public.orders o join public.auctions a on a.id = o.auction_id
    join public.listings l on l.id = o.listing_id join public.metros m on m.id = a.metro_id
    where o.id = ${orderId}`;
  const [first] = optionsForOrder(
    {
      closingNightDate: o!.closing_night_date,
      pickupWindows: o!.pickup_windows,
      timeZone: o!.time_zone,
    },
    now,
  );
  expect(await choosePickupTime(orderId, buyer, first!.startsAt.toISOString(), { now })).toBe(
    "saved",
  );
  return first!;
}

const after = (t: { endsAt: Date }) => new Date(t.endsAt.getTime() + 60_000);

const WINDOWS = [
  { dayOffset: 1, block: "evening" as const },
  { dayOffset: 3, block: "evening" as const },
];

describe("missed pickups (database)", () => {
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

  it("reschedules the first miss, then refunds the buyer on the second", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const stranger = await member(DOMAIN);
    const { orderId, listingId } = await paidSale(metroId, seller, buyer, { windows: WINDOWS });
    const first = await pickFirst(orderId, buyer);

    // Not before the agreed time has ended, and never by anyone else.
    expect(await reportNoShow(orderId, buyer, { gateway })).toBe("not-allowed");
    expect(await reportNoShow(orderId, stranger, { gateway, now: after(first) })).toBe(
      "not-allowed",
    );

    // The seller never came: it's on the seller's record, and the buyer picks a new time.
    sent.events.length = 0;
    expect(await reportNoShow(orderId, buyer, { gateway, now: after(first) })).toBe("rescheduled");
    expect(await noShowsFor(orderId)).toMatchObject([
      { user_id: seller, reported_by: buyer, free_item: false },
    ]);
    const held = await row(orderId);
    expect(held).toMatchObject({
      status: "paid",
      pickup_starts_at: null,
      release_after: null,
      missed_pickups: 1,
    });
    expect(held.reschedule_by).toEqual(new Date(after(first).getTime() + 48 * HOUR));
    expect(sent.events.map((e) => e.name)).toEqual(["order/check"]);
    // The same missed time can't be reported twice.
    expect(await reportNoShow(orderId, buyer, { gateway, now: after(first) })).toBe("not-allowed");

    // A new time sets a new release and clears the deadline.
    const second = await pickFirst(orderId, buyer, after(first));
    const rebooked = await row(orderId);
    expect(rebooked.reschedule_by).toBeNull();
    expect(rebooked.release_after).toEqual(new Date(second.endsAt.getTime() + 72 * HOUR));

    // This time the buyer doesn't come: the buyer is refunded and the listing ends.
    expect(await reportNoShow(orderId, seller, { gateway, now: after(second) })).toBe("refunded");
    expect((await row(orderId)).status).toBe("refunded");
    expect((await noShowsFor(orderId)).map((n) => n.user_id)).toEqual([seller, buyer]);
    expect((await listingRow(listingId)).status).toBe("ended");
  });

  it("refunds the buyer if no new time is picked within 48 hours", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const { orderId } = await paidSale(metroId, seller, buyer, { windows: WINDOWS });
    const first = await pickFirst(orderId, buyer);
    await reportNoShow(orderId, seller, { gateway, now: after(first) });

    const soon = await advanceOrder(orderId, {
      gateway,
      now: new Date(after(first).getTime() + HOUR),
    });
    expect(soon.status).toBe("paid");
    expect(soon.wakeAt).toEqual(new Date(after(first).getTime() + 48 * HOUR));

    const late = new Date(after(first).getTime() + 49 * HOUR);
    expect((await advanceOrder(orderId, { gateway, now: late })).undone).toBe("refund");
    expect((await row(orderId)).status).toBe("refunded");
  });

  it("ends a free claim after two misses, then pauses that person's claiming", async () => {
    const seller = await member(DOMAIN);
    const claimant = await member(DOMAIN);
    const { orderId, listingId } = await closedAuction(metroId, seller, {
      free: true,
      wants: [claimant],
      windows: WINDOWS,
    });
    const first = await pickFirst(orderId, claimant);
    expect(await reportNoShow(orderId, seller, { now: after(first) })).toBe("rescheduled");
    const second = await pickFirst(orderId, claimant, after(first));
    expect(await reportNoShow(orderId, seller, { now: after(second) })).toBe("cancelled");
    expect(await row(orderId)).toMatchObject({
      status: "cancelled",
      cancel_reason: "missed_pickup",
    });
    expect(await listingRow(listingId)).toEqual({ status: "ended", needs_decision: true });

    // Two free-item no-shows on record (dated now): "I want it" is paused for 30 days.
    await getSql()`update public.no_shows set created_at = now() where user_id = ${claimant}`;
    const nextListing = randomUUID();
    await getSql()`
      insert into public.listings (id, seller_id, status, title, category, condition, pickup_zip,
        metro_id, is_free, start_price_cents, posted_at, size_hint)
      values (${nextListing}, ${seller}, 'live', 'Free bricks', 'free-oddities', 'good', '77494',
        ${metroId}, true, 0, now(), 'truck')`;
    const [open] = await getSql()<{ id: string }[]>`
      insert into public.auctions (listing_id, metro_id, closing_night_date, is_free,
        start_price_cents, current_price_cents, ends_at, scheduled_ends_at)
      values (${nextListing}, ${metroId}, current_date, true, 0, 0, now() + interval '1 day',
        now() + interval '1 day')
      returning id`;
    expect(await toggleWant(open!.id, claimant)).toMatchObject({ ok: false, reason: "paused" });
    expect(await toggleWant(open!.id, await member(DOMAIN))).toMatchObject({ ok: true });
  });

  it("lets a free item's winner confirm pickup, and the person marked dispute it", async () => {
    const seller = await member(DOMAIN);
    const claimant = await member(DOMAIN);
    const { orderId } = await closedAuction(metroId, seller, {
      free: true,
      wants: [claimant],
      windows: WINDOWS,
    });
    const time = await pickFirst(orderId, claimant);
    await reportNoShow(orderId, claimant, { now: after(time) });
    const [n] = await noShowsFor(orderId);
    expect(await disputeNoShow(n!.id, claimant)).toBe(false); // not on their record
    expect(await disputeNoShow(n!.id, seller)).toBe(true);
    expect(await disputeNoShow(n!.id, seller)).toBe(false); // once is enough

    expect(await confirmFreePickup(orderId, seller)).toBe(false);
    expect(await confirmFreePickup(orderId, claimant)).toBe(true);
    const [picked] = await getSql()<{ picked_up_at: Date | null; reschedule_by: Date | null }[]>`
      select picked_up_at, reschedule_by from public.orders where id = ${orderId}`;
    expect(picked!.picked_up_at).not.toBeNull();
    expect(picked!.reschedule_by).toBeNull();
    // A picked-up free item no longer holds up deleting the winner's account.
    expect(await hasActiveAuctions(claimant)).toBe(false);
  });
});
