import { Check } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ListingCard, ListingCardSkeleton } from "@/components/listings/ListingCard";
import { localParts } from "@/lib/time";
import { getViewerLocation } from "@/server/geo/viewer-location";
import { listingPhotoUrl } from "@/server/images/photo-urls";
import { liveStrip, weirdOfTheWeek } from "@/server/listings/landing";
import { NeighborhoodIllustration } from "./NeighborhoodIllustration";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const SELL_STEPS = [
  ["Snap it.", "We fill in the title and details from your photos."],
  ["Start it at $1,", "or set your own price for nicer things."],
  ["Hand it off after Sunday.", "The buyer has already paid."],
] as const;

const BUY_STEPS = [
  ["Browse near you.", "Everything is a short drive away."],
  ["Bid what it's worth to you.", "Charged only if you win."],
  ["Pick it up nearby.", "Inspect it first; the seller is paid after."],
] as const;

const PROMISES = [
  "Free to list and free to sell",
  "No haggling, no ghosting",
  "No strangers with cash",
  "No shipping, ever",
];

const FAQ = [
  [
    "How does pickup work?",
    "After Closing Night you pick a time the seller offered. The exact address is shared once you've paid.",
  ],
  [
    "What if it isn't as described?",
    "Don't confirm pickup. Report it and you're refunded before the seller is paid.",
  ],
  [
    "What can't I sell?",
    "Weapons, drugs, alcohol, recalled items, counterfeits, live animals and hazardous materials.",
  ],
] as const;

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
        <div className="mt-4 flex flex-col gap-2">
          {FAQ.map(([q, a]) => (
            <details
              key={q}
              className="rounded-xl bg-white px-4 [&_summary::-webkit-details-marker]:hidden"
            >
              <summary className="flex min-h-12 cursor-pointer list-none items-center font-bold text-brand-navy">
                {q}
              </summary>
              <p className="pb-4 text-[15px] text-brand-navy">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className="border-t border-brand-line bg-white">
        <div className="mx-auto flex w-full max-w-304 flex-wrap items-center gap-x-6 gap-y-2 px-4 py-5 text-sm text-brand-ink-muted md:px-8">
          <span>Life&apos;s Leftovers · Houston, TX</span>
          <Link
            href="#how"
            className="inline-flex min-h-11 items-center font-semibold text-brand-navy"
          >
            How it works
          </Link>
          <Link
            href="/location"
            className="inline-flex min-h-11 items-center font-semibold text-brand-navy"
          >
            Open your city
          </Link>
          <Link
            href="/terms"
            className="inline-flex min-h-11 items-center font-semibold text-brand-navy"
          >
            Terms
          </Link>
          <Link
            href="/privacy"
            className="inline-flex min-h-11 items-center font-semibold text-brand-navy"
          >
            Privacy
          </Link>
          <Link
            href="/banned-items"
            className="inline-flex min-h-11 items-center font-semibold text-brand-navy"
          >
            What you can&apos;t sell
          </Link>
        </div>
      </footer>
    </main>
  );
}

function Steps({
  title,
  steps,
  tone,
}: {
  title: string;
  steps: ReadonlyArray<readonly [string, string]>;
  tone: "mustard" | "navy";
}) {
  return (
    <div className="min-w-0 flex-[1_1_420px]">
      <h2 className="mb-3.5 font-display text-2xl font-extrabold text-brand-navy md:text-[26px]">
        {title}
      </h2>
      <ol className="flex flex-col gap-2.5">
        {steps.map(([lead, rest], i) => (
          <li key={lead} className="flex items-start gap-3.5 rounded-xl bg-white px-4.5 py-4">
            <span
              aria-hidden="true"
              className={`flex size-8.5 shrink-0 items-center justify-center rounded-full font-extrabold ${tone === "mustard" ? "bg-brand-mustard text-brand-navy" : "bg-brand-navy text-white"}`}
            >
              {i + 1}
            </span>
            <span className="text-base leading-snug text-brand-navy">
              <strong>{lead}</strong> {rest}
            </span>
          </li>
        ))}
      </ol>
    </div>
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
async function LiveStrip() {
  const location = await getViewerLocation();
  const { listings, total } = await liveStrip(location);
  if (listings.length === 0) return null;
  const first = listings[0]!;
  const day = first.endsAt ? WEEKDAYS[localParts(first.endsAt, first.timeZone).weekday] : "soon";
  const now = new Date();
  return (
    <>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
        <h2
          id="ending"
          className="font-display text-2xl font-extrabold text-brand-navy md:text-[28px]"
        >
          Ending {day} {location ? "near you" : "around town"}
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
            href={`/listings/${pick.id}`}
            className="mt-4 inline-flex h-11 items-center rounded-xl border-[1.5px] border-brand-navy px-4.5 font-bold text-brand-navy"
          >
            See the auction
          </Link>
        </div>
      </div>
    </section>
  );
}
