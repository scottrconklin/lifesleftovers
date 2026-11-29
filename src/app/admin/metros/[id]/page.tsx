import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminSection, AdminShell } from "@/components/admin/AdminShell";
import { AreaForm, MetroForm } from "@/components/admin/MetroForms";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { CardSkeleton } from "@/components/PageCard";
import { metroWithAreas } from "@/server/admin/metros";
import { requireAdmin } from "@/server/auth/session";
import { deleteAreaAction } from "../actions";

export const metadata: Metadata = { title: "Metro · Admin", robots: { index: false } };

/** One metro: its settings and Closing Night, and its areas. */
export default function AdminMetroPage({ params }: PageProps<"/admin/metros/[id]">) {
  return (
    <AdminShell current="/admin/metros" title="Metro">
      <Suspense fallback={<CardSkeleton lines={8} />}>
        <Metro params={params} />
      </Suspense>
    </AdminShell>
  );
}

async function Metro({ params }: Pick<PageProps<"/admin/metros/[id]">, "params">) {
  await requireAdmin("/admin/metros");
  const { id } = await params;
  const found = await metroWithAreas(id);
  if (!found) notFound();
  const { metro, areas } = found;
  return (
    <>
      <AdminSection title={metro.name}>
        <p className="text-sm text-brand-ink-muted">
          {metro.liveListings} live listings · {metro.zipCount} zips
          {metro.createdAutomatically
            ? ". Made automatically for the first member here; rename it or add areas anytime."
            : "."}
        </p>
        <MetroForm
          // A fresh form when the saved values change (see the Sell review page's key).
          key={JSON.stringify(metro)}
          values={{
            id: metro.id,
            name: metro.name,
            shortName: metro.shortName,
            status: metro.status,
            centerZip: metro.centerZip ?? "",
            serviceRadiusMiles: metro.serviceRadiusMiles,
            timeZone: metro.timeZone,
            closingWeekday: metro.closingWeekday,
            closingStartsAt: metro.closingStartsAt,
            closingEndsAt: metro.closingEndsAt,
            listingsToOpen: metro.listingsToOpen,
          }}
        />
      </AdminSection>
      <AdminSection title={`Areas (${areas.length})`}>
        <p className="text-sm text-brand-ink-muted">
          Zips not listed in any area join the nearest area center in this metro.
        </p>
        <ul className="flex flex-col divide-y divide-brand-line">
          {areas.map((a) => (
            <li key={a.id} className="flex flex-col gap-2 py-3">
              <p className="text-sm text-brand-ink-muted">
                {a.name}: {a.zipCount} zips mapped
              </p>
              <AreaForm metroId={metro.id} area={a} />
              <form action={deleteAreaAction}>
                <input type="hidden" name="metroId" value={metro.id} />
                <input type="hidden" name="areaId" value={a.id} />
                <SubmitButton pendingLabel="Removing…" variant="link" className="px-0 text-sm">
                  Remove {a.name}
                </SubmitButton>
              </form>
            </li>
          ))}
        </ul>
        <h3 className="font-bold text-brand-navy">Add an area</h3>
        <AreaForm metroId={metro.id} />
      </AdminSection>
    </>
  );
}
