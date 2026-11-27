import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminSection, AdminShell } from "@/components/admin/AdminShell";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { CardSkeleton } from "@/components/PageCard";
import { dateTimeLabel } from "@/lib/order-copy";
import { formatCents } from "@/lib/money";
import { marketplaceConfig } from "@/config/marketplace";
import { moderationQueue } from "@/server/admin/queue";
import { requireAdmin } from "@/server/auth/session";
import { listingPhotoUrl } from "@/server/images/photo-urls";
import { REPORT_REASONS } from "@/server/listings/reports";
import {
  approveListingAction,
  dismissProblemAction,
  refundOrderAction,
  removeListingAction,
  resolveNoShowAction,
} from "./actions";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

/** The moderation queue: flagged and reported listings, reported problems, disputed no-shows. */
export default function AdminQueuePage() {
  return (
    <AdminShell current="/admin" title="Moderation queue">
      <Suspense fallback={<CardSkeleton lines={6} />}>
        <Queue />
      </Suspense>
    </AdminShell>
  );
}

const reasonLabel = (slug: string) => REPORT_REASONS.find((r) => r.slug === slug)?.label ?? slug;
const TZ = marketplaceConfig.closingNight.defaultTimeZone;

async function Queue() {
  await requireAdmin("/admin");
  const { listings, problems, disputes } = await moderationQueue();
  const empty = listings.length + problems.length + disputes.length === 0;
  return (
    <>
      {empty ? (
        <p className="rounded-2xl bg-white p-5 text-brand-navy" data-testid="queue-empty">
          Nothing waiting. Nice.
        </p>
      ) : null}

      {listings.length > 0 ? (
        <AdminSection title={`Listings to check (${listings.length})`}>
          <ul className="flex flex-col divide-y divide-brand-line">
            {listings.map((l) => (
              <li
                key={l.id}
                className="flex flex-wrap items-start gap-4 py-4"
                data-testid="queue-listing"
              >
                {l.coverKey ? (
                  // eslint-disable-next-line @next/next/no-img-element -- CDN-sized storage URLs
                  <img
                    src={listingPhotoUrl(l.coverKey, "thumb", { square: true })}
                    alt=""
                    className="size-20 rounded-lg object-cover"
                  />
                ) : null}
                <div className="min-w-0 flex-[1_1_260px]">
                  <Link href={`/listings/${l.id}`} className="font-bold text-brand-navy underline">
                    {l.title}
                  </Link>
                  <p className="text-sm text-brand-ink-muted">
                    {l.sellerName ?? "A member"} ·{" "}
                    {l.status === "in_review" ? "In review" : l.status}
                  </p>
                  {l.flaggedFor.length > 0 ? (
                    <p className="mt-1 text-sm text-brand-navy">
                      Flagged: {l.flaggedFor.join("; ")}
                    </p>
                  ) : null}
                  {l.reports.length > 0 ? (
                    <ul className="mt-1 text-sm text-brand-navy">
                      {l.reports.map((r, i) => (
                        <li key={i}>
                          Reported: {reasonLabel(r.reason)}
                          {r.note ? ` · "${r.note}"` : ""}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <div className="flex flex-col gap-2">
                  <form action={approveListingAction}>
                    <input type="hidden" name="listingId" value={l.id} />
                    <SubmitButton pendingLabel="Saving…" variant="outline" className="bg-white">
                      {l.status === "in_review" ? "Approve" : "It's fine"}
                    </SubmitButton>
                  </form>
                  <form action={removeListingAction} className="flex flex-col gap-1.5">
                    <input type="hidden" name="listingId" value={l.id} />
                    <label className="sr-only" htmlFor={`reason-${l.id}`}>
                      Why remove it
                    </label>
                    <input
                      id={`reason-${l.id}`}
                      name="reason"
                      placeholder="Why (for the record)"
                      className="h-11 rounded-lg border border-brand-line-strong px-3 text-sm"
                    />
                    <SubmitButton pendingLabel="Removing…">Remove listing</SubmitButton>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </AdminSection>
      ) : null}

      {problems.length > 0 ? (
        <AdminSection title={`Reported problems (${problems.length})`}>
          <ul className="flex flex-col divide-y divide-brand-line">
            {problems.map((p) => (
              <li key={p.orderId} className="flex flex-wrap items-start gap-4 py-4">
                <div className="min-w-0 flex-[1_1_260px]">
                  <Link
                    href={`/orders/${p.orderId}`}
                    className="font-bold text-brand-navy underline"
                  >
                    {p.title}
                  </Link>
                  <p className="text-sm text-brand-ink-muted">
                    {formatCents(p.totalCents)} paid
                    {p.reportedAt ? ` · reported ${dateTimeLabel(p.reportedAt, TZ)}` : ""}
                  </p>
                  {p.note ? (
                    <p className="mt-1 text-sm text-brand-navy">&ldquo;{p.note}&rdquo;</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <form action={refundOrderAction}>
                    <input type="hidden" name="orderId" value={p.orderId} />
                    <SubmitButton pendingLabel="Refunding…">Refund the buyer</SubmitButton>
                  </form>
                  <form action={dismissProblemAction}>
                    <input type="hidden" name="orderId" value={p.orderId} />
                    <SubmitButton pendingLabel="Saving…" variant="outline" className="bg-white">
                      No refund
                    </SubmitButton>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </AdminSection>
      ) : null}

      {disputes.length > 0 ? (
        <AdminSection title={`Disputed no-shows (${disputes.length})`}>
          <ul className="flex flex-col divide-y divide-brand-line">
            {disputes.map((d) => (
              <li key={d.noShowId} className="flex flex-wrap items-start gap-4 py-4">
                <div className="min-w-0 flex-[1_1_260px]">
                  <Link
                    href={`/orders/${d.orderId}`}
                    className="font-bold text-brand-navy underline"
                  >
                    {d.title}
                  </Link>
                  <p className="text-sm text-brand-ink-muted">
                    {d.reportedBy ?? "One side"} says {d.missedBy ?? "the other"} missed the pickup
                    ending {dateTimeLabel(d.pickupEndsAt, TZ)}; {d.missedBy ?? "they"} disagree.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <form action={resolveNoShowAction}>
                    <input type="hidden" name="noShowId" value={d.noShowId} />
                    <input type="hidden" name="verdict" value="remove" />
                    <SubmitButton pendingLabel="Saving…" variant="outline" className="bg-white">
                      Remove it
                    </SubmitButton>
                  </form>
                  <form action={resolveNoShowAction}>
                    <input type="hidden" name="noShowId" value={d.noShowId} />
                    <input type="hidden" name="verdict" value="keep" />
                    <SubmitButton pendingLabel="Saving…" variant="outline" className="bg-white">
                      It stands
                    </SubmitButton>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </AdminSection>
      ) : null}

      <AdminSection title="Weird of the Week">
        <p className="text-sm text-brand-navy">
          Open any live listing and use &ldquo;Feature as Weird of the Week&rdquo; in its admin box.
          Without a pick (or once it ends), the landing page features the most-watched oddity with a
          story.
        </p>
      </AdminSection>
    </>
  );
}
