import "server-only";
import { getSql } from "@/db/client";

/** "Report this listing": one per person per listing, a handful a day (SPEC "a report button"). */

export const REPORT_REASONS = [
  { slug: "banned", label: "It's not allowed (a banned item)" },
  { slug: "misleading", label: "It looks fake or misleading" },
  { slug: "contact", label: "It asks to deal off the site" },
  { slug: "other", label: "Something else" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["slug"];

const MAX_PER_DAY = 10;

export type ReportResult = "reported" | "already" | "own" | "not-found" | "rate-limited";

export async function reportListing(input: {
  listingId: string;
  reporterId: string;
  reason: ReportReason;
  note?: string;
}): Promise<ReportResult> {
  const sql = getSql();
  const [listing] = await sql<{ seller_id: string }[]>`
    select seller_id from public.listings
    where id = ${input.listingId} and status in ('live', 'sold', 'ended')`;
  if (!listing) return "not-found";
  if (listing.seller_id === input.reporterId) return "own";
  const [recent] = await sql<{ n: number }[]>`
    select count(*)::int as n from public.listing_reports
    where reporter_id = ${input.reporterId} and created_at > now() - interval '1 day'`;
  if ((recent?.n ?? 0) >= MAX_PER_DAY) return "rate-limited";
  const [row] = await sql`
    insert into public.listing_reports (listing_id, reporter_id, reason, note)
    values (${input.listingId}, ${input.reporterId}, ${input.reason},
      ${input.note?.trim().slice(0, 500) || null})
    on conflict (listing_id, reporter_id) do nothing
    returning id`;
  return row ? "reported" : "already";
}
