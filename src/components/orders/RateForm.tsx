"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useActionState } from "react";
import { rateOrderAction, type RateState } from "@/app/orders/actions";
import { FormMessage } from "@/components/forms/FormMessage";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { Label } from "@/components/ui/label";

const choice =
  "flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-[10px] border-[1.5px] border-brand-line-strong px-3 text-[15px] font-semibold text-brand-navy has-checked:border-2 has-checked:border-brand-navy has-checked:bg-brand-sand/60 has-focus-visible:ring-3 has-focus-visible:ring-brand-navy/30";

/** "How did it go with Dana?": thumbs up or down, plus an optional public note. */
export function RateForm({
  orderId,
  otherName,
  noteMaxLength,
}: {
  orderId: string;
  otherName: string;
  noteMaxLength: number;
}) {
  const [state, action] = useActionState<RateState, FormData>(rateOrderAction, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="orderId" value={orderId} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[15px] font-bold text-brand-navy">
          How did it go with {otherName}?
        </legend>
        <div className="flex gap-2">
          <label className={choice}>
            <input type="radio" name="rating" value="up" required className="sr-only" />
            <ThumbsUp aria-hidden="true" className="size-5" />
            Thumbs up
          </label>
          <label className={choice}>
            <input type="radio" name="rating" value="down" className="sr-only" />
            <ThumbsDown aria-hidden="true" className="size-5" />
            Thumbs down
          </label>
        </div>
      </fieldset>
      <div>
        <Label htmlFor="rating-note" className="text-[13px] font-bold text-brand-navy">
          A few words (optional, public)
        </Label>
        <textarea
          id="rating-note"
          name="note"
          rows={2}
          maxLength={noteMaxLength}
          className="mt-1 w-full resize-none rounded-[10px] border-[1.5px] border-brand-line-strong bg-white px-3 py-2.5 text-[15px] text-brand-navy outline-none focus-visible:border-brand-navy focus-visible:ring-3 focus-visible:ring-brand-navy/20"
        />
      </div>
      {state ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <SubmitButton pendingLabel="Sending…" className="self-start">
        Send rating
      </SubmitButton>
    </form>
  );
}
