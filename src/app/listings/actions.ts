"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { marketplaceConfig } from "@/config/marketplace";
import { CONTACT_BLOCKED_MESSAGE } from "@/lib/contact-filter";
import { withNext } from "@/lib/next-path";
import { getViewer } from "@/server/auth/session";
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
