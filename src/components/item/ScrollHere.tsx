"use client";

import { useEffect, useRef } from "react";

/**
 * Scroll to the surrounding section when the address asks for it (`#hash`). The item page streams
 * in after the browser has already looked for the anchor, so a link from an email lands at the top.
 */
export function ScrollHere({ hash }: { hash: string }) {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (window.location.hash !== hash) return;
    const frame = requestAnimationFrame(() => marker.current?.parentElement?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, [hash]);
  return <span ref={marker} />;
}
