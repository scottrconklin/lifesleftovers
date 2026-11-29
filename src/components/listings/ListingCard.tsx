import Link from "next/link";
import { Countdown } from "@/components/item/Countdown";
import { countdown } from "@/lib/countdown";
import { distanceLabel } from "@/lib/distance";
import { formatCents } from "@/lib/money";
import { localDate, formatShortDate } from "@/lib/time";
import { cardBadges, isNiceFind } from "@/lib/wall";
import { listingPhotoUrl } from "@/server/images/photo-urls";
import type { NearbyListing } from "@/server/listings/repo";
import { listingPath } from "@/lib/listing-path";

/** A wall listing; `miles` is null when the visitor hasn't shared a location (landing page). */
export type CardListing = Omit<NearbyListing, "miles"> & { miles: number | null };

const BADGE_STYLE: Record<string, string> = {
  tonight: "bg-brand-mustard text-brand-navy",
  free: "bg-brand-avocado text-white",
  lot: "border-[1.5px] border-brand-navy bg-white text-brand-navy",
  nice: "bg-brand-navy text-white",
  second: "border-[1.5px] border-brand-navy bg-brand-cream text-brand-navy",
};

/**
 * A wall card (mockup Main.dc.html): square photo with up to two badges, the title, "$7 · 5 bids",
 * "8 mi · Katy", and a ticking end time in the SPEC countdown formats.
 */
export function ListingCard({
  listing,
  now,
  headingLevel = "h3",
}: {
  listing: CardListing;
  now: Date;
  headingLevel?: "h2" | "h3";
}) {
  const closingTonight = Boolean(
    listing.endsAt &&
    listing.endsAt > now &&
    localDate(listing.endsAt, listing.timeZone) === localDate(now, listing.timeZone),
  );
  const badges = cardBadges({
    closingTonight,
    isFree: listing.isFree,
    isLot: listing.isLot,
    lotItemCount: listing.lotItemCount,
    niceFind: isNiceFind(listing),
    secondChance: listing.secondChance,
  });
  const Heading = headingLevel;
  const price =
    listing.isFree && listing.bidCount === 0 ? "Free" : formatCents(listing.currentPriceCents);
  return (
    <li>
      <Link
        href={listingPath(listing)}
        className="flex h-full flex-col overflow-hidden rounded-xl bg-white text-left text-brand-navy shadow-[0_1px_2px_rgba(27,56,91,0.08)]"
      >
        <span className="relative block">
          {listing.coverKey ? (
            // eslint-disable-next-line @next/next/no-img-element -- CDN-sized storage URLs
            <img
              src={listingPhotoUrl(listing.coverKey, "card", { square: true })}
              alt=""
              loading="lazy"
              className="aspect-square w-full bg-brand-sand object-cover"
            />
          ) : (
            <span className="block aspect-square w-full bg-brand-sand" aria-hidden="true" />
          )}
          {badges.length > 0 ? (
            <span className="absolute top-2 left-2 flex flex-wrap gap-1" data-testid="card-badges">
              {badges.map((b) => (
                <span
                  key={b.key}
                  className={`px-2 py-0.75 text-[11px] leading-none font-bold tracking-wide ${BADGE_STYLE[b.key]}`}
                >
                  {b.label}
                </span>
              ))}
            </span>
          ) : null}
        </span>
        <span className="flex flex-1 flex-col px-3 pt-2.5 pb-3">
          <Heading className="truncate font-display text-[15px] leading-tight font-bold">
            {listing.title}
          </Heading>
          <span className="mt-1 text-[15px]">
            <strong>{price}</strong> · {listing.bidCount} {listing.bidCount === 1 ? "bid" : "bids"}
          </span>
          <span className="mt-0.5 text-[13px] text-brand-ink-muted">
            {listing.miles === null
              ? (listing.areaName ?? "Nearby")
              : distanceLabel(listing.miles, listing.areaName)}
          </span>
          <span className="mt-2 self-start rounded-md bg-[#FBF1D9] px-2 py-0.75 text-xs font-bold">
            {listing.endsAt ? (
              <Countdown
                endsAt={listing.endsAt.toISOString()}
                scheduledEndsAt={listing.endsAt.toISOString()}
                timeZone={listing.timeZone}
                bidCount={listing.bidCount}
                currentPriceCents={listing.currentPriceCents}
                relists
                initialText={
                  countdown({
                    now,
                    endsAt: listing.endsAt,
                    timeZone: listing.timeZone,
                    bidCount: listing.bidCount,
                    currentPriceCents: listing.currentPriceCents,
                    relists: true,
                  }).text
                }
              />
            ) : listing.closingNightDate ? (
              `Ends ${formatShortDate(listing.closingNightDate)}`
            ) : (
              "Ends after Closing Night"
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** Gray placeholder cards while the wall loads (SPEC: skeletons, not spinners). */
export function ListingCardSkeleton() {
  return (
    <li aria-hidden="true" className="overflow-hidden rounded-xl bg-white">
      <span className="block aspect-square w-full animate-pulse bg-brand-sand motion-reduce:animate-none" />
      <span className="flex flex-col gap-2 p-3">
        <span className="h-4 w-4/5 rounded bg-brand-sand" />
        <span className="h-4 w-1/2 rounded bg-brand-sand" />
        <span className="h-5 w-2/5 rounded bg-brand-sand" />
      </span>
    </li>
  );
}
