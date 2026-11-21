import "server-only";
import { getSql } from "@/db/client";
import { decryptAddress } from "./address-crypto";

/**
 * Every place an exact pickup address is decrypted. There are only two readers:
 *
 * - the seller, prefilling their own sell form;
 * - the winner of a paid sale (or a free item's claimant) while the pickup is still ahead or
 *   just done.
 *
 * Everyone else sees the area name and the zip-centroid distance. Never log an address.
 */

/** How long after the money is released (or a free item picked up) the winner can still see it. */
const WINNER_SEES_FOR_DAYS = 14;

/**
 * The seller's address for this listing, else the one from their most recent listing (so it's
 * typed once). Only ever the seller's own.
 */
export async function sellerPickupAddress(
  sellerId: string,
  listingId: string,
): Promise<string | null> {
  const [row] = await getSql()<{ pickup_address_enc: string }[]>`
    select pickup_address_enc from public.listings
    where seller_id = ${sellerId} and pickup_address_enc is not null
    order by (id = ${listingId}) desc, posted_at desc nulls last
    limit 1`;
  return row ? decryptAddress(row.pickup_address_enc) : null;
}

export type PickupAddress = { street: string; zip: string };

/**
 * The exact address, for the order's buyer only, once they've paid (or claimed a free item),
 * until a couple of weeks after pickup. Null for anyone else, or when the seller never gave one.
 */
export async function pickupAddressForBuyer(
  orderId: string,
  viewerId: string,
  now = new Date(),
): Promise<PickupAddress | null> {
  const cutoff = new Date(now.getTime() - WINNER_SEES_FOR_DAYS * 24 * 60 * 60 * 1000);
  const [row] = await getSql()<{ pickup_address_enc: string | null; pickup_zip: string | null }[]>`
    select l.pickup_address_enc, l.pickup_zip
    from public.orders o join public.listings l on l.id = o.listing_id
    where o.id = ${orderId} and o.buyer_id = ${viewerId}
      and (o.status in ('paid', 'problem_reported')
        or (o.status = 'claimed' and coalesce(o.picked_up_at, ${now}) > ${cutoff})
        or (o.status = 'released' and o.released_at > ${cutoff}))`;
  if (!row?.pickup_address_enc || !row.pickup_zip) return null;
  const street = decryptAddress(row.pickup_address_enc);
  return street ? { street, zip: row.pickup_zip } : null;
}
