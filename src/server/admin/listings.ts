import "server-only";
import { getSql } from "@/db/client";
import { syncAuctionForListing } from "@/server/auctions/service";
import { recordAdminAction } from "./audit";

/**
 * Taking a listing down: it leaves the wall and its open auction ends with no sale, bids or
 * not (SPEC "Admin moderation"). Orders already made aren't touched: refunds are separate.
 */
export async function removeListing(
  listingId: string,
  adminId: string,
  reason: string,
): Promise<boolean> {
  return getSql().begin(async (tx) => {
    const [row] = await tx`
      update public.listings set status = 'removed', updated_at = now()
      where id = ${listingId} and status in ('draft', 'in_review', 'live', 'ended')
      returning id`;
    if (!row) return false;
    await tx`
      update public.auctions set status = 'cancelled', updated_at = now()
      where listing_id = ${listingId} and status = 'open'`;
    await tx`
      update public.listing_reports set resolved_at = now()
      where listing_id = ${listingId} and resolved_at is null`;
    await recordAdminAction(
      {
        adminId,
        action: "remove-listing",
        targetType: "listing",
        targetId: listingId,
        note: reason,
      },
      tx,
    );
    return true;
  });
}

/**
 * Approve a listing that moderation sent to review (or whose reports turned out fine): it goes
 * live and gets its auction, and any open reports are closed.
 */
export async function approveListing(listingId: string, adminId: string): Promise<boolean> {
  const approved = await getSql().begin(async (tx) => {
    const [row] = await tx`
      update public.listings
      set status = case when status = 'in_review' then 'live'::listing_status else status end,
        moderation = jsonb_set(coalesce(moderation, '{}'::jsonb), '{verdict}', '"ok"'),
        updated_at = now()
      where id = ${listingId} and status in ('in_review', 'live')
      returning id`;
    if (!row) return false;
    await tx`
      update public.listing_reports set resolved_at = now()
      where listing_id = ${listingId} and resolved_at is null`;
    await recordAdminAction(
      { adminId, action: "approve-listing", targetType: "listing", targetId: listingId },
      tx,
    );
    return true;
  });
  if (approved) await syncAuctionForListing(listingId);
  return approved;
}
