import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { marketplaceConfig } from "@/config/marketplace";
import { closeDb, getSql } from "@/db/client";
import { allow, pruneRateLimits } from "./rate-limit";

// Integration: needs `pnpm db:start && pnpm db:migrate`.
describe("rate limits (database)", () => {
  afterAll(async () => {
    await getSql()`delete from public.rate_limit_hits where key like '%:rl-test-%'`;
    await closeDb();
  });

  it("allows up to the limit in a window, then refuses until the next window", async () => {
    const who = `rl-test-${randomUUID()}`;
    const { max, windowSeconds } = marketplaceConfig.rateLimits.phoneCodeSend;
    const now = new Date("2026-12-01T10:00:00Z");
    for (let i = 0; i < max; i++) expect(await allow("phoneCodeSend", who, now)).toBe(true);
    expect(await allow("phoneCodeSend", who, now)).toBe(false);
    // Someone else, or another action, has their own count.
    expect(await allow("phoneCodeSend", `rl-test-${randomUUID()}`, now)).toBe(true);
    expect(await allow("phoneCodeCheck", who, now)).toBe(true);
    // The next window starts fresh.
    const later = new Date(now.getTime() + windowSeconds * 1000);
    expect(await allow("phoneCodeSend", who, later)).toBe(true);
  });

  it("prunes windows older than a day", async () => {
    const who = `rl-test-${randomUUID()}`;
    await allow("wantTap", who, new Date("2026-01-01T00:00:00Z"));
    expect(await pruneRateLimits(new Date("2026-01-03T00:00:00Z"))).toBeGreaterThanOrEqual(1);
    const [{ n } = { n: 0 }] = await getSql()<{ n: number }[]>`
      select count(*)::int as n from public.rate_limit_hits where key = ${`wantTap:${who}`}`;
    expect(n).toBe(0);
  });
});
