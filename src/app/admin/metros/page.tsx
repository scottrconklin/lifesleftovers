import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminSection, AdminShell } from "@/components/admin/AdminShell";
import { MetroForm } from "@/components/admin/MetroForms";
import { CardSkeleton } from "@/components/PageCard";
import { listMetros } from "@/server/admin/metros";
import { requireAdmin } from "@/server/auth/session";
import { DEFAULT_SCHEDULE } from "@/server/geo/starter-metros";

export const metadata: Metadata = { title: "Metros · Admin", robots: { index: false } };

const STATUS = { waitlist: "Waitlist", seeding: "Seeding", open: "Open" } as const;

/** Every metro at a glance, and a form to add one. */
export default function AdminMetrosPage() {
  return (
    <AdminShell current="/admin/metros" title="Metros and areas">
      <Suspense fallback={<CardSkeleton lines={6} />}>
        <Metros />
      </Suspense>
    </AdminShell>
  );
}

async function Metros() {
  await requireAdmin("/admin/metros");
  const metros = await listMetros();
  return (
    <>
      <AdminSection title="Metros">
        <ul className="flex flex-col divide-y divide-brand-line">
          {metros.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <Link
                  href={`/admin/metros/${m.id}`}
                  className="font-bold text-brand-navy underline"
                >
                  {m.name}
                </Link>
                <p className="text-sm text-brand-ink-muted">
                  {STATUS[m.status]} · {m.liveListings} live listings (opens at {m.listingsToOpen})
                  · {m.waiting} waiting · {m.zipCount} zips
                </p>
              </div>
            </li>
          ))}
        </ul>
      </AdminSection>
      <AdminSection title="Add a metro">
        <MetroForm
          values={{
            id: null,
            name: "",
            shortName: "",
            status: "waitlist",
            centerZip: "",
            serviceRadiusMiles: 40,
            timeZone: DEFAULT_SCHEDULE.timeZone,
            closingWeekday: DEFAULT_SCHEDULE.closingWeekday,
            closingStartsAt: DEFAULT_SCHEDULE.closingStartsAt.slice(0, 5),
            closingEndsAt: DEFAULT_SCHEDULE.closingEndsAt.slice(0, 5),
            listingsToOpen: DEFAULT_SCHEDULE.listingsToOpen,
          }}
        />
      </AdminSection>
    </>
  );
}
