import { describe, expect, it } from "vitest";
import { nextPayout, nextRunAfter, salesToPay } from "./payouts";

const at = (iso: string) => new Date(iso);
/** Paid and released on the same day. */
const sale = (cents: number, day: string) => ({
  cents,
  paidAt: at(`${day}T15:00:00Z`),
  releasedAt: at(`${day}T18:00:00Z`),
});

describe("what a payout run sends", () => {
  const run = at("2027-01-11T15:00:00Z");

  it("sends the oldest sales that fit what has cleared", () => {
    const sales = [sale(2000, "2027-01-01"), sale(800, "2027-01-02")];
    expect(salesToPay(sales, 2000, run)).toEqual([sales[0]]);
    expect(salesToPay(sales, 2800, run)).toEqual(sales);
    expect(salesToPay(sales, 0, run)).toEqual([]);
  });

  it("holds less than $15, but never past 30 days", () => {
    expect(salesToPay([sale(900, "2027-01-01")], 900, run)).toEqual([]);
    const overdue = [sale(900, "2026-12-11")];
    expect(salesToPay(overdue, 900, run)).toEqual(overdue);
    // Overdue but not cleared: there's nothing to send yet.
    expect(salesToPay(overdue, 0, run)).toEqual([]);
  });
});

describe("the expected payout date", () => {
  const base = { availableCents: 0, pending: [], lastPayoutAt: null };

  it("runs on Mondays at 15:00 UTC", () => {
    expect(nextRunAfter(at("2026-12-31T20:00:00Z"))).toEqual(at("2027-01-04T15:00:00Z"));
    expect(nextRunAfter(at("2027-01-04T14:59:00Z"))).toEqual(at("2027-01-04T15:00:00Z"));
    expect(nextRunAfter(at("2027-01-04T15:00:00Z"))).toEqual(at("2027-01-11T15:00:00Z"));
  });

  it("is the first Monday after the money clears", () => {
    expect(
      nextPayout({
        ...base,
        now: at("2026-12-31T20:00:00Z"),
        sales: [sale(1800, "2026-12-31")],
        pending: [{ cents: 1800, availableOn: at("2027-01-07T00:00:00Z") }],
      }),
    ).toEqual({ date: at("2027-01-11T15:00:00Z"), cents: 1800 });
  });

  it("is the first Monday after 30 days for a small balance", () => {
    expect(
      nextPayout({
        ...base,
        now: at("2027-01-02T00:00:00Z"),
        sales: [sale(900, "2027-01-01")],
        availableCents: 900,
      }),
    ).toEqual({ date: at("2027-02-01T15:00:00Z"), cents: 900 });
  });

  it("waits a week after the last payout", () => {
    expect(
      nextPayout({
        ...base,
        now: at("2027-01-11T16:00:00Z"),
        lastPayoutAt: at("2027-01-11T15:00:00Z"),
        sales: [sale(2000, "2027-01-01")],
        availableCents: 2000,
      }),
    ).toEqual({ date: at("2027-01-18T15:00:00Z"), cents: 2000 });
  });

  it("has no date with nothing to send", () => {
    expect(nextPayout({ ...base, now: at("2027-01-01T00:00:00Z"), sales: [] })).toBeNull();
  });
});
