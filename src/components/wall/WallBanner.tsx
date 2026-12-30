import { CalendarClock } from "lucide-react";
import Link from "next/link";
import { localParts } from "@/lib/time";
import { NightCountdown } from "./NightCountdown";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "7–9 PM" in the metro's zone. */
function windowLabel(startsAt: Date, endsAt: Date, timeZone: string): string {
  const fmt = (d: Date) => {
    const p = localParts(d, timeZone);
    const h = p.hour % 12 === 0 ? 12 : p.hour % 12;
    return p.minute ? `${h}:${String(p.minute).padStart(2, "0")}` : String(h);
  };
  const half = (d: Date) => (localParts(d, timeZone).hour < 12 ? "AM" : "PM");
  const sameHalf = half(startsAt) === half(endsAt);
  return `${fmt(startsAt)}${sameHalf ? "" : ` ${half(startsAt)}`}–${fmt(endsAt)} ${half(endsAt)}`;
}

/**
 * The mustard Closing Night banner at the top of the wall (navy on mustard, ~6.7:1): the night,
 * how many auctions, and a countdown; once it starts, a link to watch it live.
 */
export function WallBanner({
  night,
  timeZone,
  auctionCount,
  areaName,
  now,
}: {
  night: { startsAt: Date; endsAt: Date };
  timeZone: string;
  auctionCount: number;
  areaName: string | null;
  now: Date;
}) {
  const live = now >= night.startsAt;
  const day = WEEKDAYS[localParts(night.startsAt, timeZone).weekday]!;
  const hours = windowLabel(night.startsAt, night.endsAt, timeZone);
  const auctions = `${auctionCount} ${auctionCount === 1 ? "auction" : "auctions"}`;
  return (
    <section
      aria-label="Closing Night countdown"
      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-brand-mustard px-4 py-3.5 text-brand-navy md:px-6 md:py-4.5"
    >
      <div className="flex items-center gap-2.5 md:gap-3">
        <CalendarClock aria-hidden="true" className="size-6 shrink-0 md:size-7" />
        <div>
          <h2 className="font-display text-[17px] font-extrabold md:text-[22px]">
            {live ? (
              "Closing Night is live"
            ) : (
              <>
                Closing Night<span className="hidden md:inline"> this {day}</span>
              </>
            )}
          </h2>
          <p className="text-[13px] font-medium md:text-sm">
            <span className="md:hidden">
              {day} · {hours} · {auctions}
            </span>
            <span className="hidden md:inline">
              {hours} · one item ends each minute · {auctions}
              {areaName ? ` in the ${areaName} area` : " near you"}
            </span>
          </p>
        </div>
      </div>
      {live ? null : (
        <>
          <span className="md:hidden">
            <NightCountdown
              startsAt={night.startsAt.toISOString()}
              initialNow={now.toISOString()}
            />
          </span>
          <span className="hidden md:block">
            <NightCountdown
              startsAt={night.startsAt.toISOString()}
              initialNow={now.toISOString()}
              size="lg"
            />
          </span>
        </>
      )}
      <Link
        href="/closing-night"
        // Navy, not the tomato primary (mockup DesktopWall.dc.html); phones get it once it's live.
        className={`h-11 items-center rounded-xl bg-brand-navy px-4.5 text-[15px] font-bold text-white hover:bg-brand-navy/90 ${live ? "inline-flex" : "hidden md:inline-flex"}`}
      >
        {live ? "Watch it live" : `Watch it live ${day}`}
      </Link>
    </section>
  );
}
