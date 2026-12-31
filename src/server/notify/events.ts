import "server-only";
import { getSql } from "@/db/client";
import { withdrawReasonLabel, type WithdrawReason } from "@/lib/withdraw";
import { listingHref } from "@/server/listings/share-links";
import { allowOncePer } from "@/server/rate-limit";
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

/** Someone asked about a listing: the seller, who otherwise only sees it by opening the page. */
export async function notifyQuestion(questionId: string): Promise<void> {
  const [q] = await getSql()<
    { listing_id: string; title: string | null; seller_id: string; body: string }[]
  >`
    select l.id as listing_id, l.title, l.seller_id, q.body
    from public.listing_questions q join public.listings l on l.id = q.listing_id
    where q.id = ${questionId}`;
  if (!q) return;
  await notify({
    userId: q.seller_id,
    dedupeKey: `question:${questionId}`,
    data: {
      kind: "question",
      listingId: q.listing_id,
      listingPath: await listingHref(q.listing_id),
      title: q.title ?? "item",
      question: q.body,
    },
  });
}

/** The seller answered: whoever asked. */
export async function notifyAnswered(questionId: string): Promise<void> {
  const [q] = await getSql()<
    {
      listing_id: string;
      title: string | null;
      asker_id: string | null;
      body: string;
      answer: string;
    }[]
  >`
    select l.id as listing_id, l.title, q.asker_id, q.body, q.answer
    from public.listing_questions q join public.listings l on l.id = q.listing_id
    where q.id = ${questionId} and q.answer is not null`;
  if (!q?.asker_id) return;
  await notify({
    userId: q.asker_id,
    dedupeKey: `answered:${questionId}`,
    data: {
      kind: "answered",
      listingId: q.listing_id,
      listingPath: await listingHref(q.listing_id),
      title: q.title ?? "that item",
      question: q.body,
      answer: q.answer,
    },
  });
}

/**
 * A chat message arrived: the other person, at most once an hour per chat. The message itself
 * stays in the app.
 */
export async function notifyMessage(messageId: string, now = new Date()): Promise<void> {
  const [m] = await getSql()<
    { order_id: string; title: string | null; to_id: string | null; from: string }[]
  >`
    select o.id as order_id, l.title,
      case when m.sender_id = o.buyer_id then o.seller_id else o.buyer_id end as to_id,
      coalesce(u.display_name,
        case when m.sender_id = o.buyer_id then 'The buyer' else 'The seller' end) as "from"
    from public.messages m
    join public.orders o on o.id = m.order_id
    join public.listings l on l.id = o.listing_id
    join public.users u on u.id = m.sender_id
    where m.id = ${messageId}`;
  if (!m?.to_id) return;
  if (!(await allowOncePer("messageNotice", `${m.order_id}:${m.to_id}`, now))) return;
  await notify({
    userId: m.to_id,
    dedupeKey: `message:${messageId}`,
    data: { kind: "message", orderId: m.order_id, title: m.title ?? "your order", from: m.from },
  });
}

/** A running auction was withdrawn: everyone who bid, tapped "I want it" or is watching. */
export async function notifyAuctionWithdrawn(auctionId: string): Promise<void> {
  const rows = await getSql()<
    { user_id: string; listing_id: string; title: string | null; reason: WithdrawReason }[]
  >`
    select p.user_id, l.id as listing_id, l.title, w.reason
    from public.withdrawals w
    join public.listings l on l.id = w.listing_id
    join lateral (
      select bidder_id as user_id from public.bids where auction_id = w.auction_id
      union select user_id from public.want_taps where auction_id = w.auction_id
      union select user_id from public.watches where listing_id = w.listing_id
    ) p on true
    where w.auction_id = ${auctionId} and p.user_id <> l.seller_id`;
  await notify(
    rows.map((r) => ({
      userId: r.user_id,
      dedupeKey: `withdrawn:${auctionId}:${r.user_id}`,
      data: {
        kind: "withdrawn" as const,
        listingId: r.listing_id,
        title: r.title ?? "that item",
        reason: withdrawReasonLabel(r.reason),
      },
    })),
  );
}

/** A sale or claim was called off by the seller: tell the buyer. */
export async function notifySaleWithdrawn(orderId: string): Promise<void> {
  const [o] = await getSql()<
    {
      buyer_id: string | null;
      title: string | null;
      reason: WithdrawReason;
      refund_cents: number;
    }[]
  >`
    select o.buyer_id, l.title, w.reason,
      case when o.status = 'refunded' then o.total_cents else 0 end as refund_cents
    from public.orders o
    join public.listings l on l.id = o.listing_id
    join public.withdrawals w on w.auction_id = o.auction_id
    where o.id = ${orderId}`;
  if (!o?.buyer_id) return;
  await notify({
    userId: o.buyer_id,
    dedupeKey: `sale-withdrawn:${orderId}`,
    data: {
      kind: "sale_withdrawn",
      orderId,
      title: o.title ?? "your win",
      reason: withdrawReasonLabel(o.reason),
      refundCents: o.refund_cents,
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
