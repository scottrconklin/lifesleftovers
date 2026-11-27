"use server";

import { refresh } from "next/cache";
import { getSql } from "@/db/client";
import { NOTIFICATION_KINDS, type NotificationKind } from "@/lib/notifications";
import { requireViewer } from "@/server/auth/session";

/** Notification settings and this device's push subscription. Each re-checks who's signed in. */

export async function saveNotificationSettings(formData: FormData): Promise<void> {
  const viewer = await requireViewer("/account");
  const sql = getSql();
  for (const kind of Object.keys(NOTIFICATION_KINDS) as NotificationKind[]) {
    // Receipts always email; only their push can be turned off.
    const email = NOTIFICATION_KINDS[kind].receipt || formData.get(`${kind}:email`) === "on";
    const push = formData.get(`${kind}:push`) === "on";
    await sql`
      insert into public.notification_settings (user_id, kind, email, push)
      values (${viewer.id}, ${kind}, ${email}, ${push})
      on conflict (user_id, kind) do update set email = excluded.email, push = excluded.push`;
  }
  refresh();
}

export type PushSubscriptionInput = { endpoint: string; keys: { p256dh: string; auth: string } };

export async function savePushSubscription(sub: PushSubscriptionInput): Promise<boolean> {
  const viewer = await requireViewer("/account");
  const valid =
    typeof sub?.endpoint === "string" &&
    sub.endpoint.startsWith("https://") &&
    typeof sub.keys?.p256dh === "string" &&
    typeof sub.keys?.auth === "string";
  if (!valid) return false;
  await getSql()`
    insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
    values (${viewer.id}, ${sub.endpoint}, ${sub.keys.p256dh}, ${sub.keys.auth})
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh,
      auth = excluded.auth`;
  return true;
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  const viewer = await requireViewer("/account");
  await getSql()`
    delete from public.push_subscriptions where user_id = ${viewer.id} and endpoint = ${endpoint}`;
}
