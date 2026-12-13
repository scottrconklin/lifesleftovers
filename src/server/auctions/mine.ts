import "server-only";
import { getSql } from "@/db/client";
import { publicBidHistory, type BidHistoryEntry } from "@/lib/bid-history";

/** A member's own side of the auctions: what they're bidding on, and how their items are doing. */

export type MyBid = {
  listingId: string;
  title: string;
  coverKey: string | null;
  currentPriceCents: number;
  /** The viewer's own maximum. Nobody else's is ever read. */
  myMaxCents: number;
  bidCount: number;
  leading: boolean;
  endsAt: Date;
  timeZone: string;
};

/** Auctions still running that the member has bid on, ending soonest first. */
export async function myOpenBids(userId: string): Promise<MyBid[]> {
  const rows = await getSql()<
    {
      listing_id: string;
      title: string | null;
      cover_key: string | null;
      current_price_cents: number;
      my_max_cents: number;
      bid_count: number;
      leading: boolean;
      ends_at: Date;
      time_zone: string;
    }[]
  >`
    select l.id as listing_id, l.title,
      (select p.storage_key from public.listing_photos p
        where p.listing_id = l.id and p.kind = 'photo' order by p.position limit 1) as cover_key,
      a.current_price_cents, mine.max_cents as my_max_cents, a.bid_count,
      coalesce(a.high_bidder_id = ${userId}, false) as leading, a.ends_at, m.time_zone
    from (
      select auction_id, max(max_cents)::int as max_cents
      from public.bids where bidder_id = ${userId} group by auction_id
    ) mine
    join public.auctions a on a.id = mine.auction_id
    join public.listings l on l.id = a.listing_id
    join public.metros m on m.id = a.metro_id
    where a.status in ('open', 'closing')
    order by a.ends_at
    limit 200`;
  return rows.map((r) => ({
    listingId: r.listing_id,
    title: r.title ?? "Untitled",
    coverKey: r.cover_key,
    currentPriceCents: r.current_price_cents,
    myMaxCents: r.my_max_cents,
    bidCount: r.bid_count,
    leading: r.leading,
    endsAt: r.ends_at,
    timeZone: r.time_zone,
  }));
}

export type ListingAuction = {
  currentPriceCents: number;
  bidCount: number;
  open: boolean;
  endsAt: Date;
  timeZone: string;
};

/** Each of the seller's listings' current auction (the open one, else its latest), by listing. */
export async function sellerAuctions(sellerId: string): Promise<Map<string, ListingAuction>> {
  const rows = await getSql()<
    {
      listing_id: string;
      current_price_cents: number;
      bid_count: number;
      open: boolean;
      ends_at: Date;
      time_zone: string;
    }[]
  >`
    select distinct on (a.listing_id) a.listing_id, a.current_price_cents, a.bid_count,
      a.status = 'open' as open, a.ends_at, m.time_zone
    from public.auctions a
    join public.listings l on l.id = a.listing_id
    join public.metros m on m.id = a.metro_id
    where l.seller_id = ${sellerId} and a.status <> 'cancelled'
    order by a.listing_id, (a.status = 'open') desc, a.created_at desc`;
  return new Map(
    rows.map((r) => [
      r.listing_id,
      {
        currentPriceCents: r.current_price_cents,
        bidCount: r.bid_count,
        open: r.open,
        endsAt: r.ends_at,
        timeZone: r.time_zone,
      },
    ]),
  );
}

export type SellingSummary = {
  bidders: number;
  watchers: number;
  history: BidHistoryEntry[];
};

/** What the seller sees about one auction: counts and public prices, never names or maximums. */
export async function sellingSummary(
  auctionId: string,
  sellerId: string,
): Promise<SellingSummary | null> {
  const sql = getSql();
  const [auction] = await sql<
    { listing_id: string; is_free: boolean; start_price_cents: number }[]
  >`
    select a.listing_id, a.is_free, a.start_price_cents
    from public.auctions a join public.listings l on l.id = a.listing_id
    where a.id = ${auctionId} and l.seller_id = ${sellerId}`;
  if (!auction) return null;
  const [bids, [watch]] = await Promise.all([
    sql<{ bidder_id: string; max_cents: number; created_at: Date }[]>`
      select bidder_id, max_cents, created_at from public.bids
      where auction_id = ${auctionId} order by created_at, id`,
    sql<{ n: number }[]>`
      select count(*)::int as n from public.watches
      where listing_id = ${auction.listing_id} and user_id <> ${sellerId}`,
  ]);
  const { bidders, history } = publicBidHistory(
    { isFree: auction.is_free, startPriceCents: auction.start_price_cents },
    bids.map((b) => ({ bidderId: b.bidder_id, maxCents: b.max_cents, createdAt: b.created_at })),
  );
  return { bidders, watchers: watch?.n ?? 0, history };
}
