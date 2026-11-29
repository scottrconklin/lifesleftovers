import { ListingCard } from "@/components/listings/ListingCard";
import type { StripListing } from "@/server/listings/landing";

const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] md:gap-4.5";

/** "Live in Houston right now" (or "in other places" when they're from more than one metro). */
export function elsewhereHeading(listings: StripListing[]): string {
  const places = [...new Set(listings.map((l) => l.metroShortName).filter(Boolean))];
  return places.length === 1 ? `Live in ${places[0]} right now` : "Live in other places right now";
}

/**
 * Real auctions from somewhere other than where the visitor is, always labeled as such, so
 * nobody mistakes them for local ones. Cards carry no distance.
 */
export function ElsewhereStrip({
  listings,
  headingLevel = "h2",
  note,
}: {
  listings: StripListing[];
  headingLevel?: "h2" | "h3";
  note?: string;
}) {
  if (listings.length === 0) return null;
  const Heading = headingLevel;
  const now = new Date();
  return (
    <section aria-label={elsewhereHeading(listings)} className="flex flex-col gap-3">
      <div>
        <Heading className="font-display text-xl font-extrabold text-brand-navy md:text-2xl">
          {elsewhereHeading(listings)}
        </Heading>
        {note ? <p className="mt-1 text-[15px] text-brand-ink-muted">{note}</p> : null}
      </div>
      <ul className={GRID}>
        {listings.map((l) => (
          <ListingCard key={l.id} listing={{ ...l, miles: null }} now={now} headingLevel="h3" />
        ))}
      </ul>
    </section>
  );
}
