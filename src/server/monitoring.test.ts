import { beforeEach, describe, expect, it, vi } from "vitest";
import { onJobFailure, reportCritical } from "./monitoring";

const captureException = vi.hoisted(() => vi.fn());
vi.mock("@sentry/nextjs", () => ({ captureException }));

describe("critical error reporting", () => {
  beforeEach(() => {
    captureException.mockClear();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("tags errors so one Sentry alert rule catches them all", () => {
    const error = new Error("Stripe is down");
    reportCritical("webhook", error, { eventId: "evt_1" });
    expect(captureException).toHaveBeenCalledWith(error, {
      level: "error",
      tags: { critical: "true", area: "webhook" },
      contexts: { ids: { eventId: "evt_1" } },
    });
  });

  it("reports a job that ran out of retries with its ids, and nothing personal", async () => {
    await onJobFailure(
      "closing",
      "close-auction",
    )({
      error: new Error("deadlock"),
      event: { data: { event: { data: { auctionId: "a1", email: "x@y.z" } } } },
    });
    const [, options] = captureException.mock.calls[0]!;
    expect(options.tags).toEqual({ critical: "true", area: "closing" });
    expect(options.contexts.ids).toEqual({
      job: "close-auction",
      auctionId: "a1",
      orderId: undefined,
      dedupeKey: undefined,
    });
  });
});
