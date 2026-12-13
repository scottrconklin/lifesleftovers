"use client";

import { useActionState } from "react";
import { withdrawItem, type WithdrawState } from "@/app/sell/actions";
import { FormMessage } from "@/components/forms/FormMessage";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { Label } from "@/components/ui/label";
import { WITHDRAW_NOTE_MAX, WITHDRAW_REASONS } from "@/lib/withdraw";

const FIELD =
  "w-full rounded-[10px] border-[1.5px] border-brand-line-strong bg-white px-3 text-[15px]";

/**
 * "Withdraw item", closed until tapped so it can't happen by accident. During the auction pass
 * `listingId`; after the sale pass `orderId`, and `refundLabel` if the buyer has paid.
 */
export function WithdrawForm({
  listingId,
  orderId,
  refundLabel,
}: {
  listingId?: string;
  orderId?: string;
  refundLabel?: string | null;
}) {
  const [state, withdraw] = useActionState<WithdrawState, FormData>(withdrawItem, null);
  return (
    <details data-testid="withdraw">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold text-brand-tomato-deep">
        Can&apos;t sell it after all? Withdraw item
      </summary>
      <form action={withdraw} className="flex flex-col gap-2 pt-1">
        {listingId ? <input type="hidden" name="listingId" value={listingId} /> : null}
        {orderId ? <input type="hidden" name="orderId" value={orderId} /> : null}
        <p className="text-[15px] text-brand-navy">
          {orderId
            ? refundLabel
              ? `This calls off the sale and refunds the buyer ${refundLabel}.`
              : "This calls off the sale. Nobody is charged."
            : "This ends the auction with no sale, and we tell everyone who bid or is watching."}{" "}
          It can&apos;t be undone.
        </p>
        <Label htmlFor="withdraw-reason">What happened?</Label>
        <select
          id="withdraw-reason"
          name="reason"
          required
          defaultValue=""
          className={`h-11 ${FIELD}`}
        >
          <option value="" disabled>
            Pick one
          </option>
          {WITHDRAW_REASONS.map((r) => (
            <option key={r.slug} value={r.slug}>
              {r.label}
            </option>
          ))}
        </select>
        <Label htmlFor="withdraw-note">A short note for them (optional)</Label>
        <textarea
          id="withdraw-note"
          name="note"
          rows={2}
          maxLength={WITHDRAW_NOTE_MAX}
          className={`py-2 ${FIELD}`}
        />
        {state ? <FormMessage tone="error">{state.message}</FormMessage> : null}
        <SubmitButton pendingLabel="Withdrawing…" className="self-start">
          Withdraw item
        </SubmitButton>
      </form>
    </details>
  );
}
