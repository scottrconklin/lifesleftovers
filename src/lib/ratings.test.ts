import { describe, expect, it } from "vitest";
import { canRate, reputationLabel } from "./ratings";

const now = new Date("2026-12-10T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000);

describe("canRate", () => {
  it("opens once the item has changed hands", () => {
    expect(
      canRate({ status: "released", pickedUpAt: daysAgo(1), releasedAt: daysAgo(1), now }),
    ).toBe(true);
    // Payment protection released it with no tap: pickup presumably happened.
    expect(canRate({ status: "released", pickedUpAt: null, releasedAt: daysAgo(2), now })).toBe(
      true,
    );
    expect(canRate({ status: "claimed", pickedUpAt: daysAgo(1), releasedAt: null, now })).toBe(
      true,
    );
  });

  it("stays shut before pickup and for undone sales", () => {
    for (const status of ["paid", "problem_reported", "refunded", "cancelled"] as const) {
      expect(canRate({ status, pickedUpAt: null, releasedAt: null, now })).toBe(false);
    }
    expect(canRate({ status: "claimed", pickedUpAt: null, releasedAt: null, now })).toBe(false);
  });

  it("closes 30 days after pickup", () => {
    expect(canRate({ status: "released", pickedUpAt: daysAgo(31), releasedAt: null, now })).toBe(
      false,
    );
  });
});

describe("reputationLabel", () => {
  it("reads as a percentage and a count", () => {
    expect(reputationLabel({ positive: 40, total: 41, missedPickups: 0 })).toBe(
      "98% positive · 41 ratings",
    );
    expect(reputationLabel({ positive: 1, total: 1, missedPickups: 0 })).toBe(
      "100% positive · 1 rating",
    );
  });

  it("welcomes newcomers and shows missed pickups", () => {
    expect(reputationLabel({ positive: 0, total: 0, missedPickups: 0 })).toBe("New seller");
    expect(reputationLabel({ positive: 0, total: 0, missedPickups: 0 }, "New buyer")).toBe(
      "New buyer",
    );
    expect(reputationLabel({ positive: 3, total: 4, missedPickups: 1 })).toBe(
      "75% positive · 4 ratings · 1 missed pickup",
    );
  });
});
