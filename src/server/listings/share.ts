import "server-only";
import { marketplaceConfig } from "@/config/marketplace";
import { countdown } from "@/lib/countdown";
import { formatCents } from "@/lib/money";
import { auctionForListing } from "@/server/auctions/service";
import { findZip } from "@/server/geo/places";
import { metroSchedule } from "./metro-schedule";
import { findPublicListing, listPhotos } from "./repo";

/**
 * What a shared link shows (SPEC "a social share image template: photo, price, 'Ends Sun
 * 7:42 PM', small logo"): public listings only, so a draft or another city's listing never leaks
 * into a preview.
 */
export type ShareFacts = {
  title: string;
  /** "$7" or "Free". */
  price: string;
  /** "5 bids". */
  bids: string;
  /** "Ends Sun 7:42 PM", "5h 12m", "Sold $14"… */
  ends: string | null;
  area: string | null;
  /** Storage key of the cover photo (the share image embeds it). */
  coverKey: string | null;
  whyItsHere: string | null;
};

export async function shareFacts(listingId: string, now = new Date()): Promise<ShareFacts | null> {
  const found = await findPublicListing(listingId);
  if (!found) return null;
  const { listing } = found;
  const [auction, photos, place, schedule] = await Promise.all([
    auctionForListing(listingId),
    listPhotos(listingId),
    listing.pickupZip ? findZip(listing.pickupZip) : Promise.resolve(null),
    listing.metroId ? metroSchedule(listing.metroId) : Promise.resolve(undefined),
  ]);
  const cover = photos.find((p) => p.kind === "photo");
  const priceCents = auction?.currentPriceCents ?? listing.startPriceCents;
  const bidCount = auction?.bidCount ?? 0;
  return {
    title: listing.title ?? "Up for auction",
    price: listing.isFree && bidCount === 0 ? "Free" : formatCents(priceCents),
    bids: `${bidCount} ${bidCount === 1 ? "bid" : "bids"}`,
    ends: auction
      ? countdown({
          now,
          endsAt: auction.endsAt,
          timeZone: schedule?.timeZone ?? marketplaceConfig.closingNight.defaultTimeZone,
          bidCount,
          currentPriceCents: priceCents,
          relists: listing.unsoldAction !== "end",
        }).text
      : null,
    area: place?.area?.name ?? place?.placeName ?? place?.metro?.shortName ?? null,
    coverKey: cover?.storageKey ?? null,
    whyItsHere: listing.whyItsHere,
  };
}
