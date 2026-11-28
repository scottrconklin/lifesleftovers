import { marketplaceConfig } from "@/config/marketplace";
import { sendEndingSoon, sendPickupReminders } from "@/server/notify/sweeps";
import { deliverNotification, type NotifyRequest } from "@/server/notify/send";
import { pruneRateLimits } from "@/server/rate-limit";
import { onJobFailure } from "@/server/monitoring";
import { inngest } from "../client";

/** Send one notification (email and push). Retries are safe: delivery is deduplicated. */
export const sendNotification = inngest.createFunction(
  {
    id: "send-notification",
    triggers: [{ event: "notify/send" }],
    retries: 4,
    onFailure: onJobFailure("notifications", "send-notification"),
  },
  async ({ event, step }) =>
    step.run("deliver", () => deliverNotification(event.data as NotifyRequest)),
);

/** Every 10 minutes: "ends in an hour" and pickup reminders that are due. */
export const notificationSweep = inngest.createFunction(
  {
    id: "notification-sweep",
    triggers: [{ cron: marketplaceConfig.notifications.sweepCron }],
    onFailure: onJobFailure("notifications", "notification-sweep"),
  },
  async ({ step }) => {
    const endingSoon = await step.run("ending-soon", () => sendEndingSoon());
    const pickups = await step.run("pickup-reminders", () => sendPickupReminders());
    const pruned = await step.run("prune-rate-limits", () => pruneRateLimits());
    return { endingSoon, pickups, pruned };
  },
);
