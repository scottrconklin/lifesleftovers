import "server-only";
import nodemailer from "nodemailer";
import webpush from "web-push";
import { CONTACT_EMAIL } from "@/lib/contact";
import { serverEnv } from "@/lib/env";
import type { NotificationMessage } from "@/lib/notifications";

/**
 * The two ways a notification goes out: email (Resend in production; SMTP to Mailpit locally) and
 * web push (VAPID). Never log addresses or push endpoints.
 */

export type EmailOutcome = "sent" | "not-configured" | "failed";

/** The email: the brand name, the message and one button, with a plain-text twin. */
export function renderEmail(message: NotificationMessage, appUrl: string) {
  const link = new URL(message.url, appUrl).toString();
  const escape = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const html = `<!doctype html><html><body style="margin:0;background:#F4EBDD;font-family:Arial,sans-serif;color:#1B385B">
<div style="max-width:520px;margin:0 auto;padding:28px 20px">
<img src="${escape(new URL("/email/header", appUrl).toString())}" width="300" height="60" alt="Life's Leftovers" style="display:block;margin:0 0 20px;border:0;width:300px;height:auto;font-size:20px;font-weight:800;color:#1B385B">
<div style="background:#FFFFFF;border-radius:14px;padding:24px">
<h1 style="margin:0 0 10px;font-size:20px;line-height:1.3">${escape(message.title)}</h1>
<p style="margin:0 0 20px;font-size:16px;line-height:1.5">${escape(message.body)}</p>
<a href="${escape(link)}" style="display:inline-block;background:#C43E2A;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">Open it</a>
</div>
<p style="margin:16px 4px 0;font-size:12px;color:#4F5F70">You can change which emails you get in your account settings.</p>
</div></body></html>`;
  const text = `${message.title}\n\n${message.body}\n\n${link}\n\nChange which emails you get in your account settings.`;
  return { html, text };
}

export async function sendEmail(to: string, message: NotificationMessage): Promise<EmailOutcome> {
  const { html, text } = renderEmail(message, serverEnv().APP_URL);
  return deliver({ to, subject: message.title, html, text });
}

/** Words only, with an optional address for "Reply" (the Help page's message to us). */
export async function sendPlainEmail(
  to: string,
  email: { subject: string; text: string; replyTo?: string },
): Promise<EmailOutcome> {
  return deliver({ to, ...email });
}

async function deliver(email: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
}): Promise<EmailOutcome> {
  const env = serverEnv();
  const { replyTo, ...content } = email;
  try {
    if (env.RESEND_API_KEY) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from: env.EMAIL_FROM, ...content, reply_to: replyTo }),
        signal: AbortSignal.timeout(10_000),
      });
      return response.ok ? "sent" : "failed";
    }
    if (!env.SMTP_HOST || !env.SMTP_PORT) return "not-configured";
    const transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: false,
    });
    await transport.sendMail({ from: env.EMAIL_FROM, ...content, replyTo });
    return "sent";
  } catch {
    return "failed";
  }
}

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushOutcome = "sent" | "gone" | "failed" | "not-configured";

/** Send to one subscription. "gone" means the browser unsubscribed: delete it. */
export async function sendPush(
  target: PushTarget,
  message: NotificationMessage,
): Promise<PushOutcome> {
  const env = serverEnv();
  if (!env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return "not-configured";
  try {
    await webpush.sendNotification(
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify(message),
      {
        vapidDetails: {
          subject: env.APP_URL.startsWith("https://") ? env.APP_URL : `mailto:${CONTACT_EMAIL}`,
          publicKey: env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
          privateKey: env.VAPID_PRIVATE_KEY,
        },
        TTL: 60 * 60 * 24,
      },
    );
    return "sent";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    return status === 404 || status === 410 ? "gone" : "failed";
  }
}
