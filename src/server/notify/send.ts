import "server-only";
import { getSql } from "@/db/client";
import { inngest } from "@/inngest/client";
import {
  notificationMessage,
  shouldSend,
  type NotificationData,
  type NotificationKind,
} from "@/lib/notifications";
import { sendEmail, sendPush, type PushTarget } from "./channels";

/**
 * Notifications go out from a background job (retries, never slowing a bid or a page), and each
 * has a dedupe key from our own ids, so a retried job or a repeated event never sends twice.
 */

export type NotifyRequest = { userId: string; dedupeKey: string; data: NotificationData };

/** Queue a notification. If the job server isn't reachable, it's skipped (logged, not thrown). */
export async function notify(requests: NotifyRequest | NotifyRequest[]): Promise<void> {
  const list = Array.isArray(requests) ? requests : [requests];
  if (list.length === 0) return;
  try {
    await inngest.send(
      list.map((r) => ({ id: `notify-${r.dedupeKey}`, name: "notify/send", data: r })),
    );
  } catch {
    console.warn("Couldn't queue notifications (is `pnpm jobs:dev` running?)");
  }
}

export type DeliveryResult = {
  status: "sent" | "duplicate" | "no-user";
  email: string;
  push: number;
};

/** Record the notification once, then email and push it per the member's choices. */
export async function deliverNotification(request: NotifyRequest): Promise<DeliveryResult> {
  const sql = getSql();
  const kind = request.data.kind as NotificationKind;
  const message = notificationMessage(request.data);
  const [user] = await sql<{ email: string | null }[]>`
    select a.email from public.users u join auth.users a on a.id = u.id
    where u.id = ${request.userId}`;
  if (!user) return { status: "no-user", email: "skipped", push: 0 };
  const [row] = await sql<{ id: string }[]>`
    insert into public.notifications (user_id, kind, title, body, url, dedupe_key)
    values (${request.userId}, ${kind}, ${message.title}, ${message.body}, ${message.url},
      ${request.dedupeKey})
    on conflict (dedupe_key) do nothing
    returning id`;
  if (!row) return { status: "duplicate", email: "skipped", push: 0 };

  const [choice] = await sql<{ email: boolean; push: boolean }[]>`
    select email, push from public.notification_settings
    where user_id = ${request.userId} and kind = ${kind}`;

  let emailOutcome = "off";
  if (user.email && shouldSend(kind, "email", choice)) {
    emailOutcome = await sendEmail(user.email, message);
    if (emailOutcome === "sent") {
      await sql`update public.notifications set emailed_at = now() where id = ${row.id}`;
    }
  }

  let pushed = 0;
  if (shouldSend(kind, "push", choice)) {
    const targets = await sql<(PushTarget & { id: string })[]>`
      select id, endpoint, p256dh, auth from public.push_subscriptions
      where user_id = ${request.userId}`;
    for (const t of targets) {
      const outcome = await sendPush(t, message);
      if (outcome === "sent") pushed++;
      if (outcome === "gone") await sql`delete from public.push_subscriptions where id = ${t.id}`;
    }
    if (pushed > 0) {
      await sql`update public.notifications set pushed_at = now() where id = ${row.id}`;
    }
  }
  return { status: "sent", email: emailOutcome, push: pushed };
}

export type RecentNotification = {
  id: string;
  title: string;
  body: string;
  url: string;
  createdAt: Date;
};

/** The member's latest notifications, for the Alerts tab. */
export async function recentNotifications(
  userId: string,
  limit = 20,
): Promise<RecentNotification[]> {
  const rows = await getSql()<
    { id: string; title: string; body: string; url: string; created_at: Date }[]
  >`
    select id, title, body, url, created_at from public.notifications
    where user_id = ${userId} order by created_at desc limit ${limit}`;
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    url: r.url,
    createdAt: r.created_at,
  }));
}
