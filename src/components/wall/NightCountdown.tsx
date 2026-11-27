"use client";

import { useServerNow } from "@/lib/client/use-server-clock";

const MINUTE = 60_000;

export function untilParts(now: number, startsAt: number) {
  const left = Math.max(0, startsAt - now);
  const minutes = Math.floor(left / MINUTE);
  return {
    days: Math.floor(minutes / 1440),
    hours: Math.floor(minutes / 60) % 24,
    minutes: minutes % 60,
  };
}

/**
 * "02 DAYS 14 HRS 37 MIN" to Closing Night, from the server clock (mockup Main.dc.html). Shows
 * the server-rendered numbers until the clock syncs, so nothing jumps.
 */
export function NightCountdown({
  startsAt,
  initialNow,
  size = "md",
}: {
  startsAt: string;
  initialNow: string;
  size?: "md" | "lg";
}) {
  const now = useServerNow();
  const parts = untilParts((now ?? new Date(initialNow)).getTime(), Date.parse(startsAt));
  const cells = [
    [parts.days, "DAYS"],
    [parts.hours, size === "lg" ? "HOURS" : "HRS"],
    [parts.minutes, "MIN"],
  ] as const;
  return (
    <div
      className={`flex text-center ${size === "lg" ? "gap-4.5" : "gap-2"}`}
      role="timer"
      aria-label={`${parts.days} days, ${parts.hours} hours and ${parts.minutes} minutes to go`}
    >
      {cells.map(([n, label]) => (
        <div key={label} aria-hidden="true">
          <div
            className={`font-display leading-none font-extrabold tabular-nums ${size === "lg" ? "text-[30px]" : "text-[22px]"}`}
          >
            {String(n).padStart(2, "0")}
          </div>
          <div
            className={`font-bold tracking-wider ${size === "lg" ? "text-[11px]" : "text-[10px]"}`}
          >
            {label}
          </div>
        </div>
      ))}
    </div>
  );
}
