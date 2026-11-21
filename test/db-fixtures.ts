import { randomUUID } from "node:crypto";
import { getSql } from "@/db/client";
import type { PickupWindow } from "@/lib/listing-options";
import { closeAuction } from "@/server/auctions/closing";
import { placeBid } from "@/server/auctions/service";
import { createFakeGateway } from "@/server/payments/gateway";
import { chargeOrder } from "@/server/payments/orders";
import { encryptAddress } from "@/server/privacy/address-crypto";

/**
 * Members, listings and closed auctions for DB tests (`*.db.test.ts`). Each test file passes its
 * own email domain so its clean-up only touches its own rows. Mock `@/inngest/client` and
 * `@/server/realtime/broadcast` in the test file: closing sends events and broadcasts.
 */

const sql = () => getSql();
const HOUR = 60 * 60 * 1000;

export async function houstonId(): Promise<string> {
  const [m] = await sql()<{ id: string }[]>`select id from public.metros where slug = 'houston'`;
  if (!m) throw new Error("Houston is missing: run `pnpm db:seed`");
  return m.id;
}

export async function member(
  domain: string,
  opts: { card?: boolean; name?: string; zip?: string } = {},
): Promise<string> {
  const id = randomUUID();
  await sql()`
    insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
    values (${id}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      ${id + domain}, now(), now())`;
  await sql()`
    insert into public.users (id, display_name, home_zip)
    values (${id}, ${opts.name ?? "Test"}, ${opts.zip ?? null})`;
  if (opts.card) {
    await sql()`
      insert into public.user_cards (user_id, payment_method_id, fingerprint, brand, last4,
        exp_month, exp_year, is_default)
      values (${id}, ${`fake_pm_${randomUUID()}`}, ${`fp_${id}`}, 'visa', '4242', 12, 2030, true)`;
  }
  return id;
}

export type ClosedAuction = { orderId: string; listingId: string; auctionId: string };

/**
 * A listing whose auction has closed. With `bids` ([bidder, max] in order) it's a sale; a free
 * listing with only `wants` ends in a draw. `street` sets an (encrypted) pickup address.
 */
export async function closedAuction(
  metroId: string,
  seller: string,
  opts: {
    bids?: Array<[string, number]>;
    wants?: string[];
    free?: boolean;
    street?: string | null;
    windows?: PickupWindow[];
    closingNightDate?: string;
  } = {},
): Promise<ClosedAuction> {
  const free = opts.free ?? false;
  const start = free ? 0 : 100;
  const windows = opts.windows ?? [{ dayOffset: 1, block: "evening" }];
  const listingId = randomUUID();
  const auctionId = randomUUID();
  const endsAt = new Date(Date.now() + HOUR);
  const [{ today } = { today: "" }] = await sql()<{ today: string }[]>`
    select (now() at time zone 'America/Chicago')::date::text as today`;
  const date = opts.closingNightDate ?? today;
  const street = opts.street === undefined ? "1234 Elm St" : opts.street;
  await sql()`
    insert into public.listings (id, seller_id, status, title, category, condition, pickup_zip,
      pickup_address_enc, metro_id, is_free, start_price_cents, closing_night_date, posted_at,
      pickup_windows, size_hint)
    values (${listingId}, ${seller}, 'live', 'Test toaster', 'home-kitchen', 'good', '77494',
      ${street ? encryptAddress(street) : null}, ${metroId}, ${free}, ${start}, ${date}, now(),
      ${JSON.stringify(windows)}::text::jsonb, ${free ? "trunk" : null})`;
  await sql()`
    insert into public.auctions (id, listing_id, metro_id, closing_night_date, is_free,
      start_price_cents, current_price_cents, ends_at, scheduled_ends_at)
    values (${auctionId}, ${listingId}, ${metroId}, ${date}, ${free}, ${start}, ${start},
      ${endsAt}, ${endsAt})`;
  for (const [bidder, max] of opts.bids ?? []) {
    await placeBid({ auctionId, bidderId: bidder, maxCents: max, deviceHash: null });
  }
  for (const userId of opts.wants ?? []) {
    await sql()`insert into public.want_taps (auction_id, user_id) values (${auctionId}, ${userId})`;
  }
  await sql()`update public.auctions set ends_at = now() - interval '1 second' where id = ${auctionId}`;
  const closed = await closeAuction(auctionId);
  // A free item's draw also closes as "sold" (price 0, a free_claim order).
  if (closed.kind !== "sold") throw new Error(`expected a sale or a claim, got ${closed.kind}`);
  return { orderId: closed.orderId, listingId, auctionId };
}

/** A sale charged through the fake gateway: status `paid`. */
export async function paidSale(
  metroId: string,
  seller: string,
  buyer: string,
  opts: Parameters<typeof closedAuction>[2] = {},
): Promise<ClosedAuction> {
  const closed = await closedAuction(metroId, seller, { ...opts, bids: [[buyer, 1000]] });
  const result = await chargeOrder(closed.orderId, { gateway: createFakeGateway() });
  if (result.kind !== "paid") throw new Error(`expected paid, got ${result.kind}`);
  return closed;
}

/** Remove everything a test file made (its members' orders, payouts, auth users). */
export async function cleanUpMembers(domain: string): Promise<void> {
  const like = "%" + domain;
  const ids = sql()`select id from auth.users where email like ${like}`;
  await sql()`delete from public.orders where seller_id in (${ids}) or buyer_id in (${ids})`;
  await sql()`delete from public.payouts where seller_id in (${ids})`;
  await sql()`delete from auth.users where email like ${like}`;
}
