import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminSection, AdminShell } from "@/components/admin/AdminShell";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { CardSkeleton } from "@/components/PageCard";
import { marketplaceConfig } from "@/config/marketplace";
import { dateTimeLabel } from "@/lib/order-copy";
import { findMembers, signupSources } from "@/server/admin/members";
import { requireAdmin } from "@/server/auth/session";
import { suspendMemberAction, unsuspendMemberAction } from "../actions";

export const metadata: Metadata = { title: "Members · Admin", robots: { index: false } };

/** Find a member by email or name; suspend or reinstate them. */
export default function AdminMembersPage({ searchParams }: PageProps<"/admin/members">) {
  return (
    <AdminShell current="/admin/members" title="Members">
      <Suspense fallback={<CardSkeleton lines={6} />}>
        <Members searchParams={searchParams} />
      </Suspense>
    </AdminShell>
  );
}

const TZ = marketplaceConfig.closingNight.defaultTimeZone;

async function Members({ searchParams }: Pick<PageProps<"/admin/members">, "searchParams">) {
  const admin = await requireAdmin("/admin/members");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const [members, sources] = await Promise.all([findMembers(q), signupSources()]);
  return (
    <>
      <AdminSection title="Where new members came from (30 days)">
        <ul
          className="flex flex-col gap-1 text-[15px] text-brand-navy"
          data-testid="signup-sources"
        >
          {sources.map((s) => (
            <li
              key={s.source}
              className="flex justify-between gap-4 border-b border-brand-line py-1"
            >
              <span>{s.source}</span>
              <strong>{s.members}</strong>
            </li>
          ))}
        </ul>
        <p className="text-sm text-brand-ink-muted">
          From the first tagged link (utm_source) each member arrived on. Share links are tagged
          &ldquo;share&rdquo;.
        </p>
      </AdminSection>
      <AdminSection title="Find a member">
        <form role="search" className="flex flex-wrap gap-2">
          <label htmlFor="member-q" className="sr-only">
            Email or name
          </label>
          <input
            id="member-q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Email or name"
            className="h-11 w-80 max-w-full rounded-lg border border-brand-line-strong px-3"
          />
          <SubmitButton pendingLabel="Searching…" variant="outline" className="bg-white">
            Search
          </SubmitButton>
        </form>
        <ul className="flex flex-col divide-y divide-brand-line">
          {members.map((m) => (
            <li
              key={m.id}
              className="flex flex-wrap items-start gap-4 py-4"
              data-testid="member-row"
            >
              <div className="min-w-0 flex-[1_1_260px]">
                <p className="font-bold text-brand-navy">
                  {m.displayName ?? "(no name)"}
                  {m.role === "admin" ? " · admin" : ""}
                </p>
                <p className="text-sm text-brand-ink-muted">
                  {m.email} · joined {dateTimeLabel(m.createdAt, TZ).split(" at ")[0]} ·{" "}
                  {m.liveListings} live listings · {m.withdrawals} withdrawn
                </p>
                {m.suspendedAt ? (
                  <p className="mt-1 text-sm font-semibold text-brand-tomato-deep">
                    Suspended {dateTimeLabel(m.suspendedAt, TZ)}
                    {m.suspendedReason ? `: ${m.suspendedReason}` : ""}
                  </p>
                ) : null}
              </div>
              {m.id === admin.id ? null : m.suspendedAt ? (
                <form action={unsuspendMemberAction}>
                  <input type="hidden" name="userId" value={m.id} />
                  <SubmitButton pendingLabel="Saving…" variant="outline" className="bg-white">
                    Reinstate
                  </SubmitButton>
                </form>
              ) : (
                <form action={suspendMemberAction} className="flex flex-wrap gap-2">
                  <input type="hidden" name="userId" value={m.id} />
                  <label className="sr-only" htmlFor={`suspend-${m.id}`}>
                    Why suspend
                  </label>
                  <input
                    id={`suspend-${m.id}`}
                    name="reason"
                    placeholder="Why (for the record)"
                    className="h-11 rounded-lg border border-brand-line-strong px-3 text-sm"
                  />
                  <SubmitButton pendingLabel="Suspending…">Suspend</SubmitButton>
                </form>
              )}
            </li>
          ))}
        </ul>
        {members.length === 0 ? <p className="text-brand-ink-muted">No one matches that.</p> : null}
      </AdminSection>
    </>
  );
}
