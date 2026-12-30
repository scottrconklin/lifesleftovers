import { MessageCircle, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { pickWeirdAction, removeListingAction } from "@/app/admin/actions";
import {
  approveListingForMe,
  cancelListing,
  declineListingForMe,
  endListing,
  relistNow,
} from "@/app/sell/actions";
import { Avatar } from "@/components/Avatar";
import { FormMessage } from "@/components/forms/FormMessage";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { AddPhotos } from "@/components/item/AddPhotos";
import { AuctionPanel } from "@/components/item/AuctionPanel";
import { ClosedAuction } from "@/components/item/ClosedAuction";
import { PhotoGallery } from "@/components/item/PhotoGallery";
import { Questions } from "@/components/item/Questions";
import { ReportListing } from "@/components/item/ReportListing";
import { OwnListingTabBar } from "@/components/nav/TabBar";
import { SellingSummary } from "@/components/item/SellingSummary";
import { ShareButton } from "@/components/item/ShareButton";
import { WantButton } from "@/components/item/WantButton";
import { WatchButton } from "@/components/item/WatchButton";
import { WithdrawForm } from "@/components/item/WithdrawForm";
import { ListingBadges } from "@/components/listings/Badges";
import { SellerNoteForm } from "@/components/listings/SellerNoteForm";
import { CardSkeleton } from "@/components/PageCard";
import { buttonVariants } from "@/components/ui/button";
import { countdown, daysHoursLeft, endsAtLabel } from "@/lib/countdown";
import { formatMiles } from "@/lib/distance";
import {
  categoryLabel,
  conditionLabel,
  PICKUP_BLOCKS,
  pickupDayLabel,
  SIZE_HINTS,
} from "@/lib/listing-options";
import { editPermissions, maxPhotos } from "@/lib/listing-rules";
import { marketplaceConfig } from "@/config/marketplace";
import { formatCents } from "@/lib/money";
import { reputationLabel } from "@/lib/ratings";
import { withNext } from "@/lib/next-path";
import { withdrawReasonLabel } from "@/lib/withdraw";
import { localDate, weekdayName } from "@/lib/time";
import { sellingSummary } from "@/server/auctions/mine";
import { auctionForListing, bidStanding, hasEverBid } from "@/server/auctions/service";
import { wantStatus } from "@/server/auctions/want";
import { isWatching } from "@/server/auctions/watch";
import { getViewer } from "@/server/auth/session";
import { findZip, milesBetweenZips } from "@/server/geo/places";
import { getViewerLocation } from "@/server/geo/viewer-location";
import { listingPhotoUrl } from "@/server/images/photo-urls";
import { photoView } from "@/server/listings/views";
import { metroSchedule } from "@/server/listings/metro-schedule";
import { questionsForListing } from "@/server/listings/questions";
import { REPORT_REASONS } from "@/server/listings/reports";
import { shareFacts } from "@/server/listings/share";
import { resolveListingRoute } from "@/server/listings/share-links";
import {
  bidCountFor,
  findOwnListing,
  findPublicListing,
  listPhotos,
  sellerSummary,
} from "@/server/listings/repo";
import { withdrawalForAuction } from "@/server/listings/withdraw";
import { reputationFor } from "@/server/orders/ratings";
import { outcomeForAuction } from "@/server/orders/repo";
import { defaultCard } from "@/server/payments/cards";

/**
 * Server-rendered title, description and share card for public listings (the image itself comes
 * from ./opengraph-image.tsx). Drafts and listings outside open cities get a plain title.
 */
export async function generateMetadata({ params }: PageProps<"/listings/[id]">): Promise<Metadata> {
  await connection(); // the price and the clock change: never prerendered
  const route = await resolveListingRoute((await params).id);
  const facts = route ? await shareFacts(route.id) : null;
  if (!facts) return { title: "Listing", robots: { index: false } };
  const description = [
    `${facts.price} · ${facts.bids}`,
    facts.ends,
    facts.area,
    facts.whyItsHere ? `"${facts.whyItsHere}"` : null,
  ]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 200);
  return {
    title: facts.title,
    description,
    alternates: { canonical: route!.path },
    openGraph: { title: facts.title, description, type: "website", url: route!.path },
    twitter: { card: "summary_large_image", title: facts.title, description },
  };
}

/**
 * The item page (mockup Item.dc.html). Everyone sees live listings in open metros; the seller also
 * sees their own drafts and listings in review or waiting for their city, with edit controls.
 */
export default function ItemPage({ params, searchParams }: PageProps<"/listings/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3.5 px-4 pt-0 pb-32 sm:pt-6">
      <Suspense fallback={<CardSkeleton lines={6} />}>
        <Item params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

/** The page's search params back as "?a=1&b=2" (or ""), for redirects. */
function queryString(query: Record<string, string | string[] | undefined>): string {
  const out = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) {
      out.append(key, v);
    }
  }
  const s = out.toString();
  return s ? `?${s}` : "";
}

const STATUS_TEXT: Record<string, string> = {
  draft: "Draft: not posted yet",
  awaiting_approval: "Listed for you by Life's Leftovers: waiting for your OK",
  in_review: "In review: a person will check it before it goes live",
  live: "Live",
  cancelled: "Cancelled",
  removed: "Removed by Life's Leftovers",
  sold: "Sold",
  ended: "Ended unsold",
};

async function Item({ params, searchParams }: PageProps<"/listings/[id]">) {
  const [{ id: param }, query] = await Promise.all([params, searchParams]);
  const route = await resolveListingRoute(param);
  if (!route) notFound();
  // Old id links and renamed titles land on the current friendly address.
  if (`/listings/${decodeURIComponent(param)}` !== route.path) {
    permanentRedirect(`${route.path}${queryString(query)}`);
  }
  const id = route.id;
  const viewer = await getViewer();
  const own = viewer ? await findOwnListing(id, viewer.id) : undefined;
  const pub = own ? undefined : await findPublicListing(id);
  const listing = own ?? pub?.listing;
  if (!listing) notFound();

  const [photos, place, location, bids, auction, seller, questions, reputation] = await Promise.all(
    [
      listPhotos(id),
      listing.pickupZip ? findZip(listing.pickupZip) : Promise.resolve(null),
      getViewerLocation(),
      bidCountFor(id),
      auctionForListing(id),
      sellerSummary(listing.sellerId),
      questionsForListing(id, viewer?.id ?? null),
      reputationFor(listing.sellerId),
    ],
  );
  const schedule = listing.metroId ? await metroSchedule(listing.metroId) : undefined;
  const miles =
    location && listing.pickupZip ? await milesBetweenZips(location.zip, listing.pickupZip) : null;
  const permissions = editPermissions({ status: listing.status, bidCount: bids });
  const shown = photos.filter((p) => p.kind === "photo");
  const proof = photos.filter((p) => p.kind !== "photo");
  const blockLabel = (slug: string) =>
    PICKUP_BLOCKS.find((b) => b.slug === slug)?.label.toLowerCase();
  const title = listing.title ?? "Untitled draft";
  const timeZone = schedule?.timeZone ?? "America/Chicago";
  const now = new Date();

  const auctionOpen = auction?.status === "open";
  // The badge follows the auction's actual end (in the metro's zone), not just the listing's date.
  const closingDay = !auction
    ? listing.closingNightDate
    : auctionOpen
      ? localDate(auction.endsAt, timeZone)
      : null;
  // Whether an unsold run comes back next week: not when the seller chose "end", and not when
  // this is the run that triggers the "what now?" prompt.
  const relists =
    listing.unsoldAction !== "end" &&
    listing.unsoldRuns + 1 < marketplaceConfig.listings.unsoldRunsBeforePrompt;
  const [outcome, want, withdrawal] = await Promise.all([
    auction && !auctionOpen ? outcomeForAuction(auction.id, viewer?.id ?? null) : null,
    auction && auctionOpen && auction.isFree ? wantStatus(auction.id, viewer?.id ?? null) : null,
    auction && !auctionOpen ? withdrawalForAuction(auction.id) : null,
  ]);
  const [watching, standing, card, firstBid] = viewer
    ? await Promise.all([
        isWatching(viewer.id, id),
        auction ? bidStanding(auction.id, viewer.id) : Promise.resolve(null),
        defaultCard(viewer.id),
        hasEverBid(viewer.id).then((any) => !any),
      ])
    : [false, null, null, true];

  const selling =
    auction && viewer && viewer.id === listing.sellerId
      ? await sellingSummary(auction.id, viewer.id)
      : null;

  // People are counting on it (a bid, or an "I want it" tap): leaving is a withdrawal.
  const withdrawable =
    listing.status === "live" &&
    auction?.status === "open" &&
    auction.endsAt > now &&
    (auction.bidCount > 0 || (want?.count ?? 0) > 0);

  const back = route.path;
  const bidViewer = !viewer
    ? ({ kind: "signed-out", href: withNext("/sign-in", back) } as const)
    : !viewer.phoneVerified
      ? ({ kind: "needs-phone", href: withNext("/verify-phone", back) } as const)
      : ({ kind: "member", card, firstBid } as const);

  const location2 = [
    miles !== null ? formatMiles(miles) : null,
    place?.area?.name ?? place?.placeName ?? place?.metro?.shortName,
    listing.condition ? conditionLabel(listing.condition) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const questionsOpen = listing.status === "live" && (!auction || auctionOpen);

  const shareable =
    listing.status === "live" || listing.status === "sold" || listing.status === "ended";

  return (
    <article className="flex flex-col gap-3.5">
      {shown.length > 0 ? (
        <PhotoGallery
          title={title}
          backHref="/"
          photos={shown.map((p) => ({
            id: p.id,
            url: listingPhotoUrl(p.storageKey, "full"),
            width: p.width,
            height: p.height,
          }))}
          topRight={
            <div className="flex gap-2">
              {shareable ? <ShareButton listingId={id} title={title} /> : null}
              {own ? null : <WatchButton listingId={id} watching={watching} />}
            </div>
          }
        />
      ) : null}

      {query.posted ? (
        <FormMessage tone="success" className="rounded-xl bg-white px-4 py-3 text-base">
          {listing.status === "live"
            ? schedule?.status === "open"
              ? "Posted! It's live now."
              : `Saved! It goes live on ${schedule?.shortName ?? "your city"}'s first Closing Night.`
            : "Thanks! A person will check this listing before it goes live."}
        </FormMessage>
      ) : null}
      {query.relisted ? (
        <FormMessage tone="success" className="rounded-xl bg-white px-4 py-3 text-base">
          Relisted! It&apos;s in the next Closing Night as a Second Chance.
        </FormMessage>
      ) : null}
      {query.withdrawn ? (
        <FormMessage tone="success" className="rounded-xl bg-white px-4 py-3 text-base">
          Withdrawn. We&apos;re telling everyone who bid or was watching.
        </FormMessage>
      ) : null}
      {query.saved ? (
        <FormMessage tone="success" className="rounded-xl bg-white px-4 py-3 text-base">
          Changes saved.
        </FormMessage>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {closingDay ? (
          <span className="rounded-md bg-brand-mustard px-2 py-0.75 text-[11px] font-bold tracking-wide text-brand-navy">
            {closingDay === localDate(now, timeZone)
              ? "CLOSING TONIGHT"
              : `CLOSING ${weekdayName(closingDay).toUpperCase()}`}
          </span>
        ) : null}
        {listing.category ? (
          <span className="rounded-md border-[1.5px] border-brand-navy px-2 py-0.5 text-[11px] font-bold tracking-wide text-brand-navy">
            {categoryLabel(listing.category).toUpperCase()}
          </span>
        ) : null}
      </div>

      <div>
        <ListingBadges
          isFree={listing.isFree}
          isLot={listing.isLot}
          lotItemCount={listing.lotItemCount}
          secondChance={listing.secondChance && auctionOpen}
        />
        <h1 className="mt-1 font-display text-[25px] leading-tight font-extrabold text-brand-navy">
          {title}
        </h1>
        {location2 ? <div className="mt-1 text-sm text-brand-ink-muted">{location2}</div> : null}
      </div>

      {withdrawal ? (
        <div className="rounded-xl bg-white px-4 py-3.5" data-testid="withdrawn">
          <div className="text-[13px] text-brand-ink-muted">Auction closed</div>
          <div className="font-display text-[28px] leading-tight font-extrabold text-brand-navy">
            Withdrawn by the seller
          </div>
          <div className="text-[13px] text-brand-ink-muted">
            {withdrawReasonLabel(withdrawal.reason)}. Nobody is charged for it.
          </div>
          {withdrawal.note ? (
            <p className="mt-1 text-[15px] text-brand-navy">{withdrawal.note}</p>
          ) : null}
        </div>
      ) : auction && !auctionOpen ? (
        <ClosedAuction outcome={outcome} bidCount={auction.bidCount} isOwner={Boolean(own)} />
      ) : auction ? (
        <AuctionPanel
          key={auction.id}
          listingId={id}
          title={title}
          coverUrl={
            shown[0] ? listingPhotoUrl(shown[0].storageKey, "thumb", { square: true }) : null
          }
          initial={{
            auctionId: auction.id,
            currentPriceCents: auction.currentPriceCents,
            bidCount: auction.bidCount,
            endsAt: auction.endsAt.toISOString(),
            extended: false,
          }}
          scheduledEndsAt={auction.scheduledEndsAt.toISOString()}
          endsAtLabel={endsAtLabel(auction.endsAt, timeZone)}
          initialCountdown={(() => {
            const c = countdown({
              now,
              endsAt: auction.endsAt,
              timeZone,
              bidCount: auction.bidCount,
              currentPriceCents: auction.currentPriceCents,
              relists,
            });
            return c.text.startsWith("Ends ") ? daysHoursLeft(now, auction.endsAt) : c.text;
          })()}
          timeZone={timeZone}
          isFree={auction.isFree}
          startPriceCents={auction.startPriceCents}
          relists={relists}
          open={auctionOpen}
          isOwner={Boolean(own)}
          viewer={bidViewer}
          initialStanding={standing}
          turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || null}
        />
      ) : (
        <div className="rounded-xl bg-white px-4 py-3.5">
          <div className="text-[13px] text-brand-ink-muted">Starting bid</div>
          <div className="font-display text-[34px] leading-[1.05] font-extrabold text-brand-navy">
            {listing.isFree ? "Free" : formatCents(listing.startPriceCents)}
          </div>
          {schedule && schedule.status !== "open" ? (
            <div className="text-[13px] text-brand-ink-muted">
              Waiting for {schedule.shortName} to open
            </div>
          ) : null}
        </div>
      )}

      {auction && want && !own ? (
        <WantButton
          listingId={id}
          auctionId={auction.id}
          initialWanted={want.wanted}
          initialCount={want.count}
        />
      ) : null}

      {/* The questions themselves sit below the details: this makes them findable from the top. */}
      {questionsOpen && !own ? (
        <a
          href="#questions"
          className={buttonVariants({ variant: "outline", className: "min-h-11 bg-white" })}
        >
          <MessageCircle aria-hidden="true" />
          Ask the seller
        </a>
      ) : null}

      {own ? (
        <section aria-labelledby="yours" className="flex flex-col gap-3 rounded-xl bg-white p-4">
          <h2 id="yours" className="text-sm font-bold text-brand-navy">
            Your listing ·{" "}
            {withdrawal && listing.status === "ended" ? "Withdrawn" : STATUS_TEXT[listing.status]}
          </h2>
          {selling && auction ? (
            <SellingSummary
              summary={selling}
              currentPriceCents={auction.currentPriceCents}
              bidCount={auction.bidCount}
              unanswered={questions.waiting.length}
              timeZone={timeZone}
            />
          ) : null}
          {listing.status === "awaiting_approval" && viewer?.id === listing.sellerId ? (
            <div className="flex flex-col gap-2" data-testid="approve-listing">
              <p className="text-[15px] text-brand-navy">
                We put this together for you. Check the photos, details, price and pickup times
                (edit anything), then approve it to go live.
              </p>
              <div className="flex flex-wrap gap-2">
                <form action={approveListingForMe}>
                  <input type="hidden" name="listingId" value={id} />
                  <SubmitButton pendingLabel="Approving…">Approve and go live</SubmitButton>
                </form>
                <form action={declineListingForMe}>
                  <input type="hidden" name="listingId" value={id} />
                  <SubmitButton pendingLabel="Saving…" variant="outline" className="bg-white">
                    No thanks
                  </SubmitButton>
                </form>
              </div>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {permissions.editEverything && !permissions.relist ? (
              <Link
                href={listing.status === "draft" ? `/sell/${id}` : `/sell/${id}/review`}
                className={buttonVariants({ variant: "outline", className: "bg-white" })}
              >
                {listing.status === "draft" ? "Finish your listing" : "Edit listing"}
              </Link>
            ) : null}
            {permissions.cancel && !withdrawable ? (
              <form action={cancelListing}>
                <input type="hidden" name="listingId" value={id} />
                <SubmitButton pendingLabel="Cancelling…" variant="outline" className="bg-white">
                  Cancel listing
                </SubmitButton>
              </form>
            ) : null}
          </div>
          {permissions.relist ? (
            <UnsoldChoices
              listingId={id}
              askedToDecide={listing.needsDecision}
              withdrawn={Boolean(withdrawal)}
            />
          ) : null}
          {permissions.addPhotos && !permissions.editEverything ? (
            <AddPhotos listingId={id} photos={shown.map(photoView)} max={maxPhotos(listing)} />
          ) : null}
          {permissions.addNotes ? <SellerNoteForm listingId={id} /> : null}
          {withdrawable && viewer?.id === listing.sellerId ? <WithdrawForm listingId={id} /> : null}
          {proof.length > 0 ? (
            <p className="text-sm text-brand-ink-muted">
              {proof.length} authenticity photo{proof.length > 1 ? "s" : ""} on file.
            </p>
          ) : null}
        </section>
      ) : null}

      {listing.whyItsHere ? (
        <section aria-labelledby="why" className="rounded-xl bg-white px-4 py-3.5">
          <h2 id="why" className="mb-1.5 font-display text-[15px] font-extrabold text-brand-navy">
            Why it&apos;s here
          </h2>
          <p className="text-[15px] leading-relaxed text-brand-navy">{listing.whyItsHere}</p>
        </section>
      ) : null}

      {listing.description ? (
        <section aria-labelledby="details" className="rounded-xl bg-white px-4 py-3.5">
          <h2
            id="details"
            className="mb-1.5 font-display text-[15px] font-extrabold text-brand-navy"
          >
            Details
          </h2>
          <p className="text-[15px] leading-relaxed whitespace-pre-line text-brand-navy">
            {listing.description}
          </p>
        </section>
      ) : null}
      {listing.isLot && listing.lotContents ? (
        <section aria-labelledby="included" className="rounded-xl bg-white px-4 py-3.5">
          <h2
            id="included"
            className="mb-1.5 font-display text-[15px] font-extrabold text-brand-navy"
          >
            What&apos;s included
          </h2>
          <p className="text-[15px] leading-relaxed whitespace-pre-line text-brand-navy">
            {listing.lotContents}
          </p>
        </section>
      ) : null}
      {listing.sellerNotes.length > 0 ? (
        <section aria-labelledby="notes" className="rounded-xl bg-white px-4 py-3.5">
          <h2 id="notes" className="mb-1.5 font-display text-[15px] font-extrabold text-brand-navy">
            Notes from the seller
          </h2>
          <ul className="flex flex-col gap-1 text-[15px] leading-relaxed text-brand-navy">
            {listing.sellerNotes.map((n) => (
              <li key={n.addedAt}>{n.text}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {listing.status === "live" || listing.status === "sold" || listing.status === "ended" ? (
        <Questions
          listingId={id}
          answered={questions.answered}
          waiting={questions.waiting}
          open={questionsOpen}
          viewer={
            own
              ? { kind: "seller" }
              : viewer
                ? { kind: "member" }
                : { kind: "signed-out", signInHref: withNext("/sign-in", back) }
          }
        />
      ) : null}

      <div className="flex items-center gap-3">
        <Avatar displayName={seller.displayName} size="md" className="size-11 text-base" />
        <div className="flex-1">
          <div className="text-[15px] font-bold text-brand-navy">
            {seller.displayName ?? "A neighbor"}
          </div>
          <div className="text-[13px] text-brand-ink-muted" data-testid="seller-reputation">
            {reputationLabel(reputation)}
            {listing.pickupWindows.length > 0 && schedule
              ? ` · pickup ${listing.pickupWindows
                  .map(
                    (w) =>
                      `${pickupDayLabel(schedule.closingWeekday, w.dayOffset)} ${blockLabel(w.block)}`,
                  )
                  .join(", ")}`
              : " · pickup after Closing Night"}
          </div>
        </div>
        {seller.phoneVerified ? (
          <ShieldCheck aria-label="Phone verified" className="size-5.5 text-brand-avocado" />
        ) : null}
      </div>

      {listing.sizeHint ? (
        <p className="text-[13px] text-brand-ink-muted">
          Size: {SIZE_HINTS.find((s) => s.slug === listing.sizeHint)?.label}
        </p>
      ) : null}
      {own ? null : (
        <p className="text-[13px] text-brand-ink-muted">
          Payment protection: you&apos;re charged only if you win, and the seller is paid after you
          pick it up. Exact address shared after payment.
        </p>
      )}
      {viewer && !own ? <ReportListing listingId={id} reasons={REPORT_REASONS} /> : null}
      {viewer?.isAdmin ? <AdminListingTools listingId={id} status={listing.status} /> : null}
      {own ? <OwnListingTabBar /> : null}
    </article>
  );
}

/** Admins only: take a listing down, or feature it as Weird of the Week. */
function AdminListingTools({ listingId, status }: { listingId: string; status: string }) {
  return (
    <section
      aria-labelledby="admin-tools"
      className="flex flex-col gap-3 rounded-xl border-2 border-dashed border-brand-navy/40 bg-white p-4"
    >
      <h2 id="admin-tools" className="text-sm font-bold text-brand-navy">
        Admin · {STATUS_TEXT[status] ?? status}
      </h2>
      <div className="flex flex-wrap items-start gap-2">
        {status === "live" ? (
          <form action={pickWeirdAction}>
            <input type="hidden" name="listingId" value={listingId} />
            <SubmitButton pendingLabel="Saving…" variant="outline" className="bg-white">
              Feature as Weird of the Week
            </SubmitButton>
          </form>
        ) : null}
        {status !== "removed" ? (
          <form action={removeListingAction} className="flex flex-wrap gap-2">
            <input type="hidden" name="listingId" value={listingId} />
            <label className="sr-only" htmlFor="admin-remove-reason">
              Why remove it
            </label>
            <input
              id="admin-remove-reason"
              name="reason"
              placeholder="Why (for the record)"
              className="h-11 rounded-lg border border-brand-line-strong px-3 text-sm"
            />
            <SubmitButton pendingLabel="Removing…">Remove listing</SubmitButton>
          </form>
        ) : null}
      </div>
    </section>
  );
}

/**
 * An item that ended unsold. After two unsold runs the seller is asked: make it free, bundle it
 * into a lot, or end it (SPEC "When nothing sells"); otherwise they can relist it anytime.
 */
function UnsoldChoices({
  listingId,
  askedToDecide,
  withdrawn,
}: {
  listingId: string;
  askedToDecide: boolean;
  withdrawn: boolean;
}) {
  const outline = buttonVariants({ variant: "outline", className: "bg-white" });
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[15px] text-brand-navy">
        {askedToDecide
          ? "Two Closing Nights and no takers. What would you like to do?"
          : withdrawn
            ? "You withdrew it. If it's available again, relist it for a later Closing Night."
            : "It didn't sell this time. Relisting is always free."}
      </p>
      <div className="flex flex-wrap gap-2">
        {askedToDecide ? (
          <>
            <form action={relistNow}>
              <input type="hidden" name="listingId" value={listingId} />
              <input type="hidden" name="free" value="1" />
              <SubmitButton pendingLabel="Relisting…">Make it free</SubmitButton>
            </form>
            <Link href={`/sell/${listingId}/review?bundle=1`} className={outline}>
              Bundle it into a lot
            </Link>
            <form action={endListing}>
              <input type="hidden" name="listingId" value={listingId} />
              <SubmitButton pendingLabel="Ending…" variant="outline" className="bg-white">
                End it
              </SubmitButton>
            </form>
          </>
        ) : (
          <>
            <form action={relistNow}>
              <input type="hidden" name="listingId" value={listingId} />
              <SubmitButton pendingLabel="Relisting…">Relist it</SubmitButton>
            </form>
            <Link href={`/sell/${listingId}/review`} className={outline}>
              Edit and relist
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
