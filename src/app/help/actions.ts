"use server";

import { redirect } from "next/navigation";
import { withNext } from "@/lib/next-path";
import { parseSupportMessage } from "@/lib/support";
import { getViewer } from "@/server/auth/session";
import { allow, RATE_LIMITED_MESSAGE } from "@/server/rate-limit";
import { sendSupportMessage } from "@/server/support/contact";

export type SupportState =
  | { status: "idle"; attempt: number }
  | { status: "sent"; attempt: number }
  | { status: "error"; message: string; topic: string; body: string; attempt: number };

/** Members only: the Help page's message to us. */
export async function sendSupportAction(
  previous: SupportState,
  formData: FormData,
): Promise<SupportState> {
  const viewer = await getViewer();
  if (!viewer) redirect(withNext("/sign-in", "/help"));
  const attempt = previous.attempt + 1;
  const topic = String(formData.get("topic") ?? "");
  const body = String(formData.get("message") ?? "");
  const refused = (message: string): SupportState => ({
    status: "error",
    message,
    topic,
    body,
    attempt,
  });

  const parsed = parseSupportMessage(topic, body);
  if (!parsed.ok) return refused(parsed.problem);
  if (!(await allow("supportMessage", viewer.id))) return refused(RATE_LIMITED_MESSAGE);
  if ((await sendSupportMessage(viewer, parsed.topic, parsed.message)) !== "sent") {
    console.warn("A Help message could not be sent");
    return refused("We couldn't send that just now. It's still here: try again in a few minutes.");
  }
  return { status: "sent", attempt };
}
