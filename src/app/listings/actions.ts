"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { marketplaceConfig } from "@/config/marketplace";
import { CONTACT_BLOCKED_MESSAGE } from "@/lib/contact-filter";
import { withNext } from "@/lib/next-path";
import { getViewer } from "@/server/auth/session";
import { REPORT_REASONS, reportListing, type ReportReason } from "@/server/listings/reports";
import { shortCodeFor } from "@/server/listings/share-links";
import { findPublicListing } from "@/server/listings/repo";
import { serverEnv } from "@/lib/env";
import {
  answerQuestion,
  askQuestion,
  removeQuestion,
  type AnswerResult,
  type AskResult,
} from "@/server/listings/questions";

/** Public questions on a listing. Each action re-checks who's signed in. */

export type QuestionState = { ok: boolean; message: string; attempt: number } | null;

const Q = marketplaceConfig.questions;

const ASK_MESSAGES: Record<Exclude<AskResult, "asked">, string> = {
  "too-short": "Ask a little more, so the seller knows what you mean.",
  "too-long": `Keep it under ${Q.maxLength} characters.`,
  "contact-details": CONTACT_BLOCKED_MESSAGE,
  "own-listing": "This is your listing. Add a note instead.",
  closed: "Questions are closed: this listing isn't up anymore.",
  "rate-limited": "That's a lot of questions for one hour. Try again a little later.",
  suspended: "This account is suspended, so it can't do that. Existing orders still go ahead.",
};

const ANSWER_MESSAGES: Record<Exclude<AnswerResult, "answered">, string> = {
  "too-short": "Write an answer first.",
  "too-long": `Keep it under ${Q.answerMaxLength} characters.`,
  "contact-details": CONTACT_BLOCKED_MESSAGE,
  "not-allowed": "This question can't be answered anymore.",
};

export async function askQuestionAction(
  prev: QuestionState,
  formData: FormData,
): Promise<QuestionState> {
  const listingId = String(formData.get("listingId") ?? "");
  const viewer = await getViewer();
  if (!viewer) redirect(withNext("/sign-in", `/listings/${listingId}`));
  const attempt = (prev?.attempt ?? 0) + 1;
  const result = await askQuestion({
    listingId,
    askerId: viewer.id,
    body: String(formData.get("body") ?? ""),
  });
  if (result !== "asked") return { ok: false, message: ASK_MESSAGES[result], attempt };
  refresh();
  return { ok: true, message: "Asked! The seller's answer will show here.", attempt };
}

export async function answerQuestionAction(
  prev: QuestionState,
  formData: FormData,
): Promise<QuestionState> {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in");
  const attempt = (prev?.attempt ?? 0) + 1;
  const result = await answerQuestion({
    questionId: String(formData.get("questionId") ?? ""),
    sellerId: viewer.id,
    answer: String(formData.get("answer") ?? ""),
  });
  if (result !== "answered") return { ok: false, message: ANSWER_MESSAGES[result], attempt };
  refresh();
  return { ok: true, message: "Answered. Everyone can see it now.", attempt };
}

export async function removeQuestionAction(formData: FormData): Promise<void> {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in");
  await removeQuestion(String(formData.get("questionId") ?? ""), viewer.id);
  refresh();
}

export type ReportListingState = { ok: boolean; message: string } | null;

const REPORT_MESSAGES = {
  reported: "Thanks. Someone will take a look.",
  already: "You've already reported this one. Thanks.",
  own: "That's your own listing.",
  "not-found": "This listing isn't up anymore.",
  "rate-limited": "That's a lot of reports for one day. Try again tomorrow.",
} as const;

/** "Report this listing": to the admin queue. */
export async function reportListingAction(
  _prev: ReportListingState,
  formData: FormData,
): Promise<ReportListingState> {
  const listingId = String(formData.get("listingId") ?? "");
  const viewer = await getViewer();
  if (!viewer) redirect(withNext("/sign-in", `/listings/${listingId}`));
  const raw = String(formData.get("reason") ?? "");
  const reason = REPORT_REASONS.find((r) => r.slug === raw)?.slug as ReportReason | undefined;
  if (!reason) return { ok: false, message: "Pick what's wrong." };
  const result = await reportListing({
    listingId,
    reporterId: viewer.id,
    reason,
    note: String(formData.get("note") ?? ""),
  });
  return { ok: result === "reported" || result === "already", message: REPORT_MESSAGES[result] };
}

/** The listing's short share link (`/a/7K3Q9`), made on first share. Public listings only. */
export async function shareLinkAction(listingId: string): Promise<string | null> {
  if (!(await findPublicListing(listingId))) return null;
  const code = await shortCodeFor(listingId);
  return code ? new URL(`/a/${code}`, serverEnv().APP_URL).toString() : null;
}
