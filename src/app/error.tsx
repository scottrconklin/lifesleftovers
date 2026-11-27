"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/**
 * Something broke while loading a page (SPEC states: "plain words plus a retry"). Sentry picks
 * the error up in production; nothing personal is shown or logged here.
 */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Page error", error.digest ?? error.name);
  }, [error]);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center gap-3 px-4 py-16 text-center">
      <h1 className="font-display text-2xl font-extrabold text-brand-navy">
        Something went wrong on our end
      </h1>
      <p className="text-brand-ink-muted">
        This page didn&apos;t load. It&apos;s usually a blip; try again in a moment.
      </p>
      <Button onClick={reset} className="mt-2">
        Try again
      </Button>
    </main>
  );
}
