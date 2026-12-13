import { formatCents } from "@/lib/money";
import { localDate, formatShortDate } from "@/lib/time";
import { clockTime } from "@/lib/countdown";
import type { SellingSummary as Summary } from "@/server/auctions/mine";

/** The seller's view of their own auction, inside the "Your listing" box. */
export function SellingSummary({
  summary,
  currentPriceCents,
  bidCount,
  unanswered,
  timeZone,
}: {
  summary: Summary;
  currentPriceCents: number;
  bidCount: number;
  unanswered: number;
  timeZone: string;
}) {
  const facts = [
    ["Current bid", bidCount === 0 ? "No bids yet" : formatCents(currentPriceCents)],
    ["Bidders", String(summary.bidders)],
    ["Watching", String(summary.watchers)],
    ["Unanswered questions", String(unanswered)],
  ];
  return (
    <div className="flex flex-col gap-3" data-testid="selling-summary">
      <dl className="grid grid-cols-2 gap-2">
        {facts.map(([label, value]) => (
          <div key={label} className="rounded-lg bg-brand-cream px-3 py-2">
            <dt className="text-[13px] text-brand-ink-muted">{label}</dt>
            <dd className="font-display text-lg font-extrabold text-brand-navy">{value}</dd>
          </div>
        ))}
      </dl>
      {summary.history.length > 0 ? (
        <div>
          <h3 className="text-sm font-bold text-brand-navy">Bid history</h3>
          <ul className="mt-1 flex flex-col divide-y divide-brand-line">
            {summary.history.map((h, i) => (
              <li key={i} className="flex justify-between gap-3 py-1.5 text-sm text-brand-navy">
                <span>
                  {h.bidder}
                  <span className="text-brand-ink-muted">
                    {" "}
                    · {formatShortDate(localDate(h.at, timeZone))}, {clockTime(h.at, timeZone)}
                  </span>
                </span>
                <span className="font-semibold">{formatCents(h.priceCents)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
