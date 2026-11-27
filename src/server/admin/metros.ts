import "server-only";
import { z } from "zod";
import { getSql } from "@/db/client";
import { syncAuctionForListing } from "@/server/auctions/service";
import { assignZipsToMetros } from "@/server/geo/load";
import { DEFAULT_SCHEDULE } from "@/server/geo/starter-metros";
import { closingNightOptions, metroSchedule } from "@/server/listings/metro-schedule";
import { recordAdminAction } from "./audit";

/**
 * Metros and areas are admin-defined (SPEC "Cold start: we define the geography"). After any
 * change, every zip is mapped again (nearest metro whose radius covers it, then its area). When a
 * metro opens, listings saved while it waited go live on its first Closing Night.
 */

export type AdminMetro = {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  status: "waitlist" | "seeding" | "open";
  centerZip: string | null;
  serviceRadiusMiles: number;
  timeZone: string;
  closingWeekday: number;
  closingStartsAt: string;
  closingEndsAt: string;
  listingsToOpen: number;
  liveListings: number;
  waiting: number;
  zipCount: number;
};

export type AdminArea = {
  id: string;
  slug: string;
  name: string;
  zips: string[];
  zipCount: number;
};

const SELECT_METRO = `
  select m.id, m.slug, m.name, m.short_name, m.status, m.service_radius_miles, m.time_zone,
    m.closing_weekday, to_char(m.closing_starts_at, 'HH24:MI') as closing_starts_at,
    to_char(m.closing_ends_at, 'HH24:MI') as closing_ends_at, m.listings_to_open,
    (select z.zip from public.zip_codes z order by extensions.st_distance(z.location, m.center)
      limit 1) as center_zip,
    (select count(*)::int from public.listings l where l.metro_id = m.id and l.status = 'live')
      as live_listings,
    (select count(*)::int from public.waitlist_signups w where w.metro_id = m.id) as waiting,
    (select count(*)::int from public.zip_codes z where z.metro_id = m.id) as zip_count
  from public.metros m`;

type MetroRow = {
  id: string;
  slug: string;
  name: string;
  short_name: string;
  status: AdminMetro["status"];
  service_radius_miles: number;
  time_zone: string;
  closing_weekday: number;
  closing_starts_at: string;
  closing_ends_at: string;
  listings_to_open: number;
  center_zip: string | null;
  live_listings: number;
  waiting: number;
  zip_count: number;
};

const toMetro = (r: MetroRow): AdminMetro => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  shortName: r.short_name,
  status: r.status,
  centerZip: r.center_zip,
  serviceRadiusMiles: r.service_radius_miles,
  timeZone: r.time_zone,
  closingWeekday: r.closing_weekday,
  closingStartsAt: r.closing_starts_at,
  closingEndsAt: r.closing_ends_at,
  listingsToOpen: r.listings_to_open,
  liveListings: r.live_listings,
  waiting: r.waiting,
  zipCount: r.zip_count,
});

export async function listMetros(): Promise<AdminMetro[]> {
  const sql = getSql();
  const rows = await sql<MetroRow[]>`${sql.unsafe(SELECT_METRO)} order by m.name`;
  return rows.map(toMetro);
}

export async function metroWithAreas(
  metroId: string,
): Promise<{ metro: AdminMetro; areas: AdminArea[] } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(metroId)) return null;
  const sql = getSql();
  const [row] = await sql<MetroRow[]>`${sql.unsafe(SELECT_METRO)} where m.id = ${metroId}`;
  if (!row) return null;
  const areas = await sql<
    { id: string; slug: string; name: string; zips: string[]; zip_count: number }[]
  >`
    select a.id, a.slug, a.name, a.zips,
      (select count(*)::int from public.zip_codes z where z.area_id = a.id) as zip_count
    from public.areas a where a.metro_id = ${metroId} order by a.name`;
  return {
    metro: toMetro(row),
    areas: areas.map((a) => ({
      id: a.id,
      slug: a.slug,
      name: a.name,
      zips: a.zips,
      zipCount: a.zip_count,
    })),
  };
}

const zip = z.string().regex(/^\d{5}$/, "Use 5-digit zip codes.");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 19:00.");
const slugOf = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

export const metroFormSchema = z
  .object({
    name: z.string().trim().min(2, "Name it, like Greater Austin.").max(80),
    shortName: z.string().trim().min(2, "A short name, like Austin.").max(40),
    status: z.enum(["waitlist", "seeding", "open"]),
    centerZip: zip,
    serviceRadiusMiles: z.coerce.number().int().min(5).max(150),
    timeZone: z.string().trim().min(3),
    closingWeekday: z.coerce.number().int().min(0).max(6),
    closingStartsAt: time,
    closingEndsAt: time,
    listingsToOpen: z.coerce.number().int().min(0).max(10_000),
  })
  .refine((m) => m.closingEndsAt > m.closingStartsAt, {
    path: ["closingEndsAt"],
    message: "Closing Night has to end after it starts.",
  })
  .refine((m) => Intl.supportedValuesOf("timeZone").includes(m.timeZone), {
    path: ["timeZone"],
    message: "Use a time zone like America/Chicago.",
  });
export type MetroForm = z.infer<typeof metroFormSchema>;

export type SaveResult = { ok: true; id: string } | { ok: false; message: string };

/** Create a metro (id null) or update one, then map every zip again. */
export async function saveMetro(
  metroId: string | null,
  form: MetroForm,
  adminId: string,
): Promise<SaveResult> {
  const sql = getSql();
  const [center] = await sql<{ zip: string }[]>`
    select zip from public.zip_codes where zip = ${form.centerZip}`;
  if (!center) return { ok: false, message: "We don't know that center zip." };
  const point = sql`(select location from public.zip_codes where zip = ${form.centerZip})`;
  const [wasOpen] = metroId
    ? await sql<
        { open: boolean }[]
      >`select status = 'open' as open from public.metros where id = ${metroId}`
    : [];

  let id = metroId;
  if (metroId) {
    const [row] = await sql<{ id: string }[]>`
      update public.metros set name = ${form.name}, short_name = ${form.shortName},
        status = ${form.status}::public.metro_status, center = ${point},
        service_radius_miles = ${form.serviceRadiusMiles}, time_zone = ${form.timeZone},
        closing_weekday = ${form.closingWeekday}, closing_starts_at = ${form.closingStartsAt},
        closing_ends_at = ${form.closingEndsAt}, listings_to_open = ${form.listingsToOpen},
        updated_at = now()
      where id = ${metroId}
      returning id`;
    if (!row) return { ok: false, message: "That metro is gone." };
  } else {
    const slug = slugOf(form.shortName);
    const [row] = await sql<{ id: string }[]>`
      insert into public.metros (slug, name, short_name, status, center, service_radius_miles,
        time_zone, closing_weekday, closing_starts_at, closing_ends_at, closing_slot_seconds,
        listings_to_open)
      values (${slug}, ${form.name}, ${form.shortName}, ${form.status}::public.metro_status,
        ${point}, ${form.serviceRadiusMiles}, ${form.timeZone}, ${form.closingWeekday},
        ${form.closingStartsAt}, ${form.closingEndsAt}, ${DEFAULT_SCHEDULE.closingSlotSeconds},
        ${form.listingsToOpen})
      on conflict (slug) do nothing
      returning id`;
    if (!row) return { ok: false, message: `There's already a metro called ${form.shortName}.` };
    id = row.id;
  }
  await assignZipsToMetros(sql);
  await recordAdminAction({
    adminId,
    action: metroId ? "update-metro" : "create-metro",
    targetType: "metro",
    targetId: id!,
    note: `${form.shortName}: ${form.status}`,
  });
  if (form.status === "open" && !wasOpen?.open) await goLiveInMetro(id!);
  return { ok: true, id: id! };
}

/**
 * A metro just opened: listings saved while it waited go on its first Closing Night (SPEC "List
 * anyway: their listings go live on their city's first Closing Night").
 */
export async function goLiveInMetro(metroId: string): Promise<number> {
  const schedule = await metroSchedule(metroId);
  const first = schedule ? closingNightOptions(schedule)?.[0]?.date : null;
  if (!first) return 0;
  const sql = getSql();
  const waiting = await sql<{ id: string }[]>`
    update public.listings l set closing_night_date = ${first}, updated_at = now()
    where l.metro_id = ${metroId} and l.status = 'live'
      and not exists (select 1 from public.auctions a where a.listing_id = l.id and a.status = 'open')
    returning l.id`;
  for (const l of waiting) await syncAuctionForListing(l.id);
  return waiting.length;
}

export const areaFormSchema = z.object({
  name: z.string().trim().min(2, "Name the area, like Katy.").max(60),
  /** Comma- or space-separated zips; the first ones set the area's center. */
  zips: z
    .string()
    .transform((s) => [...new Set(s.split(/[\s,]+/).filter(Boolean))])
    .pipe(z.array(zip).min(1, "Give at least one zip in the area.")),
});
export type AreaForm = z.infer<typeof areaFormSchema>;

/**
 * Create or update an area. Its center is the middle of its zips; zips not listed anywhere join
 * the nearest area center in the metro.
 */
export async function saveArea(
  metroId: string,
  areaId: string | null,
  form: AreaForm,
  adminId: string,
): Promise<SaveResult> {
  const sql = getSql();
  const [known] = await sql<{ n: number }[]>`
    select count(*)::int as n from public.zip_codes where zip = any(${form.zips}::text[])`;
  if ((known?.n ?? 0) !== form.zips.length) {
    return { ok: false, message: "One of those zips isn't a zip we know." };
  }
  const center = sql`(
    select extensions.st_centroid(extensions.st_collect(location::extensions.geometry))::extensions.geography
    from public.zip_codes where zip = any(${form.zips}::text[]))`;
  let id = areaId;
  if (areaId) {
    const [row] = await sql<{ id: string }[]>`
      update public.areas set name = ${form.name}, zips = ${form.zips}::text[], center = ${center}
      where id = ${areaId} and metro_id = ${metroId}
      returning id`;
    if (!row) return { ok: false, message: "That area is gone." };
  } else {
    const [row] = await sql<{ id: string }[]>`
      insert into public.areas (metro_id, slug, name, center, zips)
      values (${metroId}, ${slugOf(form.name)}, ${form.name}, ${center}, ${form.zips}::text[])
      on conflict (metro_id, slug) do nothing
      returning id`;
    if (!row) return { ok: false, message: `This metro already has an area called ${form.name}.` };
    id = row.id;
  }
  await assignZipsToMetros(sql);
  await recordAdminAction({
    adminId,
    action: areaId ? "update-area" : "create-area",
    targetType: "area",
    targetId: id!,
    note: form.name,
  });
  return { ok: true, id: id! };
}

export async function deleteArea(
  metroId: string,
  areaId: string,
  adminId: string,
): Promise<boolean> {
  const sql = getSql();
  const [row] = await sql`
    delete from public.areas where id = ${areaId} and metro_id = ${metroId} returning id`;
  if (!row) return false;
  await assignZipsToMetros(sql);
  await recordAdminAction({ adminId, action: "delete-area", targetType: "area", targetId: areaId });
  return true;
}
