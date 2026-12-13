import "server-only";
import { marketplaceConfig } from "@/config/marketplace";
import { getSql } from "@/db/client";
import { recordAdminAction } from "./audit";

/**
 * Fake-bidding flags for the admin queue (SPEC "Fake bidding (shill bids)"). Nothing is decided
 * automatically: an admin looks, then suspends or dismisses. Signals:
 *
 * - linked: bids (or refused attempts) from accounts that share a phone, card or device with
 *   the seller;
 * - one-seller: a new account whose bids are all on one seller's items;
 * - run-up: someone who keeps bidding on (mostly one seller's) closed auctions and never wins;
 * - non-payer: wins cancelled again and again because the payment was never fixed;
 * - withdraws: a seller who keeps pulling items people bid on or bought (a low price, or a
 *   deal made off the site).
 */

export const FLAG_SIGNALS = {
  linked: "Linked to a seller they bid on (phone, card or device)",
  "one-seller": "New account bidding on only one seller's items",
  "run-up": "Keeps pushing one seller's prices up, never wins",
  "non-payer": "Wins but doesn't pay, repeatedly",
  withdraws: "Keeps withdrawing items people bid on or bought",
} as const;
export type FlagSignal = keyof typeof FLAG_SIGNALS;

export type BiddingFlag = {
  userId: string;
  signal: FlagSignal;
  displayName: string | null;
  email: string | null;
  /** The seller involved, when there is one. */
  sellerName: string | null;
  /** "4 bids", "3 refused bids", "2 unpaid wins"… */
  evidence: string;
  suspended: boolean;
};

const F = marketplaceConfig.biddingFlags;

export async function biddingFlags(): Promise<BiddingFlag[]> {
  const sql = getSql();
  const since = new Date(Date.now() - F.lookbackDays * 86_400_000);
  const newSince = new Date(Date.now() - F.newAccountDays * 86_400_000);
  const nonPaySince = new Date(Date.now() - 90 * 86_400_000);
  const rows = await sql<
    {
      user_id: string;
      signal: FlagSignal;
      seller_id: string | null;
      evidence: string;
    }[]
  >`
    with linked as (
      select b.bidder_id as user_id, l.seller_id, count(*)::int as n, 'bids' as what
      from public.bids b
      join public.auctions a on a.id = b.auction_id
      join public.listings l on l.id = a.listing_id
      where b.created_at > ${since} and (
        exists (select 1 from public.users s join public.users u on u.phone_e164 = s.phone_e164
          where s.id = l.seller_id and u.id = b.bidder_id)
        or exists (select 1 from public.user_cards sc join public.user_cards bc
          on bc.fingerprint = sc.fingerprint
          where sc.user_id = l.seller_id and bc.user_id = b.bidder_id)
        or exists (select 1 from public.user_devices sd join public.user_devices bd
          on bd.device_hash = sd.device_hash
          where sd.user_id = l.seller_id and bd.user_id = b.bidder_id))
      group by b.bidder_id, l.seller_id
      union all
      select k.bidder_id, k.seller_id, count(*)::int, 'refused bids'
      from public.bid_blocks k where k.created_at > ${since}
      group by k.bidder_id, k.seller_id
    ),
    one_seller as (
      select b.bidder_id as user_id, min(l.seller_id::text)::uuid as seller_id, count(*)::int as n
      from public.bids b
      join public.auctions a on a.id = b.auction_id
      join public.listings l on l.id = a.listing_id
      join public.users u on u.id = b.bidder_id
      where b.created_at > ${since} and u.created_at > ${newSince}
      group by b.bidder_id
      having count(*) >= ${F.oneSellerMinBids} and count(distinct l.seller_id) = 1
    ),
    run_up as (
      -- Closed auctions each bidder bid on and didn't win, per seller; flag a bidder whose
      -- losses are many and mostly one seller's.
      select s.bidder_id as user_id, s.seller_id, s.total::int as n
      from (
        select b.bidder_id, l.seller_id, count(distinct a.id) as lost,
          sum(count(distinct a.id)) over (partition by b.bidder_id) as total,
          row_number() over (partition by b.bidder_id order by count(distinct a.id) desc) as rk
        from public.bids b
        join public.auctions a on a.id = b.auction_id
          and a.status in ('sold', 'unsold') and a.closed_at > ${since}
        join public.listings l on l.id = a.listing_id
        where not exists (select 1 from public.orders o
          where o.auction_id = a.id and o.buyer_id = b.bidder_id)
        group by b.bidder_id, l.seller_id
      ) s
      where s.rk = 1 and s.total >= ${F.runUpMinLosses}
        and s.lost * 100 >= s.total * ${F.runUpOneSellerSharePercent}
    ),
    non_payer as (
      select o.buyer_id as user_id, null::uuid as seller_id, count(*)::int as n
      from public.orders o
      where o.cancel_reason = 'payment_failed' and o.cancelled_at > ${nonPaySince}
      group by o.buyer_id
      having count(*) >= ${F.nonPaymentsToFlag}
    ),
    withdraws as (
      select w.seller_id as user_id, count(*)::int as n
      from public.withdrawals w where w.created_at > ${since}
      group by w.seller_id
      having count(*) >= ${F.withdrawalsToFlag}
    )
    select user_id, 'linked' as signal, seller_id, sum(n)::int || ' ' || string_agg(distinct what, ' and ') as evidence
      from linked group by user_id, seller_id
    union all
    select user_id, 'one-seller', seller_id, n || ' bids, all on one seller' from one_seller
    union all
    select user_id, 'run-up', seller_id, n || ' auctions bid on and lost' from run_up
    union all
    select user_id, 'non-payer', seller_id, n || ' unpaid wins' from non_payer
    union all
    select user_id, 'withdraws', null::uuid, n || ' items withdrawn' from withdraws`;

  if (rows.length === 0) return [];
  const ids = [
    ...new Set(rows.flatMap((r) => [r.user_id, r.seller_id].filter(Boolean))),
  ] as string[];
  const [people, dismissed] = await Promise.all([
    sql<{ id: string; display_name: string | null; email: string | null; suspended: boolean }[]>`
      select u.id, u.display_name, a.email, u.suspended_at is not null as suspended
      from public.users u left join auth.users a on a.id = u.id
      where u.id in ${sql(ids)}`,
    sql<{ user_id: string; signal: string }[]>`
      select user_id, signal from public.flag_dismissals
      where dismissed_at > ${new Date(Date.now() - F.dismissDays * 86_400_000)}`,
  ]);
  const byId = new Map(people.map((p) => [p.id, p]));
  const hidden = new Set(dismissed.map((d) => `${d.user_id}:${d.signal}`));
  return rows
    .filter((r) => !hidden.has(`${r.user_id}:${r.signal}`) && byId.get(r.user_id))
    .map((r) => {
      const who = byId.get(r.user_id)!;
      return {
        userId: r.user_id,
        signal: r.signal,
        displayName: who.display_name,
        email: who.email,
        sellerName: r.seller_id ? (byId.get(r.seller_id)?.display_name ?? "a seller") : null,
        evidence: r.evidence,
        suspended: who.suspended,
      };
    });
}

/** "Looked at it, it's fine": hidden for a while (a new pattern after that shows again). */
export async function dismissFlag(
  userId: string,
  signal: FlagSignal,
  adminId: string,
): Promise<void> {
  await getSql()`
    insert into public.flag_dismissals (user_id, signal, dismissed_by)
    values (${userId}, ${signal}, ${adminId})
    on conflict (user_id, signal) do update set dismissed_at = now(), dismissed_by = ${adminId}`;
  await recordAdminAction({
    adminId,
    action: "dismiss-flag",
    targetType: "user",
    targetId: userId,
    note: signal,
  });
}
