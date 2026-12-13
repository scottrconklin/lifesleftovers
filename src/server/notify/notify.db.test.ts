import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb, getSql } from "@/db/client";
import { placeBid } from "@/server/auctions/service";
import {
  cleanUpMembers,
  closedAuction,
  houstonId,
  member,
  paidSale,
} from "../../../test/db-fixtures";
import { notifyFirstBid, notifyOutbid } from "./events";
import { deliverNotification, recentNotifications } from "./send";
import { sendEndingSoon, sendPickupReminders } from "./sweeps";

// Integration: needs `pnpm db:start && pnpm db:migrate && pnpm db:seed`. Email and push are
// recorded instead of sent; queued notifications are captured from the job client.
const captured = vi.hoisted(() => ({
  events: [] as Array<{ name: string; data: Record<string, unknown> }>,
  emails: [] as Array<{ to: string; title: string }>,
  pushes: [] as Array<{ endpoint: string; title: string }>,
}));
vi.mock("@/inngest/client", () => ({
  inngest: {
    send: async (e: unknown) => {
      for (const one of Array.isArray(e) ? e : [e]) captured.events.push(one);
    },
  },
}));
vi.mock("@/server/realtime/broadcast", () => ({ broadcastAuctionClosed: async () => {} }));
vi.mock("./channels", () => ({
  sendEmail: async (to: string, m: { title: string }) => {
    captured.emails.push({ to, title: m.title });
    return "sent";
  },
  sendPush: async (t: { endpoint: string }, m: { title: string }) => {
    captured.pushes.push({ endpoint: t.endpoint, title: m.title });
    return t.endpoint.includes("gone") ? "gone" : "sent";
  },
}));

const DOMAIN = "@notify.db-test.local";
let metroId = "";

const queued = (name = "notify/send") =>
  captured.events
    .filter((e) => e.name === name)
    .map((e) => e.data as { userId: string; dedupeKey: string; data: { kind: string } });

async function emailOf(userId: string) {
  const [row] = await getSql()<
    { email: string }[]
  >`select email from auth.users where id = ${userId}`;
  return row!.email;
}

describe("notifications (database)", () => {
  beforeAll(async () => {
    metroId = await houstonId();
    await cleanUpMembers(DOMAIN);
  });
  beforeEach(() => {
    captured.events.length = 0;
    captured.emails.length = 0;
    captured.pushes.length = 0;
  });
  afterAll(async () => {
    await cleanUpMembers(DOMAIN);
    await closeDb();
  });

  it("delivers once per key, honors settings, always emails receipts, and drops dead devices", async () => {
    const user = await member(DOMAIN);
    await getSql()`
      insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
        (${user}, ${"https://push.example/live-" + randomUUID()}, 'k', 'a'),
        (${user}, ${"https://push.example/gone-" + randomUUID()}, 'k', 'a')`;
    const outbid = {
      userId: user,
      dedupeKey: `test-outbid-${randomUUID()}`,
      data: { kind: "outbid" as const, listingId: "l1", title: "toaster", priceCents: 900 },
    };
    expect(await deliverNotification(outbid)).toEqual({ status: "sent", email: "sent", push: 1 });
    expect(captured.emails).toEqual([
      { to: await emailOf(user), title: "Outbid! Someone wants that toaster more." },
    ]);
    expect(captured.pushes).toHaveLength(2);
    // The dead device is gone; the same key never sends again.
    const [{ n } = { n: 0 }] = await getSql()<{ n: number }[]>`
      select count(*)::int as n from public.push_subscriptions where user_id = ${user}`;
    expect(n).toBe(1);
    expect((await deliverNotification(outbid)).status).toBe("duplicate");
    expect((await recentNotifications(user)).map((r) => r.title)).toEqual([
      "Outbid! Someone wants that toaster more.",
    ]);

    // Nudges off everywhere; receipts still email.
    await getSql()`
      insert into public.notification_settings (user_id, kind, email, push) values
        (${user}, 'outbid', false, false), (${user}, 'paid', false, false)`;
    captured.emails.length = 0;
    captured.pushes.length = 0;
    await deliverNotification({ ...outbid, dedupeKey: `test-outbid-${randomUUID()}` });
    await deliverNotification({
      userId: user,
      dedupeKey: `test-paid-${randomUUID()}`,
      data: { kind: "paid", orderId: "o1", title: "Lamp", totalCents: 2200, cardLast4: "4242" },
    });
    expect(captured.emails.map((e) => e.title)).toEqual(["Paid: Lamp"]);
    expect(captured.pushes).toEqual([]);
  });

  it("queues won and sold at close, paid after the charge, and outbid for the one who lost the lead", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const { orderId } = await paidSale(metroId, seller, buyer);
    const keys = queued().map((q) => [q.userId, q.dedupeKey]);
    expect(keys).toEqual(
      expect.arrayContaining([
        [buyer, `won:${orderId}`],
        [seller, `sold:${orderId}`],
        [buyer, `paid:${orderId}`],
      ]),
    );

    const free = await closedAuction(metroId, seller, { free: true, wants: [buyer] });
    const won = queued().find((q) => q.dedupeKey === `won:${free.orderId}`)!;
    expect(won.data).toMatchObject({ kind: "won", free: true, totalCents: 0 });

    captured.events.length = 0;
    await notifyOutbid({ userId: buyer, auctionId: free.auctionId, bidCount: 3, priceCents: 700 });
    expect(queued()).toMatchObject([
      { userId: buyer, dedupeKey: `outbid:${free.auctionId}:3`, data: { kind: "outbid" } },
    ]);
  });

  it("sends 'ends in an hour' once: bidders and watchers, and the seller in their own words", async () => {
    const seller = await member(DOMAIN);
    const bidder = await member(DOMAIN);
    const watcher = await member(DOMAIN);
    const listingId = randomUUID();
    const auctionId = randomUUID();
    await getSql()`
      insert into public.listings (id, seller_id, status, title, category, condition, pickup_zip,
        metro_id, start_price_cents, posted_at)
      values (${listingId}, ${seller}, 'live', 'Ending lamp', 'home-kitchen', 'good', '77494',
        ${metroId}, 100, now())`;
    await getSql()`
      insert into public.auctions (id, listing_id, metro_id, closing_night_date, is_free,
        start_price_cents, current_price_cents, ends_at, scheduled_ends_at)
      values (${auctionId}, ${listingId}, ${metroId}, current_date, false, 100, 100,
        now() + interval '50 minutes', now() + interval '50 minutes')`;
    await placeBid({ auctionId, bidderId: bidder, maxCents: 500, deviceHash: null });
    await getSql()`insert into public.watches (user_id, listing_id) values (${watcher}, ${listingId}), (${seller}, ${listingId})`;

    await sendEndingSoon();
    const mine = queued().filter((q) => q.dedupeKey.startsWith(`ending:${auctionId}`));
    expect(mine.map((q) => q.userId).sort()).toEqual([bidder, watcher].sort());
    expect(queued().filter((q) => q.dedupeKey === `selling-ending:${auctionId}`)).toMatchObject([
      { userId: seller, data: { kind: "selling_ending_soon", bidCount: 1 } },
    ]);
    captured.events.length = 0;
    await notifyFirstBid({ auctionId, priceCents: 100 });
    expect(queued()).toMatchObject([
      { userId: seller, dedupeKey: `first-bid:${auctionId}`, data: { kind: "first_bid" } },
    ]);
    captured.events.length = 0;
    await sendEndingSoon();
    expect(queued().filter((q) => q.dedupeKey.includes(auctionId))).toEqual([]);
  });

  it("reminds both sides before the pickup time, once per time", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const { orderId } = await paidSale(metroId, seller, buyer);
    await getSql()`
      update public.orders
      set pickup_starts_at = now() + interval '2 hours', pickup_ends_at = now() + interval '5 hours'
      where id = ${orderId}`;
    await sendPickupReminders();
    const mine = queued().filter((q) => q.dedupeKey.startsWith(`pickup:${orderId}`));
    expect(mine.map((q) => q.userId).sort()).toEqual([buyer, seller].sort());
    captured.events.length = 0;
    await sendPickupReminders();
    expect(queued().filter((q) => q.dedupeKey.startsWith(`pickup:${orderId}`))).toEqual([]);
  });
});
