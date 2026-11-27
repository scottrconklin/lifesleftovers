"use client";

import { Flag } from "lucide-react";
import { useActionState, useState } from "react";
import { reportListingAction, type ReportListingState } from "@/app/listings/actions";
import { FormMessage } from "@/components/forms/FormMessage";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { Button } from "@/components/ui/button";

/** "Report this listing" (SPEC "Listing moderation"): a reason, an optional note, to the admin queue. */
export function ReportListing({
  listingId,
  reasons,
}: {
  listingId: string;
  reasons: ReadonlyArray<{ slug: string; label: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<ReportListingState, FormData>(reportListingAction, null);
  if (state?.ok) return <FormMessage tone="success">{state.message}</FormMessage>;
  if (!open) {
    return (
      <Button
        type="button"
        variant="ghost"
        className="self-start px-0 text-sm text-brand-ink-muted"
        onClick={() => setOpen(true)}
      >
        <Flag aria-hidden="true" />
        Report this listing
      </Button>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-2 rounded-xl bg-white p-4">
      <input type="hidden" name="listingId" value={listingId} />
      <fieldset className="flex flex-col">
        <legend className="mb-1 text-sm font-bold text-brand-navy">What&apos;s wrong?</legend>
        {reasons.map((r, i) => (
          <label
            key={r.slug}
            className="flex min-h-11 items-center gap-2.5 text-[15px] text-brand-navy"
          >
            <input
              type="radio"
              name="reason"
              value={r.slug}
              defaultChecked={i === 0}
              className="size-4.5 accent-brand-navy"
            />
            {r.label}
          </label>
        ))}
      </fieldset>
      <label htmlFor="report-note" className="text-sm font-bold text-brand-navy">
        Anything else? (optional)
      </label>
      <textarea
        id="report-note"
        name="note"
        rows={2}
        maxLength={500}
        className="rounded-lg border border-brand-line-strong px-3 py-2 text-[15px] text-brand-navy"
      />
      {state && !state.ok ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingLabel="Sending…">Send report</SubmitButton>
        <Button type="button" variant="outline" className="bg-white" onClick={() => setOpen(false)}>
          Never mind
        </Button>
      </div>
    </form>
  );
}
