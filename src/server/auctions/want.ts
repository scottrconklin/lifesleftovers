import "server-only";
import { getSql } from "@/db/client";
import { claimPausedUntil } from "@/lib/pickup";

/**
 * "I want it" on a free item (SPEC "Lots and free items"): if nobody bids, closing draws a winner
 * at random from these. The seller can't enter their own draw, and the draw closes with the
 * auction.
 */
export type WantResult =
  | { ok: true; wanted: boolean; count: number }
  | { ok: false; reason: "not-found" | "not-free" | "closed" | "own-item" | "suspended" }
  /** Two missed free-item pickups pause claiming for a while (SPEC "Free-item no-shows"). */
  | { ok: false; reason: "paused"; until: Date };

export async function toggleWant(
  auctionId: string,
  userId: string,
  now = new Date(),
): Promise<WantResult> {
  return getSql().begin(async (tx) => {
    const [a] = await tx<{ is_free: boolean; status: string; ends_at: Date; seller_id: string }[]>`
      select a.is_free, a.status, a.ends_at, l.seller_id
      from public.auctions a join public.listings l on l.id = a.listing_id
      where a.id = ${auctionId}
      for share of a`;
    if (!a) return { ok: false, reason: "not-found" } as const;
    if (!a.is_free) return { ok: false, reason: "not-free" } as const;
    if (a.status !== "open" || now >= a.ends_at) return { ok: false, reason: "closed" } as const;
    if (a.seller_id === userId) return { ok: false, reason: "own-item" } as const;
    const [me] = await tx<{ suspended: boolean }[]>`
      select suspended_at is not null as suspended from public.users where id = ${userId}`;
    if (me?.suspended) return { ok: false, reason: "suspended" } as const;
    const removed = await tx`
      delete from public.want_taps where auction_id = ${auctionId} and user_id = ${userId}
      returning user_id`;
    if (removed.length === 0) {
      const misses = await tx<{ created_at: Date }[]>`
        select created_at from public.no_shows where user_id = ${userId} and free_item`;
      const until = claimPausedUntil(
        misses.map((m) => m.created_at),
        now,
      );
      if (until) return { ok: false, reason: "paused", until } as const;
      await tx`
        insert into public.want_taps (auction_id, user_id) values (${auctionId}, ${userId})
        on conflict do nothing`;
    }
    const [{ count } = { count: 0 }] = await tx<{ count: number }[]>`
      select count(*)::int as count from public.want_taps where auction_id = ${auctionId}`;
    return { ok: true, wanted: removed.length === 0, count } as const;
  });
}

export async function wantStatus(
  auctionId: string,
  userId: string | null,
): Promise<{ count: number; wanted: boolean }> {
  const [row] = await getSql()<{ count: number; wanted: boolean }[]>`
    select count(*)::int as count, coalesce(bool_or(user_id = ${userId}), false) as wanted
    from public.want_taps where auction_id = ${auctionId}`;
  return { count: row?.count ?? 0, wanted: Boolean(row?.wanted) };
}

/** Is anyone waiting on the draw for this listing's open auction? */
export async function hasWantTaps(listingId: string): Promise<boolean> {
  const [row] = await getSql()<{ any: boolean }[]>`
    select exists(select 1 from public.want_taps t join public.auctions a on a.id = t.auction_id
      where a.listing_id = ${listingId} and a.status = 'open') as any`;
  return Boolean(row?.any);
}
