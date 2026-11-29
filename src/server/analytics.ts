import "server-only";
import { observabilityEnabled } from "@/lib/observability/scrub";

/**
 * Product events for the launch dashboard in PostHog (SPEC M11: listings per Closing Night,
 * sell-through, bidders per item, repeat sellers). Sent from the server so they count even when
 * a browser blocks trackers. Only ids, counts and amounts: never names, emails, addresses or
 * phone numbers. Off unless NEXT_PUBLIC_POSTHOG_KEY is set on a production build.
 */

export type ProductEvent =
  | {
      event: "listing_posted";
      properties: {
        closingNightDate: string | null;
        isFree: boolean;
        isLot: boolean;
        firstListing: boolean;
      };
    }
  | { event: "bid_placed"; properties: { auctionId: string; leading: boolean } }
  | {
      event: "auction_closed";
      properties: {
        auctionId: string;
        closingNightDate: string;
        outcome: "sold" | "unsold";
        bids: number;
        bidders: number;
        priceCents: number;
      };
    }
  | { event: "order_paid"; properties: { orderId: string; totalCents: number } };

export async function track(distinctId: string, e: ProductEvent): Promise<void> {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!observabilityEnabled(key)) return;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com";
  try {
    await fetch(`${host.replace(/\/$/, "")}/i/v0/e/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: key,
        event: e.event,
        distinct_id: distinctId,
        properties: { ...e.properties, $process_person_profile: false },
      }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Analytics never gets in the way of a bid or a close.
  }
}
