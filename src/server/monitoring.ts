import "server-only";
import * as Sentry from "@sentry/nextjs";

/**
 * Errors that must reach a person fast (SPEC M10: "Sentry alerts on errors in closing jobs and
 * webhooks"): a job that ran out of retries, or a Stripe webhook we couldn't handle. Tagged
 * `critical: true` so one Sentry alert rule covers them all (README "Monitoring"). Sentry only
 * runs in production with a DSN; elsewhere this just logs the area and ids.
 */

export type CriticalArea = "closing" | "payments" | "payouts" | "notifications" | "webhook";

export function reportCritical(
  area: CriticalArea,
  error: unknown,
  /** Our ids (auction, order, event); never personal details. */
  ids: Record<string, string | undefined> = {},
): void {
  const err = error instanceof Error ? error : new Error(String(error));
  console.error(`[critical:${area}] ${err.name}`, ids);
  Sentry.captureException(err, {
    level: "error",
    tags: { critical: "true", area },
    contexts: { ids },
  });
}

/** An Inngest `onFailure` handler that reports the job's final failure. */
export function onJobFailure(area: CriticalArea, job: string) {
  return async ({
    error,
    event,
  }: {
    error: Error;
    event: { data?: { event?: { data?: Record<string, unknown> } } };
  }) => {
    const data = event.data?.event?.data ?? {};
    const pick = (k: string) => (typeof data[k] === "string" ? (data[k] as string) : undefined);
    reportCritical(area, error, {
      job,
      auctionId: pick("auctionId"),
      orderId: pick("orderId"),
      dedupeKey: pick("dedupeKey"),
    });
  };
}
