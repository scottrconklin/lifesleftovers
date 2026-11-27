import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getSql } from "@/db/client";
import { assignZipsToMetros } from "@/server/geo/load";
import { findZip } from "@/server/geo/places";
import { cleanUpMembers, member } from "../../../test/db-fixtures";
import { deleteArea, metroFormSchema, metroWithAreas, saveArea, saveMetro } from "./metros";

// Integration: needs `pnpm db:start && pnpm db:migrate && pnpm db:seed` (zip centroids loaded).
vi.mock("@/inngest/client", () => ({ inngest: { send: async () => {} } }));

const DOMAIN = "@metros.db-test.local";
const SLUG = "test-denver";

const form = (over: Partial<Record<string, string>> = {}) =>
  metroFormSchema.parse({
    name: "Test Denver",
    shortName: "Test Denver",
    status: "waitlist",
    centerZip: "80202",
    serviceRadiusMiles: "25",
    timeZone: "America/Denver",
    closingWeekday: "0",
    closingStartsAt: "19:00",
    closingEndsAt: "21:00",
    listingsToOpen: "50",
    ...over,
  });

async function cleanUp() {
  const sql = getSql();
  await sql`delete from public.auctions where metro_id in (select id from public.metros where slug = ${SLUG})`;
  await sql`delete from public.listings where metro_id in (select id from public.metros where slug = ${SLUG})`;
  await sql`delete from public.closing_nights where metro_id in (select id from public.metros where slug = ${SLUG})`;
  await sql`delete from public.metros where slug = ${SLUG}`;
  await assignZipsToMetros(sql);
  await cleanUpMembers(DOMAIN);
}

describe("metros and areas (database)", () => {
  beforeAll(cleanUp);
  afterAll(async () => {
    await cleanUp();
    await closeDb();
  });

  it("validates the form plainly", () => {
    const bad = metroFormSchema.safeParse({
      ...Object.fromEntries(Object.entries(form()).map(([k, v]) => [k, String(v)])),
      closingEndsAt: "18:00",
      timeZone: "Mars/Olympus",
    });
    expect(bad.success).toBe(false);
    expect(bad.error!.issues.map((i) => i.message)).toEqual(
      expect.arrayContaining([
        "Closing Night has to end after it starts.",
        "Use a time zone like America/Chicago.",
      ]),
    );
  });

  it("creates a metro, maps zips and areas, and opening it starts waiting listings' auctions", async () => {
    const admin = await member(DOMAIN);
    const created = await saveMetro(null, form(), admin);
    expect(created.ok).toBe(true);
    const metroId = (created as { id: string }).id;

    expect((await findZip("80202"))?.metro?.shortName).toBe("Test Denver");
    expect((await saveMetro(null, form(), admin)).ok).toBe(false); // same name twice

    // An area: its zips map to it; the rest of the metro's zips join the nearest area center.
    const area = await saveArea(metroId, null, { name: "LoDo", zips: ["80202", "80205"] }, admin);
    expect(area.ok).toBe(true);
    expect((await findZip("80205"))?.area?.name).toBe("LoDo");
    expect((await saveArea(metroId, null, { name: "Nowhere", zips: ["00000"] }, admin)).ok).toBe(
      false,
    );

    // A listing saved while the city waited…
    const seller = await member(DOMAIN);
    const listingId = randomUUID();
    await getSql()`
      insert into public.listings (id, seller_id, status, title, category, condition, pickup_zip,
        metro_id, start_price_cents, posted_at, pickup_windows)
      values (${listingId}, ${seller}, 'live', 'Waiting lamp', 'home-kitchen', 'good', '80202',
        ${metroId}, 100, now(), '[{"dayOffset":1,"block":"evening"}]'::jsonb)`;

    // …gets an auction on the first Closing Night once the metro opens.
    expect((await saveMetro(metroId, form({ status: "open" }), admin)).ok).toBe(true);
    const [auction] = await getSql()<{ status: string; closing_night_date: string }[]>`
      select status, closing_night_date::text from public.auctions where listing_id = ${listingId}`;
    expect(auction?.status).toBe("open");

    const found = await metroWithAreas(metroId);
    expect(found?.metro).toMatchObject({ status: "open", centerZip: "80202", liveListings: 1 });
    expect(found?.areas.map((a) => a.name)).toEqual(["LoDo"]);

    expect(await deleteArea(metroId, (area as { id: string }).id, admin)).toBe(true);
    expect((await findZip("80205"))?.area).toBeNull();

    const [logged] = await getSql()<{ n: number }[]>`
      select count(*)::int as n from public.admin_actions where admin_id = ${admin}`;
    expect(logged!.n).toBe(4); // create, area, update, delete area
  });
});
