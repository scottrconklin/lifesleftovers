import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/EmptyState";
import { CardSkeleton, PageCard } from "@/components/PageCard";
import { endsAtLabel } from "@/lib/countdown";
import { formatCents } from "@/lib/money";
import { withNext } from "@/lib/next-path";
import { alertsFor } from "@/server/auctions/alerts";
import { recentNotifications } from "@/server/notify/send";
import { getViewer } from "@/server/auth/session";
import { listingPhotoUrl } from "@/server/images/photo-urls";

export const metadata: Metadata = { title: "Alerts" };

/**
 * The Alerts tab: auctions you've bid on (winning or outbid) and orders waiting on you. Pushed
 * notifications (outbid, ending soon, won…) arrive with Milestone 9.
 */
export default function AlertsPage() {
  return (
    <PageCard title="Alerts">
      <Suspense fallback={<CardSkeleton lines={4} />}>
        <Alerts />
      </Suspense>
    </PageCard>
  );
}

const ORDER_LINE: Record<string, string> = {
  payment_failed: "Your card didn't go through. Fix it to keep your win.",
  offered: "Second chance! It's yours if you still want it.",
  problem_reported: "The buyer reported a problem.",
};

async function Alerts() {
  const viewer = await getViewer();
  if (!viewer) {
    return (
      <EmptyState
        title="Sign in to see your alerts"
        action={{ href: withNext("/sign-in", "/alerts"), label: "Sign in" }}
      >
        Outbid, won and pickup news shows up here once you start bidding.
      </EmptyState>
    );
  }
  const [{ bids, orders, approvals }, recent] = await Promise.all([
    alertsFor(viewer.id),
    recentNotifications(viewer.id),
  ]);
  if (bids.length === 0 && orders.length === 0 && approvals.length === 0 && recent.length === 0) {
    return (
      <EmptyState title="All quiet" action={{ href: "/", label: "Find something to bid on" }}>
        Nothing needs you right now. Bid on something and we&apos;ll keep you posted.
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {approvals.length > 0 ? (
        <section aria-labelledby="alerts-approvals">
          <h2
            id="alerts-approvals"
            className="font-display text-base font-extrabold text-brand-navy"
          >
            Listed for you
          </h2>
          <ul className="mt-2 flex flex-col divide-y divide-brand-line">
            {approvals.map((l) => (
              <Row
                key={l.listingId}
                href={`/listings/${l.listingId}`}
                coverKey={l.coverKey}
                title={l.title}
                line="Check it and approve it to go live."
                urgent
              />
            ))}
          </ul>
        </section>
      ) : null}
      {orders.length > 0 ? (
        <section aria-labelledby="alerts-orders">
          <h2 id="alerts-orders" className="font-display text-base font-extrabold text-brand-navy">
            Waiting on you
          </h2>
          <ul className="mt-2 flex flex-col divide-y divide-brand-line">
            {orders.map((o) => (
              <Row
                key={o.orderId}
                href={`/orders/${o.orderId}`}
                coverKey={o.coverKey}
                title={o.title}
                line={o.needsTime ? "You won! Pick a pickup time." : (ORDER_LINE[o.status] ?? "")}
                urgent
              />
            ))}
          </ul>
        </section>
      ) : null}
      {recent.length > 0 ? (
        <section aria-labelledby="alerts-recent">
          <h2 id="alerts-recent" className="font-display text-base font-extrabold text-brand-navy">
            Recent
          </h2>
          <ul
            className="mt-2 flex flex-col divide-y divide-brand-line"
            data-testid="recent-notifications"
          >
            {recent.map((n) => (
              <li key={n.id}>
                <Link href={n.url} className="flex flex-col py-3">
                  <span className="font-semibold text-brand-navy">{n.title}</span>
                  <span className="text-sm text-brand-ink-muted">{n.body}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {bids.length > 0 ? (
        <section aria-labelledby="alerts-bids">
          <h2 id="alerts-bids" className="font-display text-base font-extrabold text-brand-navy">
            Your bids
          </h2>
          <ul className="mt-2 flex flex-col divide-y divide-brand-line">
            {bids.map((b) => (
              <Row
                key={b.listingId}
                href={`/listings/${b.listingId}`}
                coverKey={b.coverKey}
                title={b.title}
                line={`${b.leading ? "You're winning" : "Outbid!"} · ${formatCents(b.currentPriceCents)} · Ends ${endsAtLabel(b.endsAt, b.timeZone)}`}
                urgent={!b.leading}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Row({
  href,
  coverKey,
  title,
  line,
  urgent,
}: {
  href: string;
  coverKey: string | null;
  title: string;
  line: string;
  urgent?: boolean;
}) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 py-3">
        {coverKey ? (
          // eslint-disable-next-line @next/next/no-img-element -- CDN-sized storage URLs
          <img
            src={listingPhotoUrl(coverKey, "thumb", { square: true })}
            alt=""
            className="size-14 shrink-0 rounded-lg object-cover"
          />
        ) : (
          <span className="size-14 shrink-0 rounded-lg bg-brand-sand" aria-hidden="true" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-brand-navy">{title}</span>
          <span
            className={`block text-sm ${urgent ? "font-semibold text-brand-tomato-deep" : "text-brand-ink-muted"}`}
          >
            {line}
          </span>
        </span>
      </Link>
    </li>
  );
}
