import { marketplaceConfig } from "@/config/marketplace";
import { CATEGORY_SLUGS, categoryLabel, type CategorySlug } from "@/lib/listing-options";

/**
 * The wall's filters, search and sort, with no database (mockups Main.dc.html and
 * DesktopWall.dc.html). Everything lives in the URL (?show=nice&cat=furniture&sort=closest&q=lamp),
 * so a filtered wall can be shared and works without JavaScript.
 */

export const WALL_SHOWS = [
  { slug: "all", label: "All" },
  { slug: "nice", label: "Nice Finds" },
  { slug: "free", label: "Free" },
  { slug: "lots", label: "Lots" },
  { slug: "second", label: "Second Chance" },
] as const;
export type WallShow = (typeof WALL_SHOWS)[number]["slug"];

export const WALL_SORTS = [
  { slug: "ending", label: "Ending soonest" },
  { slug: "closest", label: "Closest" },
  { slug: "bids", label: "Most bids" },
] as const;
export type WallSort = (typeof WALL_SORTS)[number]["slug"];

export type WallQuery = {
  show: WallShow;
  categories: CategorySlug[];
  sort: WallSort;
  /** Search words, trimmed; "" for none. */
  q: string;
};

type Params = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const all = (v: string | string[] | undefined) =>
  v === undefined ? [] : Array.isArray(v) ? v : [v];

/** Read the URL's query, ignoring anything unknown. */
export function parseWallQuery(params: Params): WallQuery {
  const show = WALL_SHOWS.find((s) => s.slug === first(params.show))?.slug ?? "all";
  const sort = WALL_SORTS.find((s) => s.slug === first(params.sort))?.slug ?? "ending";
  const categories = [
    ...new Set(
      all(params.cat).filter((c): c is CategorySlug =>
        (CATEGORY_SLUGS as readonly string[]).includes(c),
      ),
    ),
  ];
  const q = (first(params.q) ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  return { show, categories, sort, q };
}

/** The query as a URL search string ("" when it's all defaults), with `change` applied. */
export function wallHref(path: string, query: WallQuery, change: Partial<WallQuery> = {}): string {
  const next = { ...query, ...change };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.show !== "all") params.set("show", next.show);
  for (const c of next.categories) params.append("cat", c);
  if (next.sort !== "ending") params.set("sort", next.sort);
  const s = params.toString();
  return s ? `${path}?${s}` : path;
}

export function hasFilters(query: WallQuery): boolean {
  return query.show !== "all" || query.categories.length > 0 || query.q !== "";
}

/** Nice Finds: the seller set a real starting price (Decisions log, Nov 27). */
export function isNiceFind(listing: { isFree: boolean; startPriceCents: number }): boolean {
  return !listing.isFree && listing.startPriceCents >= marketplaceConfig.wall.niceFindMinStartCents;
}

export type WallListing = {
  title: string;
  category: string | null;
  isFree: boolean;
  isLot: boolean;
  secondChance: boolean;
  startPriceCents: number;
  miles: number;
  bidCount: number;
  endsAt: Date | null;
};

/** Every search word appears in the title or the category name. */
function matchesSearch(listing: WallListing, q: string): boolean {
  if (!q) return true;
  const haystack = `${listing.title} ${listing.category ? categoryLabel(listing.category) : ""}`
    .toLowerCase()
    .normalize("NFKD");
  return q
    .toLowerCase()
    .normalize("NFKD")
    .split(" ")
    .every((word) => haystack.includes(word));
}

export function matchesWall(listing: WallListing, query: WallQuery): boolean {
  if (query.categories.length > 0) {
    if (!listing.category || !(query.categories as string[]).includes(listing.category)) {
      return false;
    }
  }
  switch (query.show) {
    case "nice":
      if (!isNiceFind(listing)) return false;
      break;
    case "free":
      if (!listing.isFree) return false;
      break;
    case "lots":
      if (!listing.isLot) return false;
      break;
    case "second":
      if (!listing.secondChance) return false;
      break;
  }
  return matchesSearch(listing, query.q);
}

/** Sorted copy. Ties fall back to closest, then ending soonest. */
export function sortWall<T extends WallListing>(listings: readonly T[], sort: WallSort): T[] {
  const ends = (l: WallListing) => l.endsAt?.getTime() ?? Number.POSITIVE_INFINITY;
  const byEnding = (a: T, b: T) => ends(a) - ends(b);
  const byDistance = (a: T, b: T) => a.miles - b.miles;
  const compare = {
    ending: (a: T, b: T) => byEnding(a, b) || byDistance(a, b),
    closest: (a: T, b: T) => byDistance(a, b) || byEnding(a, b),
    bids: (a: T, b: T) => b.bidCount - a.bidCount || byEnding(a, b) || byDistance(a, b),
  }[sort];
  return [...listings].sort(compare);
}

export type CardBadge = { key: string; label: string };

/**
 * A card's badges, most useful first, at most two (SPEC "Badges"): Closing tonight, FREE,
 * LOT · 12 items, Nice Find, Second Chance.
 */
export function cardBadges(listing: {
  closingTonight: boolean;
  isFree: boolean;
  isLot: boolean;
  lotItemCount: number | null;
  niceFind: boolean;
  secondChance: boolean;
}): CardBadge[] {
  const badges: CardBadge[] = [];
  if (listing.closingTonight) badges.push({ key: "tonight", label: "CLOSING TONIGHT" });
  if (listing.isFree) badges.push({ key: "free", label: "FREE" });
  if (listing.isLot) {
    badges.push({
      key: "lot",
      label: listing.lotItemCount ? `LOT · ${listing.lotItemCount} items` : "LOT",
    });
  }
  if (listing.niceFind) badges.push({ key: "nice", label: "NICE FIND" });
  if (listing.secondChance) badges.push({ key: "second", label: "SECOND CHANCE" });
  return badges.slice(0, 2);
}
