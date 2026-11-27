import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminSection, AdminShell } from "@/components/admin/AdminShell";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { CardSkeleton } from "@/components/PageCard";
import { biddingFlags, FLAG_SIGNALS, type FlagSignal } from "@/server/admin/flags";
import { requireAdmin } from "@/server/auth/session";
import { suspendMemberAction } from "../actions";
import { dismissFlagAction } from "./actions";

export const metadata: Metadata = { title: "Bidding flags · Admin", robots: { index: false } };

/** Possible fake bidding, for an admin to look at: suspend, or dismiss as fine. */
export default function AdminFlagsPage() {
  return (
    <AdminShell current="/admin/flags" title="Bidding flags">
      <Suspense fallback={<CardSkeleton lines={6} />}>
        <Flags />
      </Suspense>
    </AdminShell>
  );
}

async function Flags() {
  await requireAdmin("/admin/flags");
  const flags = await biddingFlags();
  if (flags.length === 0) {
    return (
      <p className="rounded-2xl bg-white p-5 text-brand-navy" data-testid="flags-empty">
        No bidding patterns to look at right now.
      </p>
    );
  }
  const signals = Object.keys(FLAG_SIGNALS) as FlagSignal[];
  return (
    <>
      {signals.map((signal) => {
        const rows = flags.filter((f) => f.signal === signal);
        if (rows.length === 0) return null;
        return (
          <AdminSection key={signal} title={`${FLAG_SIGNALS[signal]} (${rows.length})`}>
            <ul className="flex flex-col divide-y divide-brand-line">
              {rows.map((f) => (
                <li
                  key={`${f.userId}-${f.sellerName}`}
                  className="flex flex-wrap items-start gap-4 py-4"
                  data-testid="flag-row"
                >
                  <div className="min-w-0 flex-[1_1_260px]">
                    <p className="font-bold text-brand-navy">
                      {f.displayName ?? "(no name)"}{" "}
                      <span className="font-normal text-brand-ink-muted">{f.email}</span>
                    </p>
                    <p className="text-sm text-brand-navy">
                      {f.evidence}
                      {f.sellerName ? ` · seller: ${f.sellerName}` : ""}
                    </p>
                    {f.suspended ? (
                      <p className="text-sm font-semibold text-brand-tomato-deep">Suspended</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {f.suspended ? null : (
                      <form action={suspendMemberAction}>
                        <input type="hidden" name="userId" value={f.userId} />
                        <input type="hidden" name="reason" value={FLAG_SIGNALS[signal]} />
                        <SubmitButton pendingLabel="Suspending…">Suspend</SubmitButton>
                      </form>
                    )}
                    <form action={dismissFlagAction}>
                      <input type="hidden" name="userId" value={f.userId} />
                      <input type="hidden" name="signal" value={signal} />
                      <SubmitButton pendingLabel="Saving…" variant="outline" className="bg-white">
                        It&apos;s fine
                      </SubmitButton>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          </AdminSection>
        );
      })}
    </>
  );
}
