"use client";

import { useActionState } from "react";
import {
  answerQuestionAction,
  askQuestionAction,
  type QuestionState,
} from "@/app/listings/actions";
import { FormMessage } from "@/components/forms/FormMessage";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { Label } from "@/components/ui/label";

const textarea =
  "w-full resize-none rounded-[10px] border-[1.5px] border-brand-line-strong bg-white px-3 py-2.5 text-[15px] text-brand-navy outline-none focus-visible:border-brand-navy focus-visible:ring-3 focus-visible:ring-brand-navy/20";

/** "Ask a question": public, so no contact details (the filter says so plainly). */
export function AskQuestionForm({
  listingId,
  maxLength,
}: {
  listingId: string;
  maxLength: number;
}) {
  const [state, action] = useActionState<QuestionState, FormData>(askQuestionAction, null);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="listingId" value={listingId} />
      <Label htmlFor="question-body" className="text-[13px] font-bold text-brand-navy">
        Ask the seller a question
      </Label>
      <textarea
        // A fresh box after each successful question.
        key={state?.ok ? state.attempt : "draft"}
        id="question-body"
        name="body"
        required
        rows={2}
        maxLength={maxLength}
        className={textarea}
        aria-describedby="question-hint"
      />
      <p id="question-hint" className="text-xs text-brand-ink-muted">
        Everyone can see questions and answers. No phone numbers or emails.
      </p>
      {state ? (
        <FormMessage tone={state.ok ? "success" : "error"}>{state.message}</FormMessage>
      ) : null}
      <SubmitButton pendingLabel="Asking…" variant="outline" className="self-start bg-white">
        Ask
      </SubmitButton>
    </form>
  );
}

/** The seller's answer box under a waiting question. */
export function AnswerQuestionForm({
  questionId,
  maxLength,
}: {
  questionId: string;
  maxLength: number;
}) {
  const [state, action] = useActionState<QuestionState, FormData>(answerQuestionAction, null);
  const id = `answer-${questionId}`;
  return (
    <form action={action} className="mt-2 flex flex-col gap-2">
      <input type="hidden" name="questionId" value={questionId} />
      <Label htmlFor={id} className="sr-only">
        Your answer
      </Label>
      <textarea
        id={id}
        name="answer"
        required
        rows={2}
        maxLength={maxLength}
        placeholder="Your answer (everyone will see it)"
        className={textarea}
      />
      {state && !state.ok ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <SubmitButton pendingLabel="Saving…" size="sm" className="self-start">
        Answer
      </SubmitButton>
    </form>
  );
}
