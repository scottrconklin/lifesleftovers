"use client";

import { MapPin, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { LocationPicker } from "./LocationPicker";
import { RadiusSlider } from "./RadiusSlider";

export type CurrentLocation = { name: string; detail: string; radiusMiles: number };

/**
 * The location pill and its sheet: a panel under the pill on a computer, a sheet from the bottom
 * on a phone (a native modal dialog, so focus stays inside and Escape closes it). Change the
 * distance or the zip without leaving the page; the page refreshes behind it.
 */
export function LocationMenu({
  label,
  current,
  variant = "pill",
}: {
  label: string;
  current: CurrentLocation | null;
  /** "pill" in the top bar; "button" for a big call to action in a page. */
  variant?: "pill" | "button";
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // The sheet's contents exist only while it's open (one zip field on the page at a time).
  const [open, setOpen] = useState(false);
  const close = useCallback(() => dialog.current?.close(), []);
  useEffect(() => {
    const el = dialog.current;
    if (open && !el?.open) el?.showModal();
    // Close on leaving the page: it stays mounted but hidden, and an open modal would block
    // the next page (see BidSheet).
    return () => el?.close();
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={
          variant === "button"
            ? undefined
            : current
              ? `Browsing near ${label}. Change location`
              : "Set your location"
        }
        className={
          variant === "button"
            ? "inline-flex h-12 shrink-0 items-center gap-2 rounded-xl bg-brand-navy px-5 text-base font-bold text-white hover:bg-brand-navy/90"
            : "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-brand-navy bg-white px-3.5 text-sm font-bold text-brand-navy"
        }
      >
        <MapPin aria-hidden="true" className="size-4" />
        <span className={variant === "button" ? undefined : "max-w-36 truncate"}>{label}</span>
      </button>
      <dialog
        ref={dialog}
        aria-label="Your location"
        onClose={() => setOpen(false)}
        // A click on the dim backdrop (the dialog element itself) closes it.
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-2xl bg-brand-cream p-0 text-brand-navy backdrop:bg-brand-navy/40 md:top-20 md:right-[max(2rem,calc((100vw-72rem)/2))] md:bottom-auto md:left-auto md:w-[26rem] md:rounded-2xl"
      >
        {open ? (
          <div className="flex flex-col gap-4 p-5">
            <div className="flex items-center justify-between">
              <p className="font-display text-lg font-extrabold">Your location</p>
              <button
                type="button"
                onClick={close}
                aria-label="Close"
                className="flex size-11 items-center justify-center rounded-full text-brand-navy"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            {current ? (
              <section className="flex flex-col gap-3 rounded-2xl bg-white p-4">
                <div className="flex items-start gap-2">
                  <MapPin
                    aria-hidden="true"
                    className="mt-1 size-5 shrink-0 text-brand-tomato-strong"
                  />
                  <div>
                    <h2 className="font-display text-lg font-bold">Browsing near {current.name}</h2>
                    <p className="text-sm text-brand-ink-muted">{current.detail}</p>
                  </div>
                </div>
                <RadiusSlider key={current.radiusMiles} radiusMiles={current.radiusMiles} />
                <Link
                  href="/browse"
                  onClick={close}
                  className={buttonVariants({ className: "self-start" })}
                >
                  See auctions near you
                </Link>
              </section>
            ) : null}
            <div className="rounded-2xl bg-white p-4">
              <LocationPicker
                bare
                title={current ? "Somewhere else?" : "Where are you browsing from?"}
                onSaved={close}
              />
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
