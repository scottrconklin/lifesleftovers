import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { marketplaceConfig } from "@/config/marketplace";
import { getSql } from "@/db/client";
import { requireEnv, serverEnv } from "@/lib/env";

/**
 * Rate limits in Postgres (Decisions log, Nov 28): one fixed-window counter per key, bumped and
 * read in a single statement, so it holds across every server instance with no extra service.
 * Bids, messages, questions and reports count their own rows; this covers the rest.
 */

export type LimitName = keyof typeof marketplaceConfig.rateLimits;

/**
 * Count one try against `name` for `subject` (a user id, an email, or a hashed IP). True if it's
 * allowed; false once the window's limit is reached.
 */
export async function allow(name: LimitName, subject: string, now = new Date()): Promise<boolean> {
  const { max, windowSeconds } = marketplaceConfig.rateLimits[name];
  const windowMs = windowSeconds * 1000;
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const [row] = await getSql()<{ count: number }[]>`
    insert into public.rate_limit_hits (key, window_start, count)
    values (${`${name}:${subject}`}, ${windowStart}, 1)
    on conflict (key, window_start) do update set count = rate_limit_hits.count + 1
    returning count`;
  return (row?.count ?? 0) <= max;
}

/**
 * Once per rolling window, for limits of one: unlike `allow`'s clock-aligned windows, two calls a
 * minute apart can't both pass because the hour turned between them.
 */
export async function allowOncePer(
  name: LimitName,
  subject: string,
  now = new Date(),
): Promise<boolean> {
  const key = `${name}:${subject}`;
  const since = new Date(now.getTime() - marketplaceConfig.rateLimits[name].windowSeconds * 1000);
  return getSql().begin(async (tx) => {
    // Two at once: the second waits here, then sees the first one's row.
    await tx`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
    const rows = await tx`
      insert into public.rate_limit_hits (key, window_start, count)
      select ${key}::text, ${now}::timestamptz, 1
      where not exists (
        select 1 from public.rate_limit_hits where key = ${key} and window_start > ${since})
      returning key`;
    return rows.length > 0;
  });
}

/**
 * The caller's IP as a keyed hash: enough to tell visitors apart for limits, useless to anyone
 * reading the table. "unknown" when there's no forwarded address (local tools).
 */
export async function hashedIp(): Promise<string> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim();
  if (!ip) return "unknown";
  // E2E: every test account signs in from one address (refused on production; see env.ts).
  if (serverEnv().NO_IP_RATE_LIMITS) return `test-${crypto.randomUUID()}`;
  return createHmac("sha256", requireEnv("ADDRESS_ENCRYPTION_KEY"))
    .update(`rate-limit:${ip}`)
    .digest("base64url")
    .slice(0, 22);
}

/** Drop windows older than a day (called by the notification sweep). */
export async function pruneRateLimits(now = new Date()): Promise<number> {
  const rows = await getSql()`
    delete from public.rate_limit_hits where window_start < ${new Date(now.getTime() - 86_400_000)}
    returning key`;
  return rows.length;
}

export const RATE_LIMITED_MESSAGE =
  "That's a lot of tries in a short time. Wait a bit and try again.";
