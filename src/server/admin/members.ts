import "server-only";
import { getSql } from "@/db/client";
import { recordAdminAction } from "./audit";

export type MemberSummary = {
  id: string;
  email: string | null;
  displayName: string | null;
  role: "member" | "admin";
  suspendedAt: Date | null;
  suspendedReason: string | null;
  createdAt: Date;
  liveListings: number;
  /** Items pulled after people had bid or bought. Admins only, never shown to buyers. */
  withdrawals: number;
};

/** Members whose email or name contains `query` (admins only; emails stay on admin screens). */
export async function findMembers(query: string, limit = 50): Promise<MemberSummary[]> {
  // Escape LIKE's wildcards so "50%" means a literal percent sign.
  const q = `%${query.trim().replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const rows = await getSql()<
    {
      id: string;
      email: string | null;
      display_name: string | null;
      role: "member" | "admin";
      suspended_at: Date | null;
      suspended_reason: string | null;
      created_at: Date;
      live_listings: number;
      withdrawals: number;
    }[]
  >`
    select u.id, a.email, u.display_name, u.role, u.suspended_at, u.suspended_reason,
      u.created_at,
      (select count(*)::int from public.listings l
        where l.seller_id = u.id and l.status = 'live') as live_listings,
      (select count(*)::int from public.withdrawals w where w.seller_id = u.id) as withdrawals
    from public.users u join auth.users a on a.id = u.id
    where ${query.trim()} = '' or a.email ilike ${q} or u.display_name ilike ${q}
    order by u.created_at desc
    limit ${limit}`;
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    displayName: r.display_name,
    role: r.role,
    suspendedAt: r.suspended_at,
    suspendedReason: r.suspended_reason,
    createdAt: r.created_at,
    liveListings: r.live_listings,
    withdrawals: r.withdrawals,
  }));
}

/**
 * Suspend: no bidding, listing, claiming or questions from now on, and their live listings come
 * off the wall (open auctions end with no sale). Existing orders carry on (Decisions log,
 * Nov 27). Admins can't suspend themselves.
 */
export async function suspendMember(
  userId: string,
  adminId: string,
  reason: string,
): Promise<boolean> {
  if (userId === adminId) return false;
  return getSql().begin(async (tx) => {
    const [row] = await tx`
      update public.users set suspended_at = now(), suspended_reason = ${reason.trim() || null},
        updated_at = now()
      where id = ${userId} and suspended_at is null
      returning id`;
    if (!row) return false;
    const removed = await tx<{ id: string }[]>`
      update public.listings set status = 'removed', updated_at = now()
      where seller_id = ${userId} and status in ('in_review', 'live')
      returning id`;
    if (removed.length > 0) {
      await tx`
        update public.auctions set status = 'cancelled', updated_at = now()
        where status = 'open' and listing_id in ${tx(removed.map((l) => l.id))}`;
    }
    await recordAdminAction(
      {
        adminId,
        action: "suspend",
        targetType: "user",
        targetId: userId,
        note: `${reason}${removed.length ? ` (${removed.length} listings taken down)` : ""}`,
      },
      tx,
    );
    return true;
  });
}

/** Lift a suspension. Listings taken down stay down; the seller can relist. */
export async function unsuspendMember(userId: string, adminId: string): Promise<boolean> {
  return getSql().begin(async (tx) => {
    const [row] = await tx`
      update public.users set suspended_at = null, suspended_reason = null, updated_at = now()
      where id = ${userId} and suspended_at is not null
      returning id`;
    if (!row) return false;
    await recordAdminAction(
      { adminId, action: "unsuspend", targetType: "user", targetId: userId },
      tx,
    );
    return true;
  });
}

/** Where new members came from in the last 30 days (their first tagged link), most first. */
export async function signupSources(
  days = 30,
): Promise<Array<{ source: string; members: number }>> {
  const rows = await getSql()<{ source: string; members: number }[]>`
    select coalesce(signup_source->>'source', 'direct or untagged') as source,
      count(*)::int as members
    from public.users
    where created_at > now() - make_interval(days => ${days})
    group by 1 order by 2 desc limit 20`;
  return rows;
}
