import { marketplaceConfig } from "@/config/marketplace";
import { sendEndingSoon, sendPickupReminders } from "@/server/notify/sweeps";
import { deliverNotification, type NotifyRequest } from "@/server/notify/send";
import { pruneRateLimits } from "@/server/rate-limit";
import { onJobFailure } from "@/server/monitoring";
import { attempts } from "../attempts";
import { inngest } from "../client";

/** Send one notification (email and push). Retries are safe: delivery is deduplicated. */
export const sendNotification = inngest.createFunction(
  {
    id: "send-notification",
    triggers: [{ event: "notify/send" }],
    retries: 4,
    onFailure: onJobFailure("notifications", "send-notification"),
  },
  // No step: there's one thing to do, and a retry of the run repeats it safely.
  async ({ event }) => deliverNotification(event.data as NotifyRequest),
);

/** Every 10 minutes: "ends in an hour" and pickup reminders that are due. */
export const notificationSweep = inngest.createFunction(
  {
    id: "notification-sweep",
    triggers: [{ cron: marketplaceConfig.notifications.sweepCron }],
    retries: 1,
    onFailure: onJobFailure("notifications", "notification-sweep"),
  },
  async () => {
    const tasks = attempts();
    const endingSoon = await tasks.run(() => sendEndingSoon());
    const pickups = await tasks.run(() => sendPickupReminders());
    const pruned = await tasks.run(() => pruneRateLimits());
    tasks.finish();
    return { endingSoon, pickups, pruned };
  },
);
