import "server-only";
import { marketplaceConfig } from "@/config/marketplace";
import { getSql } from "@/db/client";
import { METERS_PER_MILE } from "@/db/geography";
import { titleSlug } from "@/lib/listing-path";
import type { MetroStatus } from "@/db/schema";
import { DEFAULT_SCHEDULE } from "./starter-metros";

/**
 * Location lookups. Everything is zip-centroid based: nobody's real position is stored or shown.
 */

export type MetroSummary = {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  status: MetroStatus;
  timeZone: string;
  listingsToOpen: number;
};

export type ZipPlace = {
  zip: string;
  /** The zip's town ("Los Angeles"), for labels where no area is set up. */
  placeName: string | null;
  metro: MetroSummary | null;
  area: { id: string; slug: string; name: string } | null;
};

type PlaceRow = {
  zip: string;
  place_name: string | null;
  metro_id: string | null;
  metro_slug: string | null;
  metro_name: string | null;
  metro_short_name: string | null;
  metro_status: MetroStatus | null;
  metro_time_zone: string | null;
  metro_listings_to_open: number | null;
  area_id: string | null;
  area_slug: string | null;
  area_name: string | null;
};

function toPlace(row: PlaceRow): ZipPlace {
  return {
    zip: row.zip,
    placeName: row.place_name,
    metro: row.metro_id
      ? {
          id: row.metro_id,
          slug: row.metro_slug!,
          name: row.metro_name!,
          shortName: row.metro_short_name!,
          status: row.metro_status!,
          timeZone: row.metro_time_zone!,
          listingsToOpen: row.metro_listings_to_open!,
        }
      : null,
    area: row.area_id ? { id: row.area_id, slug: row.area_slug!, name: row.area_name! } : null,
  };
}

/** Columns for a zip joined to its metro (m) and area (a). A constant: no user input. */
const placeColumns = `z.zip, z.place_name, m.id as metro_id, m.slug as metro_slug, m.name as metro_name,
  m.short_name as metro_short_name, m.status as metro_status, m.time_zone as metro_time_zone,
  m.listings_to_open as metro_listings_to_open,
  a.id as area_id, a.slug as area_slug, a.name as area_name`;

/**
 * A US zip with its metro and area, or null if it isn't a real zip (ZCTA). A zip outside every
 * metro gets one made for it first, so anywhere can browse and sell (no waitlists).
 */
export async function findZip(zip: string): Promise<ZipPlace | null> {
  if (!/^\d{5}$/.test(zip)) return null;
  const sql = getSql();
  const lookup = () => sql<PlaceRow[]>`
    select ${sql.unsafe(placeColumns)}
    from public.zip_codes z
    left join public.metros m on m.id = z.metro_id
    left join public.areas a on a.id = z.area_id
    where z.zip = ${zip}`;
  const [row] = await lookup();
  if (!row) return null;
  if (row.metro_id) return toPlace(row);
  await ensureMetroForZip(zip);
  const [made] = await lookup();
  return made ? toPlace(made) : null;
}

/**
 * Give a zip outside every metro a metro of its own: named for its town ("Los Angeles, CA"),
 * centered on it, in its own time zone, open, with the default Closing Night, and covering the
 * metro-less zips nearby. Serialized, so two first visits from neighboring zips make one metro.
 */
export async function ensureMetroForZip(zip: string): Promise<void> {
  const radius = marketplaceConfig.metros.automaticServiceRadiusMiles;
  await getSql().begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext('automatic-metro'))`;
    const [z] = await tx<
      {
        metro_id: string | null;
        place_name: string | null;
        state: string | null;
        time_zone: string | null;
      }[]
    >`select metro_id, place_name, state, time_zone from public.zip_codes where zip = ${zip}`;
    if (!z || z.metro_id) return;
    const shortName = z.place_name ?? zip;
    const name = z.place_name && z.state ? `${z.place_name}, ${z.state}` : `Around ${zip}`;
    const base = titleSlug(name) || `zip-${zip}`;
    const [taken] = await tx<{ taken: boolean }[]>`
      select exists(select 1 from public.metros where slug = ${base}) as taken`;
    const [metro] = await tx<{ id: string }[]>`
      insert into public.metros (slug, name, short_name, status, center, service_radius_miles,
        time_zone, closing_weekday, closing_starts_at, closing_ends_at, closing_slot_seconds,
        listings_to_open, created_automatically)
      select ${taken?.taken ? `${base}-${zip}` : base}, ${name}, ${shortName}, 'open', z.location,
        ${radius}, ${z.time_zone ?? DEFAULT_SCHEDULE.timeZone}, ${DEFAULT_SCHEDULE.closingWeekday},
        ${DEFAULT_SCHEDULE.closingStartsAt}, ${DEFAULT_SCHEDULE.closingEndsAt},
        ${DEFAULT_SCHEDULE.closingSlotSeconds}, 0, true
      from public.zip_codes z where z.zip = ${zip}
      returning id`;
    await tx`
      update public.zip_codes z set metro_id = ${metro!.id}
      from public.metros m
      where m.id = ${metro!.id} and z.metro_id is null
        and extensions.st_dwithin(z.location, m.center, ${radius * METERS_PER_MILE}::float8)`;
  });
}

export async function zipExists(zip: string): Promise<boolean> {
  if (!/^\d{5}$/.test(zip)) return false;
  const [row] = await getSql()<{ found: boolean }[]>`
    select exists(select 1 from public.zip_codes where zip = ${zip}) as found`;
  return row?.found ?? false;
}

/**
 * "Use my location": the nearest zip centroid to a point, if one is close enough. The point is
 * used for this one query and never stored or logged.
 */
export async function nearestZip(lat: number, lng: number): Promise<ZipPlace | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return null;
  }
  const sql = getSql();
  const maxMeters = marketplaceConfig.radius.nearestZipMaxMiles * METERS_PER_MILE;
  const [row] = await sql<PlaceRow[]>`
    with here as (
      select extensions.st_setsrid(extensions.st_makepoint(${lng}::float8, ${lat}::float8), 4326)::extensions.geography as g
    )
    select ${sql.unsafe(placeColumns)}
    from here, public.zip_codes z
    left join public.metros m on m.id = z.metro_id
    left join public.areas a on a.id = z.area_id
    where extensions.st_dwithin(z.location, here.g, ${maxMeters}::float8)
    order by z.location operator(extensions.<->) here.g
    limit 1`;
  return row ? toPlace(row) : null;
}

/** Centroid-to-centroid distance between two zips, in miles (unrounded), or null. */
export async function milesBetweenZips(a: string, b: string): Promise<number | null> {
  const [row] = await getSql()<{ miles: number }[]>`
    select extensions.st_distance(za.location, zb.location) / ${METERS_PER_MILE}::float8 as miles
    from public.zip_codes za, public.zip_codes zb
    where za.zip = ${a} and zb.zip = ${b}`;
  return row ? Number(row.miles) : null;
}

/**
 * Distances (miles) from one zip to each zip in a list, limited to `maxMiles`. The radius search
 * feeds listing pickup zips through this; results go to chooseRadius().
 */
export async function milesFromZip(
  origin: string,
  zips: readonly string[],
  maxMiles: number = marketplaceConfig.radius.maxMiles,
): Promise<number[]> {
  if (zips.length === 0) return [];
  const rows = await getSql()<{ miles: number }[]>`
    select extensions.st_distance(z.location, o.location) / ${METERS_PER_MILE}::float8 as miles
    from public.zip_codes o
    join unnest(${zips as string[]}::text[]) as item(zip) on true
    join public.zip_codes z on z.zip = item.zip
    where o.zip = ${origin}
      and extensions.st_dwithin(z.location, o.location, ${maxMiles * METERS_PER_MILE}::float8)`;
  return rows.map((r) => Number(r.miles));
}

export async function findMetroBySlug(slug: string): Promise<MetroSummary | null> {
  const [row] = await getSql()<
    Array<
      Omit<MetroSummary, "shortName" | "timeZone" | "listingsToOpen"> & {
        short_name: string;
        time_zone: string;
        listings_to_open: number;
      }
    >
  >`
    select id, slug, name, short_name, status, time_zone, listings_to_open
    from public.metros where slug = ${slug}`;
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    shortName: row.short_name,
    status: row.status,
    timeZone: row.time_zone,
    listingsToOpen: row.listings_to_open,
  };
}

/** "37 neighbors waiting". */
