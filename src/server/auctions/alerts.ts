import "server-only";
import { getSql } from "@/db/client";
import type { OrderStatus } from "@/lib/orders";

/**
 * What needs the member's attention right now, for the Alerts tab: open auctions they've bid on
 * (winning or outbid) and orders waiting on them. M9 adds pushed notifications on top.
 */

export type BidAlert = {
  listingId: string;
  title: string;
  coverKey: string | null;
  currentPriceCents: number;
  endsAt: Date;
  timeZone: string;
  leading: boolean;
};

export type OrderAlert = {
  orderId: string;
  title: string;
  coverKey: string | null;
  status: OrderStatus;
  role: "buyer" | "seller";
  /** The winner still has to pick a pickup time. */
  needsTime: boolean;
};

/** A listing an admin made for the member, waiting for their OK. */
export type ApprovalAlert = { listingId: string; title: string; coverKey: string | null };

export async function alertsFor(
  userId: string,
): Promise<{ bids: BidAlert[]; orders: OrderAlert[]; approvals: ApprovalAlert[] }> {
  const sql = getSql();
  const [bids, orders, approvals] = await Promise.all([
    sql<
      {
        listing_id: string;
        title: string | null;
        cover_key: string | null;
        current_price_cents: number;
        ends_at: Date;
        time_zone: string;
        leading: boolean;
      }[]
    >`
      select l.id as listing_id, l.title,
        (select p.storage_key from public.listing_photos p
          where p.listing_id = l.id and p.kind = 'photo' order by p.position limit 1) as cover_key,
        a.current_price_cents, a.ends_at, m.time_zone,
        coalesce(a.high_bidder_id = ${userId}, false) as leading
      from public.auctions a
      join public.listings l on l.id = a.listing_id
      join public.metros m on m.id = a.metro_id
      where a.status = 'open'
        and exists (select 1 from public.bids b where b.auction_id = a.id and b.bidder_id = ${userId})
      order by a.ends_at
      limit 50`,
    sql<
      {
        id: string;
        title: string | null;
        cover_key: string | null;
        status: OrderStatus;
        buyer_id: string | null;
        pickup_starts_at: Date | null;
      }[]
    >`
      select o.id, l.title, o.status, o.buyer_id, o.pickup_starts_at,
        (select p.storage_key from public.listing_photos p
          where p.listing_id = l.id and p.kind = 'photo' order by p.position limit 1) as cover_key
      from public.orders o join public.listings l on l.id = o.listing_id
      where (
        (o.buyer_id = ${userId} and (o.status in ('payment_failed', 'offered')
          or (o.status in ('paid', 'claimed') and o.pickup_starts_at is null
            and o.picked_up_at is null)))
        or (o.seller_id = ${userId} and o.status = 'problem_reported')
      )
      order by o.updated_at desc
      limit 50`,
    sql<{ id: string; title: string | null; cover_key: string | null }[]>`
      select l.id, l.title,
        (select p.storage_key from public.listing_photos p
          where p.listing_id = l.id and p.kind = 'photo' order by p.position limit 1) as cover_key
      from public.listings l
      where l.seller_id = ${userId} and l.status = 'awaiting_approval'
      order by l.updated_at desc limit 50`,
  ]);
  return {
    bids: bids.map((b) => ({
      listingId: b.listing_id,
      title: b.title ?? "Untitled",
      coverKey: b.cover_key,
      currentPriceCents: b.current_price_cents,
      endsAt: b.ends_at,
      timeZone: b.time_zone,
      leading: b.leading,
    })),
    orders: orders.map((o) => ({
      orderId: o.id,
      title: o.title ?? "Your item",
      coverKey: o.cover_key,
      status: o.status,
      role: o.buyer_id === userId ? "buyer" : "seller",
      needsTime: (o.status === "paid" || o.status === "claimed") && !o.pickup_starts_at,
    })),
    approvals: approvals.map((l) => ({
      listingId: l.id,
      title: l.title ?? "Your listing",
      coverKey: l.cover_key,
    })),
  };
}
