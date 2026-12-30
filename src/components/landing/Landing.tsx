import { Check } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ListingCard, ListingCardSkeleton } from "@/components/listings/ListingCard";
import { LocationMenu } from "@/components/location/LocationMenu";
import { SiteFooter } from "@/components/SiteFooter";
import { localParts } from "@/lib/time";
import { getViewerLocation } from "@/server/geo/viewer-location";
import { listingPhotoUrl } from "@/server/images/photo-urls";
import { liveStrip, weirdOfTheWeek } from "@/server/listings/landing";
import {
  BUY_STEPS,
  FAQ,
  FaqList,
  PROMISES,
  SELL_STEPS,
  Steps,
} from "@/components/how/HowItWorksParts";
import { ElsewhereStrip } from "./ElsewhereStrip";
import { NeighborhoodIllustration } from "./NeighborhoodIllustration";
import { listingPath } from "@/lib/listing-path";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] md:gap-4.5";

/**
 * The landing page for newcomers (SPEC "Landing page and home screen"; mockups Landing.dc.html
 * and DesktopLanding.dc.html): the pitch, a live strip of real auctions, how it works, the
 * promise, Weird of the Week and a short FAQ.
 */
export function Landing() {
  return (
    <main className="flex flex-1 flex-col">
      <section className="relative isolate w-full overflow-hidden">
        <NeighborhoodIllustration className="absolute inset-x-0 bottom-0 -z-10 mx-auto h-60 w-full max-w-[1467px] overflow-visible md:h-110" />
        <div className="mx-auto w-full max-w-304 px-4 pt-8 pb-36 md:px-8 md:pt-12 md:pb-60">
          <div className="max-w-160">
            <h1 className="font-display text-[38px] leading-[1.04] font-extrabold tracking-tight text-brand-navy md:text-[56px]">
              Life&apos;s leftovers, auctioned locally.
            </h1>
            <p className="mt-4 text-lg text-brand-navy md:text-[22px]">
              Too good to toss. Not worth shipping.
            </p>
            <p className="mt-2 text-[15px] text-brand-ink-muted md:text-[17px]">
              Auctions start at $1, end every Sunday night, and get picked up nearby. Free to sell.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/sell"
                className="inline-flex h-14 items-center justify-center rounded-xl bg-brand-tomato-strong px-7 text-lg font-bold text-white hover:bg-brand-tomato-deep"
              >
                Sell something
              </Link>
              <Link
                href="/browse"
                className="inline-flex h-14 items-center justify-center rounded-xl bg-brand-navy px-7 text-lg font-bold text-white hover:bg-brand-navy/90"
              >
                See what&apos;s ending near you
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="ending" className="mx-auto w-full max-w-304 px-4 pt-10 md:px-8">
        <Suspense fallback={<StripSkeleton />}>
          <LiveStrip />
        </Suspense>
      </section>

      <section
        id="how"
        aria-label="How it works"
        className="mx-auto flex w-full max-w-304 scroll-mt-4 flex-wrap gap-8 px-4 pt-14 md:px-8"
      >
        <Steps title="Selling takes a minute" steps={SELL_STEPS} tone="mustard" />
        <Steps title="Buying is the fun part" steps={BUY_STEPS} tone="navy" />
        <Link
          href="/how-it-works"
          className="inline-flex min-h-11 items-center font-semibold text-brand-navy underline underline-offset-4"
        >
          More on how it works
        </Link>
      </section>

      <section className="mx-auto w-full max-w-304 px-4 pt-14 md:px-8">
        <div className="rounded-2xl bg-brand-navy px-6 py-8 text-white md:px-10">
          <h2 className="font-display text-2xl font-extrabold md:text-[28px]">
            What Facebook Marketplace should have been.
          </h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {PROMISES.map((p) => (
              <li key={p} className="flex items-center gap-2.5 text-[17px]">
                <Check aria-hidden="true" className="size-5 shrink-0 text-brand-mustard" />
                {p}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Suspense fallback={null}>
        <WeirdOfTheWeek />
      </Suspense>

      <section aria-labelledby="faq" className="mx-auto w-full max-w-304 px-4 pt-14 pb-12 md:px-8">
        <h2 id="faq" className="font-display text-2xl font-extrabold text-brand-navy">
          Questions
        </h2>
        <FaqList items={FAQ} />
      </section>

      <SiteFooter />
    </main>
  );
}

function StripSkeleton() {
  return (
    <>
      <div className="mb-4 h-8 w-64 rounded bg-brand-sand" aria-hidden="true" />
      <ul className={GRID} aria-hidden="true" data-testid="skeleton">
        {Array.from({ length: 4 }, (_, i) => (
          <ListingCardSkeleton key={i} />
        ))}
      </ul>
    </>
  );
}

/** "Ending Sunday near you": real auctions with ticking countdowns. */
/**
 * Honest about place: auctions near you when there are some; with no zip yet, real auctions
 * labeled with where they are and a nudge to set a location; with a zip and nothing near it,
 * "nothing near you yet" and a reason to be the first.
 */
async function LiveStrip() {
  const location = await getViewerLocation();
  const { listings, total, scope } = await liveStrip(location);
  const now = new Date();

  if (scope === "near") {
    const first = listings[0]!;
    const day = first.endsAt ? WEEKDAYS[localParts(first.endsAt, first.timeZone).weekday] : "soon";
    return (
      <>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
          <h2
            id="ending"
            className="font-display text-2xl font-extrabold text-brand-navy md:text-[28px]"
          >
            Ending {day} near you
          </h2>
          <Link
            href="/browse"
            className="text-base font-bold text-brand-navy underline-offset-2 hover:underline"
          >
            See all {total} auctions
          </Link>
        </div>
        <ul className={GRID} aria-label="Auctions ending soon">
          {listings.map((l) => (
            <ListingCard key={l.id} listing={l} now={now} />
          ))}
        </ul>
      </>
    );
  }

  const placeName = location
    ? (location.place.area?.name ?? location.place.placeName ?? location.zip)
    : null;
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5 md:p-6">
        <div className="min-w-0 flex-[1_1_320px]">
          <h2
            id="ending"
            className="font-display text-2xl font-extrabold text-brand-navy md:text-[28px]"
          >
            {placeName ? `Nothing for sale near ${placeName} yet` : "What's for sale near you?"}
          </h2>
          <p className="mt-1.5 text-[16px] text-brand-ink-muted">
            {placeName
              ? "Be the first: listing is free, and it goes live right away. Your neighbors will find it."
              : "Tell us your zip code and we'll show auctions you can pick up nearby."}
          </p>
        </div>
        {placeName ? (
          <Link
            href="/sell"
            className="inline-flex h-12 items-center justify-center rounded-xl bg-brand-tomato-strong px-5 text-base font-bold text-white hover:bg-brand-tomato-deep"
          >
            Sell something
          </Link>
        ) : (
          <LocationMenu label="Set your location" current={null} variant="button" />
        )}
      </div>
      <ElsewhereStrip
        listings={listings}
        note={placeName ? "Not near you, but this is what it looks like." : undefined}
      />
    </div>
  );
}

async function WeirdOfTheWeek() {
  const pick = await weirdOfTheWeek();
  if (!pick) return null;
  return (
    <section className="mx-auto w-full max-w-304 px-4 pt-14 md:px-8" aria-labelledby="weird">
      <div className="flex flex-wrap items-center gap-6 rounded-2xl bg-white p-5 md:p-6">
        {pick.coverKey ? (
          // eslint-disable-next-line @next/next/no-img-element -- CDN-sized storage URLs
          <img
            src={listingPhotoUrl(pick.coverKey, "card", { square: true })}
            alt=""
            className="aspect-square w-full max-w-60 rounded-xl object-cover"
          />
        ) : null}
        <div className="min-w-0 flex-[1_1_280px]">
          <p className="text-[13px] font-bold tracking-wider text-brand-tomato-deep">
            WEIRD OF THE WEEK
          </p>
          <h2 id="weird" className="mt-1 font-display text-2xl font-extrabold text-brand-navy">
            {pick.title}
          </h2>
          <blockquote className="mt-2 text-lg text-brand-navy">“{pick.whyItsHere}”</blockquote>
          <Link
            href={listingPath(pick)}
            className="mt-4 inline-flex h-11 items-center rounded-xl border-[1.5px] border-brand-navy px-4.5 font-bold text-brand-navy"
          >
            See the auction
          </Link>
        </div>
      </div>
    </section>
  );
}
