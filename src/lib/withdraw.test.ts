import { describe, expect, it } from "vitest";
import { canWithdrawOrder, isWithdrawReason, withdrawReasonLabel } from "./withdraw";

describe("withdrawing an item", () => {
  it("is allowed after a sale only up to pickup", () => {
    for (const status of ["paid", "payment_failed", "offered", "claimed"] as const) {
      expect(canWithdrawOrder({ status, pickedUpAt: null })).toBe(true);
    }
    for (const status of [
      "awaiting_payment",
      "problem_reported",
      "released",
      "refunded",
      "cancelled",
    ] as const) {
      expect(canWithdrawOrder({ status, pickedUpAt: null })).toBe(false);
    }
    expect(canWithdrawOrder({ status: "claimed", pickedUpAt: new Date() })).toBe(false);
  });

  it("takes only the listed reasons", () => {
    expect(isWithdrawReason("damaged")).toBe(true);
    expect(isWithdrawReason("price too low")).toBe(false);
    expect(withdrawReasonLabel("lost_or_stolen")).toBe("It was lost or stolen");
  });
});
