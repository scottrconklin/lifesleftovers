import type { Metadata } from "next";
import { EmptyState } from "@/components/EmptyState";
import Link from "next/link";
import { Suspense } from "react";
import { CardSkeleton, PageCard } from "@/components/PageCard";
import { countdown } from "@/lib/countdown";
import { formatCents } from "@/lib/money";
import { formatShortDate } from "@/lib/time";
import { sellerAuctions, type ListingAuction } from "@/server/auctions/mine";
import { requireViewer } from "@/server/auth/session";
import { listingPhotoUrl } from "@/server/images/photo-urls";
import { sellerListings, type SellerListing } from "@/server/listings/repo";
import { withdrawnListingIds } from "@/server/listings/withdraw";

export const metadata: Metadata = { title: "Your listings" };

export default function MyListingsPage() {
  return (
    <PageCard title="Your listings">
      <Suspense fallback={<CardSkeleton lines={4} />}>
        <MyListings />
      </Suspense>
    </PageCard>
  );
}

function statusLine(l: SellerListing, withdrawn: boolean): string {
  switch (l.status) {
    case "draft":
      return "Draft";
    case "awaiting_approval":
      return "Listed for you · approve it to go live";
    case "in_review":
      return "In review";
    case "cancelled":
      return "Cancelled";
    case "removed":
      return "Removed";
    case "sold":
      return "Sold";
    case "ended":
      if (withdrawn) return "Withdrawn · relist anytime";
      return l.needsDecision ? "Unsold twice: your call" : "Ended · relist anytime";
    case "live":
      if (l.metroStatus !== "open") return `Waiting for ${l.metroShortName ?? "your city"} to open`;
      return l.closingNightDate ? `Live · Ends ${formatShortDate(l.closingNightDate)}` : "Live";
  }
}

/** The price as it stands, with the bids and time left while an auction runs. */
function detailLine(
  l: SellerListing,
  auction: ListingAuction | undefined,
  withdrawn: boolean,
): string {
  const bids = auction?.bidCount ?? 0;
  const price =
    auction && bids > 0
      ? formatCents(auction.currentPriceCents)
      : l.isFree
        ? "Free"
        : formatCents(l.startPriceCents);
  if (l.status !== "live" || l.metroStatus !== "open" || !auction?.open) {
    return `${price} · ${statusLine(l, withdrawn)}`;
  }
  const count = bids === 0 ? "No bids yet" : `${bids} ${bids === 1 ? "bid" : "bids"}`;
  const ends = countdown({ ...auction, now: new Date(), relists: false });
  return `${price} · ${count} · ${ends.text}`;
}

async function MyListings() {
  const viewer = await requireViewer("/account/listings");
  const [listings, auctions, withdrawn] = await Promise.all([
    sellerListings(viewer.id),
    sellerAuctions(viewer.id),
    withdrawnListingIds(viewer.id),
  ]);
  if (listings.length === 0) {
    return (
      <EmptyState title="Nothing listed yet" action={{ href: "/sell", label: "Sell an item" }}>
        That garage isn&apos;t going to empty itself.
      </EmptyState>
    );
  }
  return (
    <ul className="flex flex-col divide-y divide-brand-line">
      {listings.map((l) => (
        <li key={l.id}>
          <Link
            href={l.status === "draft" ? `/sell/${l.id}` : `/listings/${l.id}`}
            className="flex items-center gap-3 py-3"
          >
            {l.coverKey ? (
              // eslint-disable-next-line @next/next/no-img-element -- CDN-sized storage URLs
              <img
                src={listingPhotoUrl(l.coverKey, "thumb", { square: true })}
                alt=""
                className="size-14 shrink-0 rounded-lg object-cover"
              />
            ) : (
              <span className="size-14 shrink-0 rounded-lg bg-brand-sand" aria-hidden="true" />
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-brand-navy">
                {l.title ?? "Untitled draft"}
              </span>
              <span className="block text-sm text-brand-ink-muted">
                {detailLine(l, auctions.get(l.id), withdrawn.has(l.id))}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
