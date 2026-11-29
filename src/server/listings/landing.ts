import "server-only";
import { marketplaceConfig } from "@/config/marketplace";
import { getSql } from "@/db/client";
import { sortWall } from "@/lib/wall";
import type { ViewerLocation } from "@/server/geo/viewer-location";
import { nearbyLiveListings, type NearbyListing } from "./repo";

/**
 * The landing page's real auctions (SPEC "Landing page"): the live strip and Weird of the Week.
 * Visitors who haven't shared a zip see the soonest-ending auctions in the first open metro.
 */

export type StripListing = Omit<NearbyListing, "miles"> & { miles: number | null };

type Row = {
  id: string;
  short_code: string | null;
  title: string;
  category: string | null;
  start_price_cents: number;
  is_free: boolean;
  is_lot: boolean;
  lot_item_count: number | null;
  second_chance: boolean;
  closing_night_date: string | null;
  area_name: string | null;
  cover_key: string | null;
  current_price_cents: number;
  bid_count: number;
  ends_at: Date;
  time_zone: string;
  why_its_here?: string | null;
};

const SELECT = `
  select l.id, l.short_code, l.title, l.category, l.start_price_cents, l.is_free, l.is_lot, l.lot_item_count,
    l.second_chance, l.closing_night_date::text as closing_night_date, ar.name as area_name,
    (select p.storage_key from public.listing_photos p
      where p.listing_id = l.id and p.kind = 'photo' order by p.position limit 1) as cover_key,
    au.current_price_cents, au.bid_count, au.ends_at, m.time_zone, l.why_its_here
  from public.listings l
  join public.metros m on m.id = l.metro_id and m.status = 'open'
  join public.auctions au on au.listing_id = l.id and au.status = 'open'
  join public.zip_codes z on z.zip = l.pickup_zip
  left join public.areas ar on ar.id = z.area_id
  where l.status = 'live'`;

function toStrip(r: Row): StripListing {
  return {
    id: r.id,
    shortCode: r.short_code,
    title: r.title,
    category: r.category,
    startPriceCents: r.start_price_cents,
    isFree: r.is_free,
    isLot: r.is_lot,
    lotItemCount: r.lot_item_count,
    secondChance: r.second_chance,
    closingNightDate: r.closing_night_date,
    areaName: r.area_name,
    miles: null,
    coverKey: r.cover_key,
    currentPriceCents: r.current_price_cents,
    bidCount: r.bid_count,
    endsAt: r.ends_at,
    timeZone: r.time_zone,
  };
}

/** Up to 8 soonest-ending auctions near the visitor (or anywhere open), and how many there are. */
export async function liveStrip(
  location: ViewerLocation | null,
): Promise<{ listings: StripListing[]; total: number }> {
  const limit = marketplaceConfig.wall.liveStripCount;
  const metro = location?.place.metro;
  if (location && metro?.status === "open") {
    const nearby = (await nearbyLiveListings(location.zip, metro.id)).filter(
      (l) => l.miles <= location.radiusMiles && l.endsAt,
    );
    if (nearby.length > 0) {
      return { listings: sortWall(nearby, "ending").slice(0, limit), total: nearby.length };
    }
  }
  const sql = getSql();
  const [rows, [count]] = await Promise.all([
    sql<Row[]>`${sql.unsafe(SELECT)} order by au.ends_at limit ${limit}`,
    sql<{ n: number }[]>`
      select count(*)::int as n from public.listings l
      join public.metros m on m.id = l.metro_id and m.status = 'open'
      join public.auctions au on au.listing_id = l.id and au.status = 'open'
      where l.status = 'live'`,
  ]);
  return { listings: rows.map(toStrip), total: count?.n ?? 0 };
}

export type WeirdPick = StripListing & { whyItsHere: string };

/**
 * Weird of the Week: the admin's latest pick while it's still up; otherwise the most-watched
 * live oddity (Collectibles & Kitsch, Free & Oddities) that has a "Why it's here" story.
 */
export async function weirdOfTheWeek(): Promise<WeirdPick | null> {
  const sql = getSql();
  // An admin's pick wins while its listing is still up (and has a story to quote).
  const [picked] = await sql<Row[]>`
    ${sql.unsafe(SELECT)}
      and coalesce(trim(l.why_its_here), '') <> ''
      and l.id = (select f.listing_id from public.featured_picks f
        where f.kind = 'weird' order by f.created_at desc limit 1)`;
  if (picked) return { ...toStrip(picked), whyItsHere: picked.why_its_here! };
  const [row] = await sql<Row[]>`
    ${sql.unsafe(SELECT)}
      and l.category in ('collectibles-kitsch', 'free-oddities')
      and coalesce(trim(l.why_its_here), '') <> ''
    order by (select count(*) from public.watches w where w.listing_id = l.id) desc,
      au.bid_count desc, l.posted_at desc
    limit 1`;
  return row ? { ...toStrip(row), whyItsHere: row.why_its_here! } : null;
}
