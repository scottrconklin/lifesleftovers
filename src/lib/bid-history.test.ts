import { describe, expect, it } from "vitest";
import { publicBidHistory } from "./bid-history";

const at = (n: number) => new Date(Date.UTC(2026, 11, 13, 12, n));

describe("publicBidHistory", () => {
  it("names nobody, shows only public prices and leaves out a leader's own raise", () => {
    const { bidders, history } = publicBidHistory({ isFree: false, startPriceCents: 2500 }, [
      { bidderId: "ann", maxCents: 4000, createdAt: at(1) },
      { bidderId: "ann", maxCents: 9000, createdAt: at(2) },
      { bidderId: "bo", maxCents: 3000, createdAt: at(3) },
    ]);
    expect(bidders).toBe(2);
    expect(history).toEqual([
      { bidder: "Bidder 2", priceCents: 3200, at: at(3) },
      { bidder: "Bidder 1", priceCents: 2500, at: at(1) },
    ]);
  });

  it("is empty with no bids", () => {
    expect(publicBidHistory({ isFree: false, startPriceCents: 100 }, [])).toEqual({
      bidders: 0,
      history: [],
    });
  });
});
