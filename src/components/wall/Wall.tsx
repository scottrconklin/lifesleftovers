import { SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/EmptyState";
import { ListingCard, ListingCardSkeleton } from "@/components/listings/ListingCard";
import { LocationPicker } from "@/components/location/LocationPicker";
import { RadiusNotice } from "@/components/location/RadiusNotice";
import { RadiusSlider } from "@/components/location/RadiusSlider";
import { NotOpenScreen } from "@/components/not-open/NotOpenScreen";
import { chooseRadius, radiusNotice } from "@/lib/radius";
import { localParts } from "@/lib/time";
import {
  hasFilters,
  matchesWall,
  parseWallQuery,
  sortWall,
  WALL_SHOWS,
  wallHref,
  type WallQuery,
} from "@/lib/wall";
import { nextClosingNight } from "@/server/auctions/closing-night-view";
import { getViewer } from "@/server/auth/session";
import { waitlistCount } from "@/server/geo/places";
import { getViewerLocation, type ViewerLocation } from "@/server/geo/viewer-location";
import { liveListingCount, nearbyLiveListings } from "@/server/listings/repo";
import { WallBanner } from "./WallBanner";
import { WallFilterPanel, WallSortSelect } from "./WallControls";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] md:gap-4.5";

/**
 * The wall (mockups Main.dc.html and DesktopWall.dc.html): the Closing Night banner, filters,
 * sort and the card grid, within the buyer's radius (auto-widened so it's never empty). `path`
 * is where filter links point: "/" for Home, "/browse" for Browse (which adds a search box on
 * phones).
 */
export function Wall({
  searchParams,
  path,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  path: "/" | "/browse";
}) {
  return (
    <main className="mx-auto flex w-full max-w-304 flex-1 flex-col gap-4 px-4 pt-3 pb-8 md:px-8 md:pt-6">
      <Suspense fallback={<WallSkeleton />}>
        <WallContent searchParams={searchParams} path={path} />
      </Suspense>
    </main>
  );
}

function WallSkeleton() {
  return (
    <>
      <div className="h-20 animate-pulse rounded-2xl bg-brand-sand motion-reduce:animate-none" />
      <ul className={GRID} aria-label="Loading auctions" data-testid="skeleton">
        {Array.from({ length: 8 }, (_, i) => (
          <ListingCardSkeleton key={i} />
        ))}
      </ul>
    </>
  );
}

async function WallContent({
  searchParams,
  path,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  path: "/" | "/browse";
}) {
  const query: WallQuery = parseWallQuery(await searchParams);
  const location = await getViewerLocation();
  if (!location) {
    return (
      <section className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-2xl border border-brand-line bg-white p-6">
        <h1 className="font-display text-xl font-extrabold text-brand-navy">
          Where should we look?
        </h1>
        <p className="text-brand-ink-muted">
          Share your zip once and we&apos;ll show what&apos;s ending near you.
        </p>
        <LocationPicker />
      </section>
    );
  }
  const metro = location.place.metro;
  if (!metro || metro.status !== "open") return <NotOpenHere location={location} />;

  const [nearby, night] = await Promise.all([
    nearbyLiveListings(location.zip, metro.id),
    nextClosingNight(metro.id),
  ]);
  const matching = nearby.filter((l) => matchesWall(l, query));
  const choice = chooseRadius(
    matching.map((l) => l.miles),
    location.radiusMiles,
  );
  const shown = sortWall(
    matching.filter((l) => l.miles <= choice.radiusMiles),
    query.sort,
  );
  const now = new Date();
  const day = night ? WEEKDAYS[localParts(night.startsAt, metro.timeZone).weekday] : null;
  const heading = query.q
    ? `Results for “${query.q}”`
    : day
      ? `Ending ${day} near you`
      : "Ending soon near you";
  const notice = radiusNotice(choice);
  const filtered = hasFilters(query);

  return (
    <>
      {night ? (
        <WallBanner
          night={night}
          timeZone={metro.timeZone}
          auctionCount={nearby.filter((l) => l.miles <= choice.radiusMiles).length}
          areaName={location.place.area?.name ?? null}
          now={now}
        />
      ) : null}

      {path === "/browse" ? (
        <form role="search" action="/browse" className="md:hidden">
          <label htmlFor="browse-search" className="sr-only">
            Search auctions
          </label>
          <input
            id="browse-search"
            name="q"
            type="search"
            defaultValue={query.q}
            placeholder="Search toolboxes, purses, tile…"
            className="h-11.5 w-full rounded-full border-[1.5px] border-brand-line-strong bg-white px-4 text-[15px] text-brand-navy"
          />
        </form>
      ) : null}

      {/* Phone: the Show chips, with the rest behind "Filters". */}
      <div className="flex flex-col gap-3 md:hidden">
        <nav aria-label="Show" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {WALL_SHOWS.map((s) => {
            const active = query.show === s.slug;
            return (
              <Link
                key={s.slug}
                href={wallHref(path, query, { show: s.slug })}
                scroll={false}
                aria-current={active ? "true" : undefined}
                className={`inline-flex h-11 shrink-0 items-center rounded-full border border-brand-navy px-3.5 text-sm font-bold whitespace-nowrap ${active ? "bg-brand-navy text-white" : "bg-white text-brand-navy"}`}
              >
                {s.label}
              </Link>
            );
          })}
        </nav>
        <details className="rounded-xl bg-white px-4 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-bold text-brand-navy">
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            Filters, distance and sort
            {query.categories.length > 0 ? ` (${query.categories.length})` : ""}
          </summary>
          <div className="flex flex-col gap-5 pt-2 pb-4">
            <RadiusSlider key={location.radiusMiles} radiusMiles={location.radiusMiles} />
            <WallSortSelect path={path} query={query} />
            <WallFilterPanel path={path} query={query} />
          </div>
        </details>
      </div>

      <div className="flex items-start gap-8">
        <aside aria-label="Filters" className="hidden w-60 shrink-0 flex-col gap-6 md:flex">
          <RadiusSlider key={location.radiusMiles} radiusMiles={location.radiusMiles} />
          <WallFilterPanel path={path} query={query} />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-display text-lg font-extrabold text-brand-navy md:text-2xl">
              {heading}
            </h1>
            <span className="hidden md:block">
              <WallSortSelect path={path} query={query} />
            </span>
          </div>
          {notice && shown.length > 0 ? <RadiusNotice notice={notice} /> : null}
          {shown.length > 0 ? (
            <ul aria-label="Auctions near you" className={GRID}>
              {shown.map((listing) => (
                <ListingCard key={listing.id} listing={listing} now={now} />
              ))}
            </ul>
          ) : filtered ? (
            <EmptyState
              title="Nothing matches that yet"
              action={{ href: path, label: "Clear filters" }}
            >
              Nothing within {choice.radiusMiles} miles fits these filters. Try fewer, or check back
              after more listings go up.
            </EmptyState>
          ) : (
            <EmptyState
              title="Nothing near you yet"
              action={{ href: "/sell", label: "Sell something" }}
            >
              No auctions within {choice.radiusMiles} miles right now. Be the first: listing is
              free.
            </EmptyState>
          )}
        </div>
      </div>
    </>
  );
}

async function NotOpenHere({ location }: { location: ViewerLocation }) {
  const metro = location.place.metro;
  const [viewer, waiting, listingCount] = await Promise.all([
    getViewer(),
    metro ? waitlistCount(metro.id) : Promise.resolve(0),
    metro ? liveListingCount(metro.id) : Promise.resolve(0),
  ]);
  return (
    <NotOpenScreen
      metro={metro}
      zip={location.zip}
      waitingCount={waiting}
      listingCount={listingCount}
      signedIn={Boolean(viewer)}
      turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || null}
    />
  );
}
