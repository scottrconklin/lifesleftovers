import "server-only";
import { marketplaceConfig } from "@/config/marketplace";
import { getSql } from "@/db/client";
import { checkContactDetails } from "@/lib/contact-filter";
import type { OrderStatus } from "@/lib/orders";
import { canRate, type Reputation } from "@/lib/ratings";

/**
 * Ratings both ways after pickup: one thumbs up or down per person per order, with an optional
 * public note (so it goes through the contact filter). A track record builds only on the site.
 */

export type RateResult = "rated" | "not-allowed" | "already-rated" | "contact-details" | "too-long";

export async function rateOrder(input: {
  orderId: string;
  raterId: string;
  positive: boolean;
  note?: string;
  now?: Date;
}): Promise<RateResult> {
  const now = input.now ?? new Date();
  const note = (input.note ?? "").trim().replace(/\s+/g, " ");
  if (note.length > marketplaceConfig.ratings.noteMaxLength) return "too-long";
  if (note && !checkContactDetails(note).ok) return "contact-details";
  const sql = getSql();
  const [o] = await sql<
    {
      buyer_id: string | null;
      seller_id: string | null;
      status: OrderStatus;
      picked_up_at: Date | null;
      released_at: Date | null;
    }[]
  >`
    select buyer_id, seller_id, status, picked_up_at, released_at
    from public.orders where id = ${input.orderId}`;
  if (!o || (input.raterId !== o.buyer_id && input.raterId !== o.seller_id)) return "not-allowed";
  if (!canRate({ status: o.status, pickedUpAt: o.picked_up_at, releasedAt: o.released_at, now })) {
    return "not-allowed";
  }
  const raterIsBuyer = input.raterId === o.buyer_id;
  const [row] = await sql`
    insert into public.ratings (order_id, rater_id, ratee_id, ratee_role, positive, note,
      created_at)
    values (${input.orderId}, ${input.raterId}, ${raterIsBuyer ? o.seller_id : o.buyer_id},
      ${raterIsBuyer ? "seller" : "buyer"}, ${input.positive}, ${note || null}, ${now})
    on conflict (order_id, rater_id) do nothing
    returning id`;
  return row ? "rated" : "already-rated";
}

/** The viewer's rating on this order, if they've given one. */
export async function myRating(
  orderId: string,
  raterId: string,
): Promise<{ positive: boolean; note: string | null } | null> {
  const [row] = await getSql()<{ positive: boolean; note: string | null }[]>`
    select positive, note from public.ratings where order_id = ${orderId} and rater_id = ${raterId}`;
  return row ?? null;
}

/** A member's track record: ratings as buyer and seller together, and missed pickups. */
export async function reputationFor(userId: string): Promise<Reputation> {
  const [row] = await getSql()<{ positive: number; total: number; missed: number }[]>`
    select
      (select count(*) filter (where positive)::int from public.ratings where ratee_id = ${userId})
        as positive,
      (select count(*)::int from public.ratings where ratee_id = ${userId}) as total,
      (select count(*)::int from public.no_shows where user_id = ${userId}) as missed`;
  return {
    positive: row?.positive ?? 0,
    total: row?.total ?? 0,
    missedPickups: row?.missed ?? 0,
  };
}
