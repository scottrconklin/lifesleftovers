import { marketplaceConfig } from "@/config/marketplace";
import type { OrderStatus } from "@/lib/orders";

/**
 * Ratings both ways after pickup (SPEC "Trust"; Decisions log, Nov 21): thumbs up or down with an
 * optional note, shown as "98% positive · 41 ratings". Missed pickups show next to it.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Both sides can rate once the item has changed hands: the buyer tapped "Picked up" (a sale's
 * money is then released; a free item stays "claimed"), or payment protection released the money
 * on its own. Open for a few weeks.
 */
export function canRate(order: {
  status: OrderStatus;
  pickedUpAt: Date | null;
  releasedAt: Date | null;
  now: Date;
}): boolean {
  const since =
    order.status === "released"
      ? (order.pickedUpAt ?? order.releasedAt)
      : order.status === "claimed"
        ? order.pickedUpAt
        : null;
  if (!since) return false;
  return order.now.getTime() - since.getTime() < marketplaceConfig.ratings.openDays * DAY_MS;
}

export type Reputation = { positive: number; total: number; missedPickups: number };

/** "98% positive · 41 ratings", "New seller" before any, plus "1 missed pickup" if any. */
export function reputationLabel(rep: Reputation, newcomer = "New seller"): string {
  const parts: string[] = [];
  if (rep.total === 0) {
    parts.push(newcomer);
  } else {
    const pct = Math.round((rep.positive / rep.total) * 100);
    parts.push(`${pct}% positive · ${rep.total} rating${rep.total === 1 ? "" : "s"}`);
  }
  if (rep.missedPickups > 0) {
    parts.push(`${rep.missedPickups} missed pickup${rep.missedPickups === 1 ? "" : "s"}`);
  }
  return parts.join(" · ");
}
