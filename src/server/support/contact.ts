import "server-only";
import { CONTACT_EMAIL } from "@/lib/contact";
import { supportEmail, type SupportTopic } from "@/lib/support";
import type { Viewer } from "@/server/auth/session";
import { sendPlainEmail, type EmailOutcome } from "@/server/notify/channels";

/** Mail a member's Help message to our own address, so "Reply" writes straight back to them. */
export async function sendSupportMessage(
  viewer: Viewer,
  topic: SupportTopic,
  message: string,
): Promise<EmailOutcome> {
  const email = supportEmail({
    topic,
    message,
    memberId: viewer.id,
    displayName: viewer.displayName,
    email: viewer.email,
    phoneVerified: viewer.phoneVerified,
    suspended: viewer.suspended,
  });
  return sendPlainEmail(CONTACT_EMAIL, { ...email, replyTo: viewer.email ?? undefined });
}
