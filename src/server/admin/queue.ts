import "server-only";
import { getSql } from "@/db/client";
import { refundOrder } from "@/server/payments/orders";
import { recordAdminAction } from "./audit";

/**
 * The admin moderation queue (SPEC "Admin moderation"): listings moderation sent to review,
 * reported listings, orders with a reported problem (refund or not), and disputed no-shows.
 */

export type QueueListing = {
  id: string;
  title: string;
  sellerName: string | null;
  status: string;
  /** Why moderation flagged it, if it did. */
  flaggedFor: string[];
  reports: Array<{ reason: string; note: string | null }>;
  coverKey: string | null;
};

export type QueueProblem = {
  orderId: string;
  title: string;
  note: string | null;
  totalCents: number;
  reportedAt: Date | null;
};

export type QueueDispute = {
  noShowId: string;
  orderId: string;
  title: string;
  missedBy: string | null;
  reportedBy: string | null;
  pickupEndsAt: Date;
};

export async function moderationQueue(): Promise<{
  listings: QueueListing[];
  problems: QueueProblem[];
  disputes: QueueDispute[];
}> {
  const sql = getSql();
  const [listings, problems, disputes] = await Promise.all([
    sql<
      {
        id: string;
        title: string | null;
        seller_name: string | null;
        status: string;
        moderation: { verdict?: string; reasons?: string[] } | null;
        reports: Array<{ reason: string; note: string | null }> | null;
        cover_key: string | null;
      }[]
    >`
      select l.id, l.title, u.display_name as seller_name, l.status, l.moderation,
        (select json_agg(json_build_object('reason', r.reason, 'note', r.note) order by r.created_at)
          from public.listing_reports r
          where r.listing_id = l.id and r.resolved_at is null) as reports,
        (select p.storage_key from public.listing_photos p
          where p.listing_id = l.id and p.kind = 'photo' order by p.position limit 1) as cover_key
      from public.listings l join public.users u on u.id = l.seller_id
      where l.status = 'in_review'
        or (l.status in ('live', 'sold', 'ended') and exists (
          select 1 from public.listing_reports r where r.listing_id = l.id and r.resolved_at is null))
      order by l.updated_at
      limit 100`,
    sql<
      {
        id: string;
        title: string | null;
        problem_note: string | null;
        total_cents: number;
        problem_reported_at: Date | null;
      }[]
    >`
      select o.id, l.title, o.problem_note, o.total_cents, o.problem_reported_at
      from public.orders o join public.listings l on l.id = o.listing_id
      where o.status = 'problem_reported' and o.refund_requested_at is null
      order by o.problem_reported_at
      limit 100`,
    sql<
      {
        id: string;
        order_id: string;
        title: string | null;
        missed_by: string | null;
        reported_by: string | null;
        pickup_ends_at: Date;
      }[]
    >`
      select n.id, n.order_id, l.title, m.display_name as missed_by, r.display_name as reported_by,
        n.pickup_ends_at
      from public.no_shows n
      join public.orders o on o.id = n.order_id
      join public.listings l on l.id = o.listing_id
      left join public.users m on m.id = n.user_id
      left join public.users r on r.id = n.reported_by
      where n.disputed_at is not null and n.dispute_resolved_at is null
      order by n.disputed_at
      limit 100`,
  ]);
  return {
    listings: listings.map((l) => ({
      id: l.id,
      title: l.title ?? "Untitled",
      sellerName: l.seller_name,
      status: l.status,
      flaggedFor: l.status === "in_review" ? (l.moderation?.reasons ?? []) : [],
      reports: l.reports ?? [],
      coverKey: l.cover_key,
    })),
    problems: problems.map((p) => ({
      orderId: p.id,
      title: p.title ?? "An order",
      note: p.problem_note,
      totalCents: p.total_cents,
      reportedAt: p.problem_reported_at,
    })),
    disputes: disputes.map((d) => ({
      noShowId: d.id,
      orderId: d.order_id,
      title: d.title ?? "An order",
      missedBy: d.missed_by,
      reportedBy: d.reported_by,
      pickupEndsAt: d.pickup_ends_at,
    })),
  };
}

/** Admin refund of a reported problem (before any money reached the seller). */
export async function adminRefund(orderId: string, adminId: string): Promise<boolean> {
  const result = await refundOrder(orderId, { admin: true });
  if (result !== "refunded") return false;
  await recordAdminAction({ adminId, action: "refund", targetType: "order", targetId: orderId });
  return true;
}

/**
 * The problem report doesn't hold up: the order goes back to "paid", and payment protection
 * releases the money on its usual schedule (or when the buyer taps "Picked up").
 */
export async function dismissProblem(orderId: string, adminId: string): Promise<boolean> {
  const [row] = await getSql()`
    update public.orders set status = 'paid', updated_at = now()
    where id = ${orderId} and status = 'problem_reported' and refund_requested_at is null
    returning id`;
  if (!row) return false;
  await recordAdminAction({
    adminId,
    action: "dismiss-problem",
    targetType: "order",
    targetId: orderId,
  });
  return true;
}

/** A disputed no-show: wrong (deleted from their record) or it stands. */
export async function resolveNoShow(
  noShowId: string,
  adminId: string,
  verdict: "remove" | "keep",
): Promise<boolean> {
  const sql = getSql();
  const [row] =
    verdict === "remove"
      ? await sql`delete from public.no_shows where id = ${noShowId} returning id`
      : await sql`
          update public.no_shows set dispute_resolved_at = now()
          where id = ${noShowId} and dispute_resolved_at is null
          returning id`;
  if (!row) return false;
  await recordAdminAction({
    adminId,
    action: verdict === "remove" ? "remove-no-show" : "keep-no-show",
    targetType: "no-show",
    targetId: noShowId,
  });
  return true;
}

/** Feature a listing as Weird of the Week (it replaces the automatic pick while it's up). */
export async function pickWeirdOfTheWeek(listingId: string, adminId: string): Promise<boolean> {
  const [row] = await getSql()`
    insert into public.featured_picks (kind, listing_id, picked_by)
    select 'weird', id, ${adminId} from public.listings where id = ${listingId} and status = 'live'
    returning id`;
  if (!row) return false;
  await recordAdminAction({
    adminId,
    action: "pick-weird",
    targetType: "listing",
    targetId: listingId,
  });
  return true;
}
