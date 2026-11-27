import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminSection, AdminShell } from "@/components/admin/AdminShell";
import { ListForForm } from "@/components/admin/ListForForm";
import { FormMessage } from "@/components/forms/FormMessage";
import { CardSkeleton } from "@/components/PageCard";
import { getSql } from "@/db/client";
import { requireAdmin } from "@/server/auth/session";

export const metadata: Metadata = { title: "List for a seller · Admin", robots: { index: false } };

/**
 * "List on behalf of" (SPEC "Seeding inventory"): photograph and list an early seller's items
 * for them; each waits for the seller's OK, then goes live.
 */
export default function ListForPage({ searchParams }: PageProps<"/admin/list-for">) {
  return (
    <AdminShell current="/admin/list-for" title="List for a seller">
      <Suspense fallback={<CardSkeleton lines={5} />}>
        <ListFor searchParams={searchParams} />
      </Suspense>
    </AdminShell>
  );
}

async function ListFor({ searchParams }: Pick<PageProps<"/admin/list-for">, "searchParams">) {
  const admin = await requireAdmin("/admin/list-for");
  const params = await searchParams;
  const waiting = await getSql()<
    { id: string; title: string | null; seller_name: string | null; status: string }[]
  >`
    select l.id, l.title, u.display_name as seller_name, l.status
    from public.listings l join public.users u on u.id = l.seller_id
    where l.listed_by = ${admin.id} and l.status in ('draft', 'awaiting_approval')
    order by l.updated_at desc limit 100`;
  return (
    <>
      {typeof params.ready === "string" ? (
        <FormMessage tone="success" className="rounded-xl bg-white p-4 text-base">
          Done. It&apos;s waiting for the seller to approve it in their listings.
        </FormMessage>
      ) : null}
      <AdminSection title="Start a listing">
        <p className="text-sm text-brand-ink-muted">
          The seller needs an account (they sign in once). You fill in the listing as if you were
          them, with their pickup address and times; they approve it, then handle pickup.
        </p>
        <ListForForm />
      </AdminSection>
      <AdminSection title={`Yours in progress (${waiting.length})`}>
        {waiting.length === 0 ? (
          <p className="text-brand-ink-muted">Nothing in progress.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-brand-line">
            {waiting.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span className="text-brand-navy">
                  <strong>{l.title ?? "Untitled draft"}</strong> for {l.seller_name ?? "a member"}
                </span>
                <span className="flex items-center gap-3 text-sm">
                  <span className="text-brand-ink-muted">
                    {l.status === "draft" ? "Draft" : "Waiting for their OK"}
                  </span>
                  <Link
                    href={l.status === "draft" ? `/sell/${l.id}` : `/sell/${l.id}/review`}
                    className="font-bold text-brand-navy underline"
                  >
                    {l.status === "draft" ? "Continue" : "Edit"}
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
    </>
  );
}
