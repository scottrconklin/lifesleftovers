"use client";

import { Share2 } from "lucide-react";
import { useState, useTransition } from "react";
import { shareLinkAction } from "@/app/listings/actions";
import { taggedShareUrl } from "@/lib/utm";

/**
 * The share icon beside the heart on an item's photo. On a phone it opens the share sheet; on a
 * computer it copies the short link (desktop share dialogs are clunky) and says so. Links are
 * tagged (utm_source=share) so we can see what sharing brings in.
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
      const phone = window.matchMedia("(pointer: coarse)").matches;
      if (phone && typeof navigator.share === "function") {
        try {
          await navigator.share({ title, url: taggedShareUrl(link, "native") });
          return;
        } catch (error) {
          if ((error as Error).name === "AbortError") return; // they closed the sheet
        }
      }
      try {
        await navigator.clipboard.writeText(taggedShareUrl(link, "copy"));
        setNote("Link copied");
        window.setTimeout(() => setNote(null), 4000);
      } catch {
        setNote(taggedShareUrl(link, "copy"));
      }
    });
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Share this item"
        onClick={share}
        disabled={pending}
        className="flex size-11 items-center justify-center rounded-full bg-white text-brand-navy"
      >
        <Share2 aria-hidden="true" className="size-5" />
      </button>
      <p
        role="status"
        className={
          note
            ? "absolute top-13 right-0 max-w-64 rounded-lg bg-brand-navy px-3 py-2 text-sm font-semibold break-all whitespace-nowrap text-white"
            : "sr-only"
        }
      >
        {note}
      </p>
    </div>
  );
}
