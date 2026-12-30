import { marketplaceConfig } from "@/config/marketplace";

/** Messages sent from the Help page: what's allowed and how the email to us reads. */

export const SUPPORT_TOPICS = [
  "Buying or bidding",
  "Selling",
  "Payment or pickup",
  "Something isn't working",
  "Something else",
] as const;

export type SupportTopic = (typeof SUPPORT_TOPICS)[number];

export type ParsedSupportMessage =
  { ok: true; topic: SupportTopic; message: string } | { ok: false; problem: string };

export function parseSupportMessage(topic: unknown, message: unknown): ParsedSupportMessage {
  const { minLength, maxLength } = marketplaceConfig.support;
  const chosen = SUPPORT_TOPICS.find((t) => t === topic);
  if (!chosen) return { ok: false, problem: "Pick what it's about." };
  const body = typeof message === "string" ? message.replace(/\r\n/g, "\n").trim() : "";
  if (body.length < minLength) {
    return { ok: false, problem: "Tell us a little more, so we can help." };
  }
  if (body.length > maxLength) {
    return { ok: false, problem: `Keep it under ${maxLength} characters.` };
  }
  return { ok: true, topic: chosen, message: body };
}

export function supportEmail(input: {
  topic: SupportTopic;
  message: string;
  memberId: string;
  displayName: string | null;
  email: string | null;
  phoneVerified: boolean;
  suspended: boolean;
}): { subject: string; text: string } {
  const name = input.displayName?.replace(/\s+/g, " ").trim() || "a member";
  const about = [
    `From: ${name}`,
    `Email: ${input.email ?? "none on the account"}`,
    `Member id: ${input.memberId}`,
    `Phone checked: ${input.phoneVerified ? "yes" : "no"}`,
    ...(input.suspended ? ["Account is suspended."] : []),
  ];
  return {
    subject: `Help: ${input.topic} (${name})`,
    text: `${input.message}\n\n---\n${about.join("\n")}\n`,
  };
}
