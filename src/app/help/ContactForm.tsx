"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/forms/FormMessage";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { Label } from "@/components/ui/label";
import { marketplaceConfig } from "@/config/marketplace";
import { SUPPORT_TOPICS } from "@/lib/support";
import { sendSupportAction, type SupportState } from "./actions";

const FIELD = "rounded-lg border border-brand-line-strong bg-white px-3 text-base text-brand-navy";

export function ContactForm() {
  const [state, send] = useActionState<SupportState, FormData>(sendSupportAction, {
    status: "idle",
    attempt: 0,
  });
  const failed = state.status === "error" ? state : null;

  return (
    <div className="flex flex-col gap-4">
      {state.status === "sent" ? (
        <FormMessage tone="success">Sent. We&apos;ll write back to your email.</FormMessage>
      ) : null}
      {/* Remounted after each try: empty once sent, filled in again if it was refused. */}
      <form key={state.attempt} action={send} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-2">
          <Label htmlFor="support-topic">What&apos;s it about?</Label>
          <select
            id="support-topic"
            name="topic"
            required
            defaultValue={failed?.topic ?? ""}
            className={`h-11 ${FIELD}`}
          >
            <option value="" disabled>
              Choose one
            </option>
            {SUPPORT_TOPICS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="support-message">Your message</Label>
          <textarea
            id="support-message"
            name="message"
            required
            rows={6}
            maxLength={marketplaceConfig.support.maxLength}
            defaultValue={failed?.body ?? ""}
            className={`py-2 ${FIELD}`}
          />
        </div>
        {failed ? <FormMessage tone="error">{failed.message}</FormMessage> : null}
        <SubmitButton pendingLabel="Sending…" size="lg" className="self-start">
          Send message
        </SubmitButton>
      </form>
    </div>
  );
}
