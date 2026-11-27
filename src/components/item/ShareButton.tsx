"use client";

import { Share2 } from "lucide-react";
import { useState, useTransition } from "react";
import { shareLinkAction } from "@/app/listings/actions";
import { Button } from "@/components/ui/button";
import { taggedShareUrl } from "@/lib/utm";

/**
 * "Share": the phone's share sheet where there is one, else copy the short link. Links are tagged
 * (utm_source=share) so we can see what sharing brings in.
 */
export function ShareButton({ listingId, title }: { listingId: string; title: string }) {
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function share() {
    setNote(null);
    start(async () => {
      const link = await shareLinkAction(listingId);
      if (!link) {
        setNote("This one can't be shared right now.");
        return;
      }
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({ title, url: taggedShareUrl(link, "native") });
          return;
        } catch (error) {
          if ((error as Error).name === "AbortError") return; // they closed the sheet
        }
      }
      try {
        await navigator.clipboard.writeText(taggedShareUrl(link, "copy"));
        setNote("Link copied. Paste it anywhere.");
      } catch {
        setNote(taggedShareUrl(link, "copy"));
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        variant="outline"
        className="bg-white"
        onClick={share}
        disabled={pending}
      >
        <Share2 aria-hidden="true" />
        Share
      </Button>
      {note ? (
        <p role="status" className="text-sm break-all text-brand-ink-muted">
          {note}
        </p>
      ) : null}
    </div>
  );
}
