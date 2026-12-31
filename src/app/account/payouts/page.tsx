import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormMessage } from "@/components/forms/FormMessage";
import { openPayoutDashboard } from "@/app/orders/actions";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { PayoutSetupButton } from "@/components/orders/PayoutSetupButton";
import { CardSkeleton, PageCard } from "@/components/PageCard";
import { marketplaceConfig } from "@/config/marketplace";
import { formatCents } from "@/lib/money";
import { formatShortDate, localDate } from "@/lib/time";
import { requireViewer } from "@/server/auth/session";
import { expectedPayout, payoutSummary } from "@/server/payments/payouts";

export const metadata: Metadata = { title: "Payouts" };

const { minimumBalanceCents, maxHoldDays } = marketplaceConfig.payouts;
const TZ = marketplaceConfig.closingNight.defaultTimeZone;

export default function PayoutsPage({ searchParams }: PageProps<"/account/payouts">) {
  return (
    <PageCard
      title="Payouts"
      intro={`Selling is free. Once pickup is confirmed the money is yours, and we send it to your bank on the first Monday after it clears. Under ${formatCents(minimumBalanceCents)} it rolls over, for at most ${maxHoldDays} days.`}
    >
      <Suspense fallback={<CardSkeleton lines={4} />}>
        <Payouts searchParams={searchParams} />
      </Suspense>
    </PageCard>
  );
}

const PAYOUT_STATUS: Record<string, string> = {
  paid: "sent",
  failed: "didn't go through",
  pending: "on its way",
};

async function Payouts({ searchParams }: Pick<PageProps<"/account/payouts">, "searchParams">) {
  const [viewer, query] = await Promise.all([requireViewer("/account/payouts"), searchParams]);
  const s = await payoutSummary(viewer.id);
  const next = s.nextPayoutCents > 0 ? await expectedPayout(viewer.id) : null;
  const returned = typeof query.payouts === "string" ? query.payouts : undefined;
  const rows: Array<[string, number, string]> = [
    ["On hold until pickup", s.protectedCents, "payment protection"],
    ["Waiting for payout setup", s.waitingForSetupCents, "released to you"],
    ["Waiting to be sent", s.nextPayoutCents, "in your balance"],
  ];

  return (
    <div className="flex flex-col gap-6">
      {returned === "ready" ? (
        <FormMessage tone="success">Payouts are set up. We&apos;ll send your money.</FormMessage>
      ) : null}
      {query.dashboard === "unavailable" ? (
        <FormMessage tone="error">
          We couldn&apos;t open Stripe just now. Try again in a few minutes.
        </FormMessage>
      ) : null}
      {query.dashboard === "fake" ? (
        <FormMessage tone="success">
          (Test mode with pretend cards: there&apos;s no Stripe dashboard to open.)
        </FormMessage>
      ) : null}
      {returned === "pending" ? (
        <FormMessage tone="error">Stripe still needs a few details to finish setup.</FormMessage>
      ) : null}

      <section aria-labelledby="setup-heading" className="flex flex-col gap-3">
        <h2 id="setup-heading" className="font-display text-lg font-bold">
          Bank account
        </h2>
        {s.setup === "ready" ? (
          <>
            <p className="text-brand-avocado" data-testid="payout-setup">
              Set up with Stripe. You&apos;re ready to be paid.
            </p>
            <form action={openPayoutDashboard}>
              <SubmitButton pendingLabel="Opening Stripe…" variant="outline" className="bg-white">
                Manage payouts on Stripe
              </SubmitButton>
            </form>
            <p className="text-sm text-brand-ink-muted">
              Change your bank account or see past payouts there.
            </p>
          </>
        ) : (
          <>
            <p className="text-brand-navy" data-testid="payout-setup">
              {s.hasSales
                ? "You've made a sale! Set up payouts with Stripe so we can pay you; we hold your money until it's done."
                : "You'll set this up after your first sale. It takes a few minutes with Stripe."}
            </p>
            {s.hasSales || s.setup === "started" ? (
              <div className="self-start">
                <PayoutSetupButton
                  from="/account/payouts"
                  label={s.setup === "started" ? "Finish payout setup" : "Set up payouts"}
                />
              </div>
            ) : null}
          </>
        )}
      </section>

      <section aria-labelledby="money-heading" className="flex flex-col gap-2">
        <h2 id="money-heading" className="font-display text-lg font-bold">
          Your money
        </h2>
        <dl className="flex flex-col divide-y divide-brand-line">
          {rows.map(([label, cents, note]) => (
            <div key={label} className="flex items-baseline justify-between gap-3 py-2">
              <dt className="text-brand-navy">
                {label} <span className="text-sm text-brand-ink-muted">· {note}</span>
              </dt>
              <dd className="font-display font-bold text-brand-navy">{formatCents(cents)}</dd>
            </div>
          ))}
        </dl>
        {s.nextPayoutCents > 0 ? (
          <p
            className="rounded-xl bg-brand-sand/60 p-4 text-brand-navy"
            data-testid="expected-payout"
          >
            {next
              ? `We expect to send ${formatCents(next.cents)} on ${formatShortDate(localDate(next.date, TZ))}. Your bank usually has it 1 to 2 business days later.${next.cents < s.nextPayoutCents ? " The rest follows in a later payout." : ""}`
              : "We'll send it on a Monday, once it has cleared."}
          </p>
        ) : null}
        <Link
          href="/help#getting-paid"
          className="inline-flex min-h-11 items-center self-start font-semibold text-brand-navy underline underline-offset-4"
        >
          How and when you get paid
        </Link>
      </section>

      <section aria-labelledby="history-heading" className="flex flex-col gap-2">
        <h2 id="history-heading" className="font-display text-lg font-bold">
          Paid out
        </h2>
        {s.payouts.length === 0 ? (
          <p className="text-brand-ink-muted">Nothing yet.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-brand-line">
            {s.payouts.map((p) => (
              <li key={p.id} className="flex items-baseline justify-between gap-3 py-2">
                <span className="text-brand-navy">
                  {formatShortDate(localDate(p.createdAt, TZ))}
                  <span className="text-sm text-brand-ink-muted">
                    {" "}
                    · {PAYOUT_STATUS[p.status] ?? p.status}
                  </span>
                </span>
                <span className="font-display font-bold text-brand-navy">
                  {formatCents(p.amountCents)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
