import "server-only";
import { getSql } from "@/db/client";
import { notify } from "./send";

/**
 * The moments that notify someone, called after the change they announce has committed. Each
 * looks up what it needs and queues the notification (dedupe keys from our ids).
 */

/** An auction closed with a sale or a free-item claim: "You won" and "Sold". */
export async function notifySaleClosed(orderId: string): Promise<void> {
  const [o] = await getSql()<
    {
      buyer_id: string | null;
      seller_id: string | null;
      kind: "sale" | "free_claim";
      title: string | null;
      price_cents: number;
      total_cents: number;
    }[]
  >`
    select o.buyer_id, o.seller_id, o.kind, l.title, o.price_cents, o.total_cents
    from public.orders o join public.listings l on l.id = o.listing_id
    where o.id = ${orderId}`;
  if (!o) return;
  const title = o.title ?? "your item";
  const free = o.kind === "free_claim";
  await notify([
    ...(o.buyer_id
      ? [
          {
            userId: o.buyer_id,
            dedupeKey: `won:${orderId}`,
            data: { kind: "won" as const, orderId, title, totalCents: o.total_cents, free },
          },
        ]
      : []),
    ...(o.seller_id
      ? [
          {
            userId: o.seller_id,
            dedupeKey: `sold:${orderId}`,
            data: { kind: "sold" as const, orderId, title, priceCents: o.price_cents, free },
          },
        ]
      : []),
  ]);
}

/** The winner's card went through: the receipt. */
export async function notifyPaid(orderId: string): Promise<void> {
  const [o] = await getSql()<
    {
      buyer_id: string | null;
      title: string | null;
      total_cents: number;
      card_last4: string | null;
    }[]
  >`
    select o.buyer_id, l.title, o.total_cents, o.card_last4
    from public.orders o join public.listings l on l.id = o.listing_id
    where o.id = ${orderId} and o.status = 'paid'`;
  if (!o?.buyer_id) return;
  await notify({
    userId: o.buyer_id,
    dedupeKey: `paid:${orderId}`,
    data: {
      kind: "paid",
      orderId,
      title: o.title ?? "your win",
      totalCents: o.total_cents,
      cardLast4: o.card_last4,
    },
  });
}

/** Someone just lost the lead on an auction. */
export async function notifyOutbid(input: {
  userId: string;
  auctionId: string;
  bidCount: number;
  priceCents: number;
}): Promise<void> {
  const [a] = await getSql()<{ listing_id: string; title: string | null }[]>`
    select l.id as listing_id, l.title from public.auctions a
    join public.listings l on l.id = a.listing_id where a.id = ${input.auctionId}`;
  if (!a) return;
  await notify({
    userId: input.userId,
    dedupeKey: `outbid:${input.auctionId}:${input.bidCount}`,
    data: {
      kind: "outbid",
      listingId: a.listing_id,
      title: a.title ?? "that item",
      priceCents: input.priceCents,
    },
  });
}

/** The seller hears about the first bid on each auction, not every one after it. */
export async function notifyFirstBid(input: {
  auctionId: string;
  priceCents: number;
}): Promise<void> {
  const [a] = await getSql()<{ listing_id: string; title: string | null; seller_id: string }[]>`
    select l.id as listing_id, l.title, l.seller_id from public.auctions a
    join public.listings l on l.id = a.listing_id where a.id = ${input.auctionId}`;
  if (!a) return;
  await notify({
    userId: a.seller_id,
    dedupeKey: `first-bid:${input.auctionId}`,
    data: {
      kind: "first_bid",
      listingId: a.listing_id,
      title: a.title ?? "item",
      priceCents: input.priceCents,
    },
  });
}

/** A payout reached "paid": the seller hears it's on the way. */
export async function notifyPayoutSent(payoutId: string): Promise<void> {
  const [p] = await getSql()<{ seller_id: string | null; amount_cents: number }[]>`
    select seller_id, amount_cents from public.payouts where id = ${payoutId} and status = 'paid'`;
  if (!p?.seller_id) return;
  await notify({
    userId: p.seller_id,
    dedupeKey: `payout:${payoutId}`,
    data: { kind: "payout_sent", amountCents: p.amount_cents },
  });
}
