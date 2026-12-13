import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/EmptyState";
import { CardSkeleton, PageCard } from "@/components/PageCard";
import { countdown } from "@/lib/countdown";
import { formatCents } from "@/lib/money";
import { myOpenBids } from "@/server/auctions/mine";
import { requireViewer } from "@/server/auth/session";
import { listingPhotoUrl } from "@/server/images/photo-urls";

export const metadata: Metadata = { title: "Your bids" };

export default function MyBidsPage() {
  return (
    <PageCard title="Your bids">
      <Suspense fallback={<CardSkeleton lines={4} />}>
        <MyBids />
      </Suspense>
    </PageCard>
  );
}

async function MyBids() {
  const viewer = await requireViewer("/account/bids");
  const bids = await myOpenBids(viewer.id);
  if (bids.length === 0) {
    return (
      <EmptyState title="No bids going" action={{ href: "/browse", label: "Browse auctions" }}>
        Anything you bid on shows up here until it closes. Wins move to Wins and sales.
      </EmptyState>
    );
  }
  const now = new Date();
  return (
    <ul className="flex flex-col divide-y divide-brand-line">
      {bids.map((b) => {
        const ends = countdown({ ...b, now, relists: false });
        return (
          <li key={b.listingId}>
            <Link href={`/listings/${b.listingId}`} className="flex items-center gap-3 py-3">
              {b.coverKey ? (
                // eslint-disable-next-line @next/next/no-img-element -- CDN-sized storage URLs
                <img
                  src={listingPhotoUrl(b.coverKey, "thumb", { square: true })}
                  alt=""
                  className="size-14 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <span className="size-14 shrink-0 rounded-lg bg-brand-sand" aria-hidden="true" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-brand-navy">{b.title}</span>
                <span
                  className={`block text-sm font-semibold ${b.leading ? "text-brand-avocado" : "text-brand-tomato-deep"}`}
                >
                  {b.leading ? "You're winning" : "Outbid!"}
                </span>
                <span className="block text-sm text-brand-navy">
                  Current {formatCents(b.currentPriceCents)} · Your max {formatCents(b.myMaxCents)}
                </span>
                <span className="block text-sm text-brand-ink-muted">
                  {b.bidCount} {b.bidCount === 1 ? "bid" : "bids"} · {ends.text}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
