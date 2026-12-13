import { applyBid, type AuctionState } from "./bidding";

/**
 * A seller's view of the bidding: who (as "Bidder 1", "Bidder 2", never a name), when, and the
 * public price after each bid. Stored bids hold each bidder's secret maximum, so the price is
 * worked out by replaying them through the bidding rules, and a leader raising their own maximum
 * (which changes nothing in public) is left out.
 */

export type StoredBid = { bidderId: string; maxCents: number; createdAt: Date };
export type BidHistoryEntry = { bidder: string; priceCents: number; at: Date };

/** `bids` oldest first; the history comes back newest first. */
export function publicBidHistory(
  auction: { isFree: boolean; startPriceCents: number },
  bids: StoredBid[],
): { bidders: number; history: BidHistoryEntry[] } {
  let state: AuctionState = {
    ...auction,
    currentPriceCents: auction.startPriceCents,
    highBidderId: null,
    highMaxCents: null,
    bidCount: 0,
  };
  const labels = new Map<string, string>();
  const history: BidHistoryEntry[] = [];
  for (const bid of bids) {
    if (!labels.has(bid.bidderId)) labels.set(bid.bidderId, `Bidder ${labels.size + 1}`);
    const result = applyBid(state, bid.bidderId, bid.maxCents);
    if (!result.ok) continue;
    state = result.state;
    if (result.raisedOwnMax) continue;
    history.push({
      bidder: labels.get(bid.bidderId)!,
      priceCents: state.currentPriceCents,
      at: bid.createdAt,
    });
  }
  return { bidders: labels.size, history: history.reverse() };
}
