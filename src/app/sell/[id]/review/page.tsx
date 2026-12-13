import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { CardSkeleton } from "@/components/PageCard";
import { ReviewForm, type ReviewValues } from "@/components/sell/ReviewForm";
import { SellHeader } from "@/components/sell/SellHeader";
import { marketplaceConfig } from "@/config/marketplace";
import { editPermissions } from "@/lib/listing-rules";
import { fastClockOn } from "@/server/auctions/schedule";
import { requireStep } from "@/server/auth/session";
import { findZip } from "@/server/geo/places";
import { metroSchedule } from "@/server/listings/metro-schedule";
import { bidCountFor, findOwnListing, lastPickupWindows, listPhotos } from "@/server/listings/repo";
import { photoView } from "@/server/listings/views";
import { closingNightsFor } from "@/server/listings/withdraw";
import { sellerPickupAddress } from "@/server/privacy/pickup-address";

export const metadata: Metadata = { title: "Review your listing" };

/** A first listing's starting pickup windows: a weekday evening and a weekend morning. */
const STARTER_PICKUP_WINDOWS = [
  { dayOffset: 1, block: "evening" },
  { dayOffset: 6, block: "morning" },
] as const satisfies ReviewValues["pickupWindows"];

export default function ReviewPage({ params, searchParams }: PageProps<"/sell/[id]/review">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-3 px-4 pt-3">
      <Suspense fallback={<CardSkeleton lines={6} />}>
        <Review params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Review({ params, searchParams }: PageProps<"/sell/[id]/review">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const viewer = await requireStep("list", `/sell/${id}/review`);
  const listing = await findOwnListing(id, viewer.id);
  if (!listing) notFound();
  const permissions = editPermissions({ status: listing.status, bidCount: await bidCountFor(id) });
  if (!permissions.editEverything) redirect(`/listings/${id}`);

  const allPhotos = await listPhotos(id);
  if (!allPhotos.some((p) => p.kind === "photo")) redirect(`/sell/${id}`);

  const place = listing.pickupZip ? await findZip(listing.pickupZip) : null;
  // The seller's own history (an admin listing for them gets the seller's, not their own).
  const previousWindows =
    listing.pickupWindows.length > 0 ? null : await lastPickupWindows(listing.sellerId);
  const windowsHint =
    listing.pickupWindows.length > 0
      ? null
      : previousWindows
        ? "Same times as your last listing. Tap to change."
        : "We started you with two common times. Tap to change.";
  const schedule = place?.metro ? await metroSchedule(place.metro.id) : undefined;
  const closingNights = schedule ? await closingNightsFor(id, schedule) : null;
  const custom =
    !listing.isFree && listing.startPriceCents > marketplaceConfig.pricing.defaultStartPriceCents;

  const mode = listing.status === "draft" ? "post" : listing.status === "ended" ? "relist" : "edit";
  const bundle = query.bundle === "1";
  const values: ReviewValues = {
    title: listing.title ?? "",
    category: listing.category ?? "",
    condition: listing.condition ?? "",
    description: listing.description ?? "",
    whyItsHere: listing.whyItsHere ?? "",
    // "Bundle it into a lot" (after two unsold runs) opens this form with Lot switched on.
    isLot: listing.isLot || (bundle && mode !== "post"),
    isFree: bundle ? false : listing.isFree,
    lotItemCount: listing.lotItemCount,
    lotContents: listing.lotContents ?? "",
    sizeHint: listing.sizeHint,
    startChoice: custom ? "custom" : "default",
    customStart: custom ? String(listing.startPriceCents / 100) : "",
    isBrandName: listing.isBrandName,
    authenticityConfirmed: Boolean(listing.authenticityConfirmedAt),
    pickupZip: listing.pickupZip ?? "",
    // This listing's address, else the one from the seller's last listing: typed once.
    pickupAddress: (await sellerPickupAddress(listing.sellerId, id)) ?? "",
    // This listing's own windows, else what the seller chose last time, else two common times.
    pickupWindows:
      listing.pickupWindows.length > 0
        ? listing.pickupWindows
        : (previousWindows ?? STARTER_PICKUP_WINDOWS),
    closingNightDate: listing.closingNightDate,
    unsoldAction: listing.unsoldAction,
  };

  return (
    <>
      <SellHeader
        title={
          mode === "post"
            ? "Review your listing"
            : mode === "relist"
              ? "Relist your item"
              : "Edit your listing"
        }
        step={mode === "post" ? "Step 2 of 2" : ""}
        closeHref={mode === "post" ? "/account/listings" : `/listings/${id}`}
      />
      <ReviewForm
        // Next keeps a visited page's client state around, so coming back to this form by a link
        // would show the old dropdown choices (a select ignores a changed defaultValue). A key
        // from the saved values starts a fresh form whenever they differ from last time.
        key={JSON.stringify([mode, values])}
        listingId={id}
        mode={mode}
        values={values}
        aiFilled={Boolean(listing.aiSuggestion)}
        suggestedStartCents={listing.suggestedStartCents}
        photos={allPhotos.filter((p) => p.kind === "photo").map(photoView)}
        proofPhotos={allPhotos.filter((p) => p.kind !== "photo").map(photoView)}
        closingNights={closingNights}
        waitingMetroName={
          place?.metro && place.metro.status !== "open" ? place.metro.shortName : null
        }
        pickupAreaLabel={
          place ? `${place.area?.name ?? place.metro?.shortName ?? ""} ${place.zip}`.trim() : null
        }
        closingWeekday={schedule?.closingWeekday ?? marketplaceConfig.closingNight.defaultWeekday}
        turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || null}
        canRemovePhotos={permissions.editEverything}
        pickupWindowsHint={windowsHint}
        fastClock={fastClockOn()}
      />
    </>
  );
}
