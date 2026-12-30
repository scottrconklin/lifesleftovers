import Link from "next/link";
import { removeQuestionAction } from "@/app/listings/actions";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { marketplaceConfig } from "@/config/marketplace";
import type { QuestionView } from "@/server/listings/questions";
import { AnswerQuestionForm, AskQuestionForm } from "./QuestionForms";
import { ScrollHere } from "./ScrollHere";

/**
 * Questions on the item page: the only way to ask the seller anything before the sale. Askers
 * aren't named. The seller answers waiting questions here (or removes spam); both sides are
 * notified.
 */
export function Questions({
  listingId,
  answered,
  waiting,
  viewer,
  open,
}: {
  listingId: string;
  answered: QuestionView[];
  waiting: QuestionView[];
  viewer: { kind: "signed-out"; signInHref: string } | { kind: "seller" } | { kind: "member" };
  /** The listing is live: questions can be asked and answered. */
  open: boolean;
}) {
  const Q = marketplaceConfig.questions;
  const seller = viewer.kind === "seller";
  if (!open && answered.length === 0) return null;

  return (
    <section aria-labelledby="questions" className="flex flex-col gap-3 rounded-xl bg-white p-4">
      <ScrollHere hash="#questions" />
      <h2
        id="questions"
        className="scroll-mt-20 font-display text-[15px] font-extrabold text-brand-navy"
      >
        Questions{answered.length > 0 ? ` (${answered.length})` : ""}
      </h2>

      {waiting.length > 0 ? (
        <ul
          className="flex flex-col gap-3"
          aria-label={seller ? "Waiting for your answer" : "Your questions"}
        >
          {waiting.map((q) => (
            <li
              key={q.id}
              className="rounded-lg bg-brand-sand/50 p-3"
              data-testid="waiting-question"
            >
              <p className="text-[15px] text-brand-navy">{q.body}</p>
              {seller ? (
                <>
                  <AnswerQuestionForm questionId={q.id} maxLength={Q.answerMaxLength} />
                  <form action={removeQuestionAction} className="mt-1">
                    <input type="hidden" name="questionId" value={q.id} />
                    <SubmitButton
                      pendingLabel="Removing…"
                      variant="link"
                      size="sm"
                      className="px-0"
                    >
                      Remove question
                    </SubmitButton>
                  </form>
                </>
              ) : (
                <p className="mt-1 text-xs text-brand-ink-muted">
                  You asked · waiting for the seller
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {answered.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {answered.map((q) => (
            <li key={q.id} data-testid="answered-question">
              <p className="text-[15px] font-bold text-brand-navy">
                <span className="sr-only">Question: </span>
                {q.body}
              </p>
              <p className="mt-0.5 text-[15px] text-brand-navy">
                <span className="font-bold text-brand-ink-muted">Seller: </span>
                {q.answer}
              </p>
            </li>
          ))}
        </ul>
      ) : open && waiting.length === 0 ? (
        <p className="text-sm text-brand-ink-muted">
          {seller
            ? "No questions yet."
            : "No questions yet. Ask away, everyone will see the answer."}
        </p>
      ) : null}

      {open && viewer.kind === "member" ? (
        <AskQuestionForm listingId={listingId} maxLength={Q.maxLength} />
      ) : null}
      {open && viewer.kind === "signed-out" ? (
        <Link
          href={viewer.signInHref}
          className="inline-flex min-h-11 items-center text-sm font-bold text-brand-navy underline"
        >
          Sign in to ask a question
        </Link>
      ) : null}
    </section>
  );
}
