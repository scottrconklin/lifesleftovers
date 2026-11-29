import "server-only";
import { randomBytes } from "node:crypto";
import { getSql } from "@/db/client";
import { listingPath, parseListingParam } from "@/lib/listing-path";
import { normalizeShortCode, shortCodeFrom } from "@/lib/short-code";

/**
 * Short share links on our own domain (SPEC "Share links that sell themselves"): `/a/7K3Q9`
 * redirects to the listing, keeping UTM tags, and the listing's share image does the selling.
 */

/** The listing's short code, made the first time it's needed. */
export async function shortCodeFor(listingId: string): Promise<string | null> {
  const sql = getSql();
  const [existing] = await sql<{ short_code: string | null }[]>`
    select short_code from public.listings where id = ${listingId}`;
  if (!existing) return null;
  if (existing.short_code) return existing.short_code;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = shortCodeFrom(randomBytes(8));
    try {
      const [row] = await sql<{ short_code: string }[]>`
        update public.listings set short_code = coalesce(short_code, ${code})
        where id = ${listingId}
        returning short_code`;
      if (row) return row.short_code;
    } catch (error) {
      // Another listing has this code already: try another.
      if ((error as { code?: string }).code !== "23505") throw error;
    }
  }
  return null;
}

/** Where a short code points (public listings only): the item's friendly address, or null. */
export async function listingForShortCode(input: string): Promise<string | null> {
  const code = normalizeShortCode(input);
  if (!code) return null;
  const [row] = await getSql()<{ id: string; short_code: string; title: string | null }[]>`
    select l.id, l.short_code, l.title from public.listings l
    join public.metros m on m.id = l.metro_id and m.status = 'open'
    where l.short_code = ${code} and l.status in ('live', 'sold', 'ended')`;
  return row ? listingPath({ id: row.id, shortCode: row.short_code, title: row.title }) : null;
}

/** A listing's friendly address by id (falls back to the id address). */
export async function listingHref(listingId: string): Promise<string> {
  return (await resolveListingRoute(listingId))?.path ?? `/listings/${listingId}`;
}

export type ListingRoute = { id: string; path: string };

/**
 * What an item address (`/listings/<this>`) points to: a listing id or a short code with words,
 * and the listing's current friendly address. Null when nothing matches; who may see the listing
 * is still the item page's call.
 */
export async function resolveListingRoute(param: string): Promise<ListingRoute | null> {
  const parsed = parseListingParam(param);
  if (!parsed) return null;
  const sql = getSql();
  const [row] =
    parsed.kind === "id"
      ? await sql<{ id: string; short_code: string | null; title: string | null }[]>`
          select id, short_code, title from public.listings where id = ${parsed.id}`
      : await sql<{ id: string; short_code: string | null; title: string | null }[]>`
          select id, short_code, title from public.listings where short_code = ${parsed.code}`;
  if (!row) return null;
  return {
    id: row.id,
    path: listingPath({ id: row.id, shortCode: row.short_code, title: row.title }),
  };
}
