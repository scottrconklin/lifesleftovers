import "server-only";
import { marketplaceConfig } from "@/config/marketplace";
import { getSql } from "@/db/client";
import { pickupTimeLabel } from "@/lib/pickup";
import { notify, type NotifyRequest } from "./send";

/**
 * Time-based notifications, found by a sweep every 10 minutes. Each auction or pickup is marked
 * the moment it's claimed for sending, so overlapping sweeps can't send twice.
 */

/** "Ends in an hour", to everyone who bid on or watches it, and to the seller in their words. */
export async function sendEndingSoon(now = new Date()): Promise<number> {
  const sql = getSql();
  const until = new Date(now.getTime() + marketplaceConfig.notifications.endingSoonSeconds * 1000);
  const auctions = await sql<
    {
      id: string;
      listing_id: string;
      title: string | null;
      current_price_cents: number;
      bid_count: number;
      seller_id: string;
    }[]
  >`
    update public.auctions a set ending_soon_sent_at = ${now}
    from public.listings l
    where l.id = a.listing_id and a.status = 'open' and a.ending_soon_sent_at is null
      and a.ends_at > ${now} and a.ends_at <= ${until}
    returning a.id, a.listing_id, l.title, a.current_price_cents, a.bid_count, l.seller_id`;
  const requests: NotifyRequest[] = [];
  for (const a of auctions) {
    const people = await sql<{ user_id: string }[]>`
      select bidder_id as user_id from public.bids where auction_id = ${a.id}
      union
      select user_id from public.watches where listing_id = ${a.listing_id}`;
    const facts = {
      listingId: a.listing_id,
      priceCents: a.current_price_cents,
      bidCount: a.bid_count,
    };
    requests.push({
      userId: a.seller_id,
      dedupeKey: `selling-ending:${a.id}`,
      data: { kind: "selling_ending_soon", title: a.title ?? "item", ...facts },
    });
    for (const p of people) {
      if (p.user_id === a.seller_id) continue;
      requests.push({
        userId: p.user_id,
        dedupeKey: `ending:${a.id}:${p.user_id}`,
        data: { kind: "ending_soon", title: a.title ?? "An auction", ...facts },
      });
    }
  }
  await notify(requests);
  return requests.length;
}

/** A few hours before the agreed pickup time: to both the buyer and the seller. */
export async function sendPickupReminders(now = new Date()): Promise<number> {
  const sql = getSql();
  const until = new Date(
    now.getTime() + marketplaceConfig.notifications.pickupReminderSeconds * 1000,
  );
  const orders = await sql<
    {
      id: string;
      buyer_id: string | null;
      seller_id: string | null;
      title: string | null;
      pickup_starts_at: Date;
      pickup_ends_at: Date;
      time_zone: string;
    }[]
  >`
    update public.orders o set pickup_reminder_sent_at = ${now}
    from public.listings l, public.auctions a, public.metros m
    where l.id = o.listing_id and a.id = o.auction_id and m.id = a.metro_id
      and o.status in ('paid', 'claimed') and o.picked_up_at is null
      and o.pickup_reminder_sent_at is null
      and o.pickup_starts_at > ${now} and o.pickup_starts_at <= ${until}
    returning o.id, o.buyer_id, o.seller_id, l.title, o.pickup_starts_at, o.pickup_ends_at,
      m.time_zone`;
  const requests: NotifyRequest[] = [];
  for (const o of orders) {
    const when = pickupTimeLabel(
      { startsAt: o.pickup_starts_at, endsAt: o.pickup_ends_at },
      o.time_zone,
    );
    for (const [userId, role] of [
      [o.buyer_id, "buyer"],
      [o.seller_id, "seller"],
    ] as const) {
      if (!userId) continue;
      requests.push({
        userId,
        dedupeKey: `pickup:${o.id}:${o.pickup_starts_at.getTime()}:${role}`,
        data: { kind: "pickup_reminder", orderId: o.id, title: o.title ?? "Your item", when, role },
      });
    }
  }
  await notify(requests);
  return requests.length;
}
