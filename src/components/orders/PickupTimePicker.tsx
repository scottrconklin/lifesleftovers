"use client";

import { useActionState, useState } from "react";
import { choosePickupTimeAction, type PickupTimeState } from "@/app/orders/actions";
import { FormMessage } from "@/components/forms/FormMessage";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { Button } from "@/components/ui/button";

export type PickupChoice = { startsAt: string; label: string };

/**
 * "Pick a time {seller} offered" (mockup Won.dc.html): the seller's windows as real dates, one
 * to pick. Once picked, it shows the time with "Change time" until the time starts.
 */
export function PickupTimePicker({
  orderId,
  sellerName,
  options,
  chosen,
  canChange,
}: {
  orderId: string;
  sellerName: string;
  options: PickupChoice[];
  chosen: PickupChoice | null;
  canChange: boolean;
}) {
  const [editing, setEditing] = useState(chosen === null);
  const [state, action] = useActionState<PickupTimeState, FormData>(choosePickupTimeAction, null);

  if (chosen && !editing) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-[15px] text-brand-navy" data-testid="pickup-time">
          <span className="block text-sm font-bold">Pickup time</span>
          {chosen.label}
        </p>
        {canChange && options.length > 0 ? (
          <Button
            type="button"
            variant="outline"
            className="self-start bg-white"
            onClick={() => setEditing(true)}
          >
            Change time
          </Button>
        ) : null}
      </div>
    );
  }

  if (options.length === 0) {
    return (
      <p className="text-[15px] text-brand-navy">
        None of {sellerName}&apos;s pickup times are left. Message them to pick a time.
      </p>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="orderId" value={orderId} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[15px] font-bold text-brand-navy">
          Pick a time {sellerName} offered
        </legend>
        {options.map((o, i) => (
          <label
            key={o.startsAt}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[10px] border-[1.5px] border-brand-line-strong px-3 text-[15px] text-brand-navy has-checked:border-2 has-checked:border-brand-navy has-checked:font-bold"
          >
            <input
              type="radio"
              name="startsAt"
              value={o.startsAt}
              defaultChecked={chosen ? chosen.startsAt === o.startsAt : i === 0}
              className="accent-brand-navy"
            />
            {o.label}
          </label>
        ))}
      </fieldset>
      {state ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingLabel="Saving…">Confirm time</SubmitButton>
        {chosen ? (
          <Button
            type="button"
            variant="outline"
            className="bg-white"
            onClick={() => setEditing(false)}
          >
            Keep {chosen.label.split(" · ")[0]}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
