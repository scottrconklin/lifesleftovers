import { beforeEach, describe, expect, it, vi } from "vitest";
import { functions } from "./index";

/**
 * The scheduled jobs run all month with nobody on the site, and Inngest bills every run and every
 * step. These hold the sweeps to one execution a run.
 */

type Fn = {
  options: { id: string; triggers: { cron?: string }[] };
  handler: (context: { step: unknown }) => Promise<unknown>;
};

const work = vi.hoisted(() => ({
  overdueAuctionIds: vi.fn(),
  closeAuction: vi.fn(),
  ordersToCharge: vi.fn(),
  chargeOrder: vi.fn(),
  ordersPastDeadline: vi.fn(),
  advanceOrder: vi.fn(),
  ordersToTransfer: vi.fn(),
  transferOrder: vi.fn(),
  runPayouts: vi.fn(),
  sendEndingSoon: vi.fn(),
  sendPickupReminders: vi.fn(),
  pruneRateLimits: vi.fn(),
}));

vi.mock("../client", () => ({
  inngest: {
    createFunction: (options: Fn["options"], handler: Fn["handler"]) => ({ options, handler }),
  },
}));
vi.mock("@/server/auctions/closing", () => work);
vi.mock("@/server/payments/orders", () => work);
vi.mock("@/server/payments/payouts", () => work);
vi.mock("@/server/notify/sweeps", () => work);
vi.mock("@/server/notify/send", () => ({ deliverNotification: vi.fn() }));
vi.mock("@/server/rate-limit", () => work);
vi.mock("@/server/monitoring", () => ({ onJobFailure: () => () => {} }));

const all = functions as unknown as Fn[];
const sweep = (id: string) => all.find((f) => f.options.id === id)!;

const noSteps = new Proxy(
  {},
  {
    get: (_, name) => () => {
      throw new Error(`a sweep used step.${String(name)}`);
    },
  },
);

beforeEach(() => {
  for (const mock of Object.values(work)) mock.mockReset();
  work.overdueAuctionIds.mockResolvedValue(["a1", "a2"]);
  work.ordersToCharge.mockResolvedValue(["o1"]);
  work.ordersPastDeadline.mockResolvedValue(["o2"]);
  work.ordersToTransfer.mockResolvedValue(["o3"]);
});

describe("scheduled sweeps", () => {
  it("closes overdue auctions in the one run", async () => {
    await expect(sweep("close-overdue-auctions").handler({ step: noSteps })).resolves.toEqual({
      closed: 2,
    });
    expect(work.closeAuction.mock.calls).toEqual([["a1"], ["a2"]]);
  });

  it("charges, advances and transfers in the one run", async () => {
    await expect(sweep("payments-sweep").handler({ step: noSteps })).resolves.toEqual({
      charged: 1,
      advanced: 1,
      transferred: 1,
    });
    expect(work.chargeOrder).toHaveBeenCalledWith("o1");
    expect(work.advanceOrder).toHaveBeenCalledWith("o2");
    expect(work.transferOrder).toHaveBeenCalledWith("o3");
  });

  it("sends reminders and prunes in the one run", async () => {
    await sweep("notification-sweep").handler({ step: noSteps });
    expect(work.sendEndingSoon).toHaveBeenCalledOnce();
    expect(work.sendPickupReminders).toHaveBeenCalledOnce();
    expect(work.pruneRateLimits).toHaveBeenCalledOnce();
  });

  it("finishes the rest when one item fails, then fails the run", async () => {
    work.closeAuction.mockRejectedValueOnce(new Error("locked"));
    await expect(sweep("close-overdue-auctions").handler({ step: noSteps })).rejects.toThrow(
      "1 sweep task(s) failed; first: locked",
    );
    expect(work.closeAuction).toHaveBeenCalledTimes(2);
  });

  it("still advances and transfers when finding charges fails", async () => {
    work.ordersToCharge.mockRejectedValueOnce(new Error("timeout"));
    await expect(sweep("payments-sweep").handler({ step: noSteps })).rejects.toThrow("timeout");
    expect(work.advanceOrder).toHaveBeenCalledOnce();
    expect(work.transferOrder).toHaveBeenCalledOnce();
  });

  it("leaves most of Inngest's free 50,000 executions a month for real activity", () => {
    const runsPerMonth = (cron: string) => {
      const minutes = /^\*\/(\d+) \* \* \* \*$/.exec(cron)?.[1];
      if (minutes) return (60 / Number(minutes)) * 24 * 31;
      // Once a week, and its one step: at most five Mondays.
      if (/^\d+ \d+ \* \* \d$/.test(cron)) return 5 * 2;
      throw new Error(`Teach this test the schedule "${cron}"`);
    };
    const idle = all
      .flatMap((f) => f.options.triggers)
      .reduce((sum, t) => sum + (t.cron ? runsPerMonth(t.cron) : 0), 0);
    expect(idle).toBeLessThan(20_000);
  });
});
