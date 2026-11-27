import "server-only";
import { getSql } from "@/db/client";
import type { PickupWindow } from "@/lib/listing-options";
import type { OrderStatus } from "@/lib/orders";
import {
  canChangePickupTime,
  findOption,
  pickupOptions,
  releaseAfterPickup,
  type PickupTime,
} from "@/lib/pickup";
import { scheduleOrderCheck } from "@/server/payments/orders";

/**
 * Agreeing on a pickup time (SPEC "Winning and pickup"): the winner picks one of the seller's
 * windows once they've paid (or won a free item's draw). The pick moves payment protection's
 * release to 72 hours after that time (Decisions log, Nov 19).
 */

/** Orders where a pickup is still to be arranged. */
const PICKUP_STATUSES: readonly OrderStatus[] = ["paid", "claimed"];

export type ChooseTimeResult = "saved" | "not-allowed" | "not-offered" | "too-late";

type Deps = { now?: Date };

export async function choosePickupTime(
  orderId: string,
  buyerId: string,
  startsAt: string,
  deps: Deps = {},
): Promise<ChooseTimeResult> {
  const now = deps.now ?? new Date();
  const outcome = await getSql().begin(async (tx) => {
    const [o] = await tx<
      {
        buyer_id: string | null;
        status: OrderStatus;
        refund_requested_at: Date | null;
        pickup_starts_at: Date | null;
        pickup_ends_at: Date | null;
        closing_night_date: string;
        pickup_windows: PickupWindow[] | null;
        time_zone: string;
      }[]
    >`
      select o.buyer_id, o.status, o.refund_requested_at, o.pickup_starts_at, o.pickup_ends_at,
        a.closing_night_date::text as closing_night_date, l.pickup_windows, m.time_zone
      from public.orders o
      join public.auctions a on a.id = o.auction_id
      join public.listings l on l.id = o.listing_id
      join public.metros m on m.id = a.metro_id
      where o.id = ${orderId}
      for update of o`;
    if (!o || o.buyer_id !== buyerId || !PICKUP_STATUSES.includes(o.status)) {
      return { result: "not-allowed" as const };
    }
    const chosen =
      o.pickup_starts_at && o.pickup_ends_at
        ? { startsAt: o.pickup_starts_at, endsAt: o.pickup_ends_at }
        : null;
    if (!canChangePickupTime(chosen, now)) return { result: "too-late" as const };
    const option = findOption(
      pickupOptions({
        closingNightDate: o.closing_night_date,
        windows: o.pickup_windows ?? [],
        timeZone: o.time_zone,
        now,
      }),
      startsAt,
    );
    if (!option) return { result: "not-offered" as const };

    const release =
      o.status === "paid" && !o.refund_requested_at ? releaseAfterPickup(option) : null;
    await tx`
      update public.orders
      set pickup_starts_at = ${option.startsAt}, pickup_ends_at = ${option.endsAt},
        release_after = coalesce(${release}::timestamptz, release_after), reschedule_by = null,
        pickup_reminder_sent_at = null,
        updated_at = ${now}
      where id = ${orderId}`;
    return { result: "saved" as const, release };
  });
  if (outcome.result === "saved" && outcome.release) {
    await scheduleOrderCheck(orderId, outcome.release);
  }
  return outcome.result;
}

/** The times the winner can pick right now (for the order page). */
export function optionsForOrder(
  order: { closingNightDate: string; pickupWindows: PickupWindow[]; timeZone: string },
  now = new Date(),
): PickupTime[] {
  return pickupOptions({
    closingNightDate: order.closingNightDate,
    windows: order.pickupWindows,
    timeZone: order.timeZone,
    now,
  });
}
