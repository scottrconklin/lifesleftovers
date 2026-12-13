import "server-only";
import { getSql } from "@/db/client";
import { checkContactDetails } from "@/lib/contact-filter";
import type { OrderStatus } from "@/lib/orders";
import { canWithdrawOrder, WITHDRAW_NOTE_MAX, type WithdrawReason } from "@/lib/withdraw";
import { fastClockOn } from "@/server/auctions/schedule";
import { notifyAuctionWithdrawn, notifySaleWithdrawn } from "@/server/notify/events";
import type { Deps } from "@/server/payments/deps";
import { refundOrder } from "@/server/payments/orders";
import { broadcastAuctionClosed } from "@/server/realtime/broadcast";
import { closingNightOptions, type MetroSchedule } from "./metro-schedule";

/**
 * "Withdraw item": the seller's way out when something happens to an item people are counting on.
 * During the auction it ends with no sale; after the sale the buyer pays nothing or gets every
 * cent back. It's final for that auction, everyone affected is told, and it's kept on record.
 */

export type WithdrawInput = { reason: WithdrawReason; note?: string };
export type WithdrawResult = "withdrawn" | "not-allowed" | "contact-details";

const cleanNote = (note: string | undefined) => note?.trim().slice(0, WITHDRAW_NOTE_MAX) || null;

/** Pull a running auction. The auction row is locked, so a bid and a withdrawal can't cross. */
export async function withdrawAuction(
  listingId: string,
  sellerId: string,
  input: WithdrawInput,
): Promise<WithdrawResult> {
  const note = cleanNote(input.note);
  if (note && !checkContactDetails(note).ok) return "contact-details";
  const done = await getSql().begin(async (tx) => {
    const [a] = await tx<
      {
        id: string;
        metro_id: string;
      }[]
    >`
      select a.id, a.metro_id
      from public.auctions a join public.listings l on l.id = a.listing_id
      where a.listing_id = ${listingId} and l.seller_id = ${sellerId} and l.status = 'live'
        and a.status = 'open' and a.ends_at > clock_timestamp()
      for update of a`;
    if (!a) return null;
    await tx`
      update public.auctions set status = 'cancelled', updated_at = now() where id = ${a.id}`;
    await tx`
      update public.listings
      set status = 'ended', needs_decision = false, second_chance = false, updated_at = now()
      where id = ${listingId}`;
    await tx`
      insert into public.withdrawals (listing_id, auction_id, seller_id, reason, note)
      values (${listingId}, ${a.id}, ${sellerId}, ${input.reason}, ${note})`;
    return a;
  });
  if (!done) return "not-allowed";
  await broadcastAuctionClosed(done.metro_id, {
    auctionId: done.id,
    outcome: "unsold",
    priceCents: 0,
  });
  await notifyAuctionWithdrawn(done.id);
  return "withdrawn";
}

/**
 * Call off a sale or a free claim before pickup. A charge already made is refunded in full; one
 * not made yet never is. Safe to press again if a refund didn't go through.
 */
export async function withdrawSale(
  orderId: string,
  sellerId: string,
  input: WithdrawInput,
  deps: Deps = {},
): Promise<WithdrawResult> {
  const note = cleanNote(input.note);
  if (note && !checkContactDetails(note).ok) return "contact-details";
  const now = deps.now ?? new Date();
  const outcome = await getSql().begin(async (tx) => {
    const [o] = await tx<
      { status: OrderStatus; picked_up_at: Date | null; auction_id: string; listing_id: string }[]
    >`
      select status, picked_up_at, auction_id, listing_id from public.orders
      where id = ${orderId} and seller_id = ${sellerId}
      for update`;
    if (!o || !canWithdrawOrder({ status: o.status, pickedUpAt: o.picked_up_at })) return null;
    await tx`
      insert into public.withdrawals (listing_id, auction_id, order_id, seller_id, reason, note)
      values (${o.listing_id}, ${o.auction_id}, ${orderId}, ${sellerId}, ${input.reason}, ${note})
      on conflict (auction_id) do nothing`;
    if (o.status === "paid") {
      // Stops a release or "Picked up" from here on; the refund itself follows.
      await tx`
        update public.orders
        set refund_requested_at = coalesce(refund_requested_at, ${now}), reschedule_by = null,
          updated_at = ${now}
        where id = ${orderId}`;
      return "refund" as const;
    }
    await tx`
      update public.orders
      set status = 'cancelled', cancelled_at = ${now}, cancel_reason = 'seller_withdrew',
        reschedule_by = null, updated_at = ${now}
      where id = ${orderId}`;
    await tx`
      update public.listings
      set status = 'ended', needs_decision = false, second_chance = false, updated_at = ${now}
      where id = ${o.listing_id} and status = 'sold'`;
    return "cancelled" as const;
  });
  if (!outcome) return "not-allowed";
  if (outcome === "refund") {
    const refunded = await refundOrder(orderId, { sellerId }, deps);
    if (refunded !== "refunded") return "not-allowed";
  }
  await notifySaleWithdrawn(orderId);
  return "withdrawn";
}

export type Withdrawal = { reason: WithdrawReason; note: string | null };

/** Why this run was withdrawn, if it was. */
export async function withdrawalForAuction(auctionId: string): Promise<Withdrawal | null> {
  const [row] = await getSql()<Withdrawal[]>`
    select reason, note from public.withdrawals where auction_id = ${auctionId}`;
  return row ?? null;
}

/** The seller's listings whose latest auction was withdrawn (for "Your listings"). */
export async function withdrawnListingIds(sellerId: string): Promise<Set<string>> {
  const rows = await getSql()<{ listing_id: string }[]>`
    select w.listing_id from public.withdrawals w
    where w.seller_id = ${sellerId}
      and w.auction_id = (select a.id from public.auctions a
        where a.listing_id = w.listing_id order by a.created_at desc limit 1)`;
  return new Set(rows.map((r) => r.listing_id));
}

/**
 * The Closing Nights a listing can pick. A withdrawn item goes to a later night than the one it
 * was pulled from, so withdrawing can't be used to restart the same auction. (The fast clock's
 * nights are minutes apart on one date, so it skips this.)
 */
export async function closingNightsFor(listingId: string, schedule: MetroSchedule) {
  const nights = closingNightOptions(schedule);
  if (!nights || fastClockOn()) return nights;
  const [row] = await getSql()<{ date: string | null }[]>`
    select max(a.closing_night_date)::text as date
    from public.withdrawals w join public.auctions a on a.id = w.auction_id
    where w.listing_id = ${listingId}`;
  const after = row?.date;
  return after ? nights.filter((n) => n.date > after) : nights;
}
