import { marketplaceConfig } from "@/config/marketplace";
import type { PickupWindow } from "@/lib/listing-options";
import { addDays, formatShortDate, localDate, localParts, zonedTimeToUtc } from "@/lib/time";

/**
 * Pickup times with no database (SPEC "Winning and pickup"). Sellers offer weekly windows (a day
 * after Closing Night plus a time block); the winner picks one actual time. The same windows a
 * week later cover a late pick or a reschedule after a missed pickup.
 */

export type PickupTime = { startsAt: Date; endsAt: Date };

const HOUR_MS = 60 * 60 * 1000;

/**
 * The times the winner can pick: the seller's windows in the week after Closing Night and the
 * week after that, still at least `minLeadHours` from ending, soonest first.
 */
export function pickupOptions(input: {
  closingNightDate: string;
  windows: readonly PickupWindow[];
  timeZone: string;
  now: Date;
}): PickupTime[] {
  const { blocks, optionWeeks, minLeadHours, maxOptions } = marketplaceConfig.pickup;
  const earliestEnd = input.now.getTime() + minLeadHours * HOUR_MS;
  const seen = new Set<number>();
  const options: PickupTime[] = [];
  for (let week = 0; week < optionWeeks; week++) {
    for (const w of input.windows) {
      const block = blocks[w.block];
      if (!block) continue;
      const date = addDays(input.closingNightDate, w.dayOffset + 7 * week);
      const startsAt = zonedTimeToUtc(date, `${pad(block.startHour)}:00`, input.timeZone);
      const endsAt = zonedTimeToUtc(date, `${pad(block.endHour)}:00`, input.timeZone);
      if (endsAt.getTime() < earliestEnd || seen.has(startsAt.getTime())) continue;
      seen.add(startsAt.getTime());
      options.push({ startsAt, endsAt });
    }
  }
  return options.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()).slice(0, maxOptions);
}

/** Whether `startsAt` (an ISO time from the form) is one of the offered times. */
export function findOption(options: readonly PickupTime[], startsAt: string): PickupTime | null {
  const at = Date.parse(startsAt);
  return Number.isNaN(at) ? null : (options.find((o) => o.startsAt.getTime() === at) ?? null);
}

/** "Tue, Nov 24 · 5–8 PM" in the metro's zone (mockup Won.dc.html). */
export function pickupTimeLabel(time: PickupTime, timeZone: string): string {
  const start = localParts(time.startsAt, timeZone);
  const end = localParts(time.endsAt, timeZone);
  const sameHalf = start.hour < 12 === end.hour < 12;
  const from = sameHalf ? hour(start.hour) : `${hour(start.hour)} ${half(start.hour)}`;
  const to = `${hour(end.hour)} ${half(end.hour)}`;
  return `${formatShortDate(localDate(time.startsAt, timeZone))} · ${from}–${to}`;
}

/**
 * The winner can change the time freely until it starts; after that, a missed pickup goes
 * through "They didn't show" instead.
 */
export function canChangePickupTime(chosen: PickupTime | null, now: Date): boolean {
  return !chosen || now < chosen.startsAt;
}

/** Payment protection: the money goes to the seller this long after the agreed time ends. */
export function releaseAfterPickup(time: PickupTime): Date {
  return new Date(time.endsAt.getTime() + marketplaceConfig.payouts.autoReleaseHours * HOUR_MS);
}

function pad(h: number): string {
  return String(h).padStart(2, "0");
}

function hour(h: number): string {
  return String(h % 12 === 0 ? 12 : h % 12);
}

function half(h: number): string {
  return h < 12 ? "AM" : "PM";
}

// ---------------------------------------------------------------------------------------------
// Missed pickups (SPEC "No-show")

/**
 * "They didn't show": either side can say so once the agreed time has ended, while the order is
 * still waiting on pickup (paid, or a free item's claim) and no refund is under way.
 */
export function canReportNoShow(order: {
  status: string;
  pickupTime: PickupTime | null;
  refundRequested: boolean;
  now: Date;
}): boolean {
  return (
    (order.status === "paid" || order.status === "claimed") &&
    order.pickupTime !== null &&
    !order.refundRequested &&
    order.now >= order.pickupTime.endsAt
  );
}

/** The first miss gets a reschedule; the next one undoes the sale (refund, or the claim ends). */
export function afterMissedPickup(missedBefore: number): "reschedule" | "undo" {
  return missedBefore < marketplaceConfig.pickup.reschedulesAllowed ? "reschedule" : "undo";
}

/** The deadline to pick a new time after a missed pickup. */
export function rescheduleDeadline(now: Date): Date {
  return new Date(now.getTime() + marketplaceConfig.pickup.rescheduleWithinHours * HOUR_MS);
}

/**
 * Free items: two missed pickups pause claiming ("I want it") for 30 days from the latest miss.
 * Returns when the pause ends, or null if they can claim.
 */
export function claimPausedUntil(freeNoShows: readonly Date[], now: Date): Date | null {
  const { noShowsBeforePause, claimPauseDays } = marketplaceConfig.freeItems;
  if (freeNoShows.length < noShowsBeforePause) return null;
  const latest = Math.max(...freeNoShows.map((d) => d.getTime()));
  const until = new Date(latest + claimPauseDays * 24 * HOUR_MS);
  return until > now ? until : null;
}
