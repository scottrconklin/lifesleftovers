import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getSql } from "@/db/client";
import { getOrCreateProfile } from "@/server/accounts/profiles";
import { signupSources } from "@/server/admin/members";
import { cleanUpMembers, houstonId, member } from "../../../test/db-fixtures";
import { listingForShortCode, shortCodeFor } from "./share-links";

// Integration: needs `pnpm db:start && pnpm db:migrate && pnpm db:seed`.
const DOMAIN = "@share.db-test.local";
let metroId = "";

async function listing(sellerId: string, status = "live"): Promise<string> {
  const id = randomUUID();
  await getSql()`
    insert into public.listings (id, seller_id, status, title, category, condition, pickup_zip,
      metro_id, start_price_cents, posted_at)
    values (${id}, ${sellerId}, ${status}, 'Share test', 'home-kitchen', 'good', '77494',
      ${metroId}, 100, now())`;
  return id;
}

describe("share links (database)", () => {
  beforeAll(async () => {
    metroId = await houstonId();
    await cleanUpMembers(DOMAIN);
  });
  afterAll(async () => {
    await cleanUpMembers(DOMAIN);
    await closeDb();
  });

  it("makes one short code per listing and resolves it, typed loosely, for public listings only", async () => {
    const seller = await member(DOMAIN);
    const id = await listing(seller);
    const code = await shortCodeFor(id);
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}$/);
    expect(await shortCodeFor(id)).toBe(code); // the same one every time
    expect(await listingForShortCode(code!.toLowerCase())).toBe(id);
    expect(await listingForShortCode("ZZZZ")).toBeNull();

    const draft = await listing(seller, "cancelled");
    const draftCode = await shortCodeFor(draft);
    expect(await listingForShortCode(draftCode!)).toBeNull();
    expect(await shortCodeFor(randomUUID())).toBeNull();
  });

  it("saves where a new member came from, once", async () => {
    const id = randomUUID();
    await getSql()`
      insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
      values (${id}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        ${id + DOMAIN}, now(), now())`;
    const source = {
      source: "share-test-source",
      medium: "copy",
      campaign: "listing",
      content: null,
      landing: "/a/7K3Q9",
    };
    const profile = await getOrCreateProfile({ id }, source);
    expect(profile?.signupSource).toEqual(source);
    // An existing member keeps their original source.
    const again = await getOrCreateProfile({ id }, { ...source, source: "other" });
    expect(again?.signupSource?.source).toBe("share-test-source");
    expect(await signupSources()).toEqual(
      expect.arrayContaining([{ source: "share-test-source", members: 1 }]),
    );
  });
});
