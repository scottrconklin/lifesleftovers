import "server-only";
import { getSql } from "@/db/client";

/**
 * The launch numbers (SPEC M11), per Closing Night, straight from the database: listings, sold,
 * sell-through, bidders per item, winning bids, money collected, sellers and repeat sellers.
 * Works locally and costs nothing; PostHog gets the same moments as events in production.
 */
export type NightMetrics = {
  night: string;
  items: number;
  open: number;
  sold: number;
  unsold: number;
  avgBidders: number;
  soldCents: number;
  paidCents: number;
  sellers: number;
  repeatSellers: number;
};

export async function launchMetrics(nights = 8): Promise<NightMetrics[]> {
  const rows = await getSql()<
    {
      night: string;
      items: number;
      open: number;
      sold: number;
      unsold: number;
      avg_bidders: number;
      sold_cents: number;
      paid_cents: number;
      sellers: number;
      repeat_sellers: number;
    }[]
  >`
    with a as (
      select a.id, a.closing_night_date as night, a.status, a.current_price_cents, l.seller_id,
        (select count(distinct b.bidder_id) from public.bids b where b.auction_id = a.id)
          as bidders,
        (select coalesce(sum(o.total_cents), 0) from public.orders o
          where o.auction_id = a.id and o.paid_at is not null and o.status <> 'refunded')
          as paid_cents,
        exists (
          select 1 from public.auctions e join public.listings el on el.id = e.listing_id
          where el.seller_id = l.seller_id and e.closing_night_date < a.closing_night_date
            and e.status <> 'cancelled'
        ) as repeat_seller
      from public.auctions a join public.listings l on l.id = a.listing_id
      where a.status <> 'cancelled'
    )
    select night::text as night,
      count(*)::int as items,
      (count(*) filter (where status in ('open', 'closing')))::int as open,
      (count(*) filter (where status = 'sold'))::int as sold,
      (count(*) filter (where status = 'unsold'))::int as unsold,
      coalesce(avg(bidders), 0)::float8 as avg_bidders,
      coalesce(sum(current_price_cents) filter (where status = 'sold'), 0)::int as sold_cents,
      coalesce(sum(paid_cents), 0)::int as paid_cents,
      count(distinct seller_id)::int as sellers,
      (count(distinct seller_id) filter (where repeat_seller))::int as repeat_sellers
    from a
    group by night
    order by night desc
    limit ${nights}`;
  return rows.map((r) => ({
    night: r.night,
    items: r.items,
    open: r.open,
    sold: r.sold,
    unsold: r.unsold,
    avgBidders: r.avg_bidders,
    soldCents: r.sold_cents,
    paidCents: r.paid_cents,
    sellers: r.sellers,
    repeatSellers: r.repeat_sellers,
  }));
}
