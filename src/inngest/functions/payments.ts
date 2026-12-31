import { marketplaceConfig } from "@/config/marketplace";
import {
  advanceOrder,
  chargeOrder,
  ordersPastDeadline,
  ordersToCharge,
} from "@/server/payments/orders";
import { ordersToTransfer, runPayouts, transferOrder } from "@/server/payments/payouts";
import { onJobFailure } from "@/server/monitoring";
import { attempts } from "../attempts";
import { inngest } from "../client";

const { maxSleepDays } = marketplaceConfig.closingNight;

/** A sale was just closed: charge the winner's saved card (idempotent per order and attempt). */
export const chargeNewOrder = inngest.createFunction(
  {
    id: "charge-order",
    triggers: [{ event: "order/created" }],
    retries: 5,
    onFailure: onJobFailure("payments", "charge-order"),
  },
  async ({ event }) => {
    const orderId = String(event.data.orderId);
    // No step: there's one thing to do, and a retry of the run repeats it safely.
    const result = (await chargeOrder(orderId)).kind;
    return { orderId, result };
  },
);

/**
 * One timer per order deadline: a failed payment's 24 hours, a second-chance offer's 24 hours,
 * payment protection's release. Sleep until it, apply it, and sleep again if the order has a
 * new deadline (M7 moves the release when a pickup time is agreed).
 */
export const orderTimer = inngest.createFunction(
  {
    id: "order-timer",
    triggers: [{ event: "order/check" }],
    retries: 5,
    onFailure: onJobFailure("payments", "order-timer"),
  },
  async ({ event, step }) => {
    const orderId = String(event.data.orderId);
    for (let round = 0; round < 50; round++) {
      const next = await step.run(`advance-${round}`, async () => {
        const r = await advanceOrder(orderId);
        if (!r.wakeAt) return { done: true as const, status: r.status };
        const cap = Date.now() + maxSleepDays * 24 * 60 * 60 * 1000;
        return {
          done: false as const,
          wakeAt: new Date(Math.min(r.wakeAt.getTime(), cap)).toISOString(),
        };
      });
      if (next.done) return { orderId, status: next.status };
      await step.sleepUntil(`until-${round}`, next.wakeAt);
    }
    throw new Error(`order-timer: too many rounds for ${orderId}`);
  },
);

/** The backup for lost events: charges, passed deadlines and transfers still to make. */
export const paymentsSweep = inngest.createFunction(
  {
    id: "payments-sweep",
    triggers: [{ cron: marketplaceConfig.payments.sweepCron }],
    retries: 1,
    onFailure: onJobFailure("payments", "payments-sweep"),
  },
  async () => {
    const tasks = attempts();
    const charged = await tasks.each(ordersToCharge, (id) => chargeOrder(id));
    const advanced = await tasks.each(ordersPastDeadline, (id) => advanceOrder(id));
    const transferred = await tasks.each(ordersToTransfer, (id) => transferOrder(id));
    tasks.finish();
    return { charged, advanced, transferred };
  },
);

/** Weekly: send each seller their cleared money ($15 minimum, or anything held 30 days). */
const { runHourUtc, runWeekdayUtc } = marketplaceConfig.payouts;

export const payoutRun = inngest.createFunction(
  {
    id: "payout-run",
    triggers: [{ cron: `0 ${runHourUtc} * * ${runWeekdayUtc}` }],
    retries: 2,
    onFailure: onJobFailure("payouts", "payout-run"),
  },
  async ({ step }) => step.run("pay-sellers", () => runPayouts()),
);
