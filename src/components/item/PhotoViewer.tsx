"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const roundButton =
  "flex size-11 items-center justify-center rounded-full bg-white text-brand-navy disabled:opacity-40";

/**
 * The item's photos, full screen: swipe (or use the arrows) between them, tap one to zoom in and
 * drag around. A native <dialog> for focus handling and Escape to close. Mounted only while open.
 */
export function PhotoViewer({
  photos,
  title,
  startAt,
  onClose,
}: {
  photos: Array<{ id: string; url: string; width: number; height: number }>;
  title: string;
  startAt: number;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(startAt);
  const [zoomedAt, setZoomedAt] = useState<number | null>(null);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    track.current!.scrollLeft = startAt * track.current!.clientWidth;
    // Leaving the page only hides it, and a hidden open dialog would block the next page.
    return () => el.close();
  }, [startAt]);

  const show = (i: number) => {
    const el = track.current!;
    el.scrollLeft = Math.min(photos.length - 1, Math.max(0, i)) * el.clientWidth;
  };

  /** Zoom in on the spot that was tapped (the middle, from a keyboard), or back out. */
  const toggleZoom = (i: number, event: React.MouseEvent<HTMLButtonElement>) => {
    if (zoomedAt === i) return setZoomedAt(null);
    const image = event.currentTarget.querySelector("img")!.getBoundingClientRect();
    const fromPointer = event.detail > 0;
    const x = fromPointer ? (event.clientX - image.left) / image.width : 0.5;
    const y = fromPointer ? (event.clientY - image.top) / image.height : 0.5;
    const pane = event.currentTarget.parentElement!;
    setZoomedAt(i);
    requestAnimationFrame(() => {
      pane.scrollLeft = x * pane.scrollWidth - pane.clientWidth / 2;
      pane.scrollTop = y * pane.scrollHeight - pane.clientHeight / 2;
    });
  };

  return (
    <dialog
      ref={dialog}
      aria-label="Photos, full screen"
      // The close event arrives late: ignore one for a dialog that has since been reopened.
      onClose={() => {
        if (!dialog.current?.open) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") show(index - 1);
        if (e.key === "ArrowRight") show(index + 1);
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-brand-navy p-0"
    >
      <div className="relative h-full w-full">
        <button
          type="button"
          aria-label="Close photos"
          onClick={onClose}
          className={`absolute top-4 right-4 z-10 ${roundButton}`}
        >
          <X aria-hidden="true" className="size-5.5" strokeWidth={2.2} />
        </button>
        <ul
          ref={track}
          className={`flex h-full snap-x snap-mandatory [scrollbar-width:none] ${zoomedAt === null ? "overflow-x-auto" : "overflow-x-hidden"}`}
          onScroll={(e) => {
            const el = e.currentTarget;
            setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
          }}
        >
          {photos.map((p, i) => {
            const zoomed = zoomedAt === i;
            return (
              <li key={p.id} className="h-full w-full shrink-0 snap-center">
                <div
                  className={`h-full w-full overscroll-contain ${zoomed ? "overflow-auto" : "overflow-hidden"}`}
                >
                  <button
                    type="button"
                    aria-label={zoomed ? "Zoom out" : "Zoom in"}
                    onClick={(e) => toggleZoom(i, e)}
                    className={
                      zoomed
                        ? "flex min-h-full w-[250%] cursor-zoom-out items-center"
                        : "flex h-full w-full cursor-zoom-in items-center justify-center"
                    }
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- CDN-sized storage URLs */}
                    <img
                      src={p.url}
                      alt={`${title}, photo ${i + 1} of ${photos.length}, full screen`}
                      width={p.width}
                      height={p.height}
                      className={
                        zoomed ? "h-auto w-full max-w-none" : "h-full w-full object-contain"
                      }
                    />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        {photos.length > 1 ? (
          <div className="absolute right-0 bottom-6 left-0 flex items-center justify-center gap-4">
            <button
              type="button"
              aria-label="Previous photo"
              disabled={index === 0}
              onClick={() => {
                setZoomedAt(null);
                show(index - 1);
              }}
              className={roundButton}
            >
              <ChevronLeft aria-hidden="true" className="size-5.5" />
            </button>
            <span className="rounded-full bg-white px-3 py-1 text-sm font-bold text-brand-navy">
              {index + 1} of {photos.length}
            </span>
            <button
              type="button"
              aria-label="Next photo"
              disabled={index === photos.length - 1}
              onClick={() => {
                setZoomedAt(null);
                show(index + 1);
              }}
              className={roundButton}
            >
              <ChevronRight aria-hidden="true" className="size-5.5" />
            </button>
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
