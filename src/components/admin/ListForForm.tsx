"use client";

import { useActionState } from "react";
import { startListingForAction, type AdminFormState } from "@/app/admin/list-for/actions";
import { FormMessage } from "@/components/forms/FormMessage";
import { SubmitButton } from "@/components/forms/SubmitButton";

/** The seller's email, then on to the usual sell flow (photos first). */
export function ListForForm() {
  const [state, action] = useActionState<AdminFormState, FormData>(startListingForAction, null);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-sm font-bold text-brand-navy">
        Seller&apos;s email
        <input
          name="email"
          type="email"
          required
          className="h-11 w-80 max-w-full rounded-lg border border-brand-line-strong px-3 font-normal"
        />
      </label>
      <SubmitButton pendingLabel="Starting…">Start a listing for them</SubmitButton>
      {state ? (
        <FormMessage tone={state.ok ? "success" : "error"} className="basis-full">
          {state.message}
        </FormMessage>
      ) : null}
    </form>
  );
}
