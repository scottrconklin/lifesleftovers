import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminSection, AdminShell } from "@/components/admin/AdminShell";
import { CardSkeleton } from "@/components/PageCard";
import { averageLabel, percentLabel, sellThroughLabel } from "@/lib/launch-metrics";
import { formatCents } from "@/lib/money";
import { launchMetrics } from "@/server/admin/metrics";
import { requireAdmin } from "@/server/auth/session";

export const metadata: Metadata = { title: "Launch metrics · Admin", robots: { index: false } };

/** Per Closing Night: listings, sell-through, bidders per item, money, repeat sellers. */
export default function AdminMetricsPage() {
  return (
    <AdminShell current="/admin/metrics" title="Launch metrics">
      <Suspense fallback={<CardSkeleton lines={6} />}>
        <Metrics />
      </Suspense>
    </AdminShell>
  );
}

/** A Closing Night's date ("2026-11-29") as "Sun, Nov 29". */
function nightLabel(date: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

const HEADINGS = [
  "Closing Night",
  "Listings",
  "Sold",
  "Sell-through",
  "Bidders per item",
  "Winning bids",
  "Collected",
  "Sellers",
  "Repeat sellers",
] as const;

async function Metrics() {
  await requireAdmin("/admin/metrics");
  const nights = await launchMetrics();
  return (
    <AdminSection title="The last eight Closing Nights">
      {nights.length === 0 ? (
        <p className="text-[15px] text-brand-navy">
          No Closing Nights yet. Numbers show up here once listings go live.
        </p>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4">
          <table className="w-full min-w-180 text-left text-[15px] text-brand-navy">
            <thead>
              <tr className="border-b border-brand-line-strong text-sm text-brand-ink-muted">
                {HEADINGS.map((h) => (
                  <th key={h} scope="col" className="py-2 pr-4 font-bold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {nights.map((n) => (
                <tr key={n.night} className="border-b border-brand-line" data-testid="metrics-row">
                  <th scope="row" className="py-2 pr-4 font-bold">
                    {nightLabel(n.night)}
                  </th>
                  <td className="py-2 pr-4">
                    {n.items}
                    {n.open > 0 ? (
                      <span className="text-sm text-brand-ink-muted"> ({n.open} still open)</span>
                    ) : null}
                  </td>
                  <td className="py-2 pr-4">{n.sold}</td>
                  <td className="py-2 pr-4">{sellThroughLabel(n.sold, n.unsold)}</td>
                  <td className="py-2 pr-4">{averageLabel(n.avgBidders)}</td>
                  <td className="py-2 pr-4">{formatCents(n.soldCents)}</td>
                  <td className="py-2 pr-4">{formatCents(n.paidCents)}</td>
                  <td className="py-2 pr-4">{n.sellers}</td>
                  <td className="py-2 pr-4">
                    {n.repeatSellers}{" "}
                    <span className="text-sm text-brand-ink-muted">
                      ({percentLabel(n.repeatSellers, n.sellers)})
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-sm text-brand-ink-muted">
        Sell-through counts ended auctions only. Winning bids are final prices; collected is what
        buyers paid (with the buyer&rsquo;s premium, less refunds). A repeat seller had an item on
        an earlier Closing Night. Free items count as listings, at $0.
      </p>
    </AdminSection>
  );
}
