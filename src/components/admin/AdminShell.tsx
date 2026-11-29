import Link from "next/link";

const TABS = [
  { href: "/admin", label: "Queue" },
  { href: "/admin/flags", label: "Bidding flags" },
  { href: "/admin/members", label: "Members" },
  { href: "/admin/metros", label: "Metros" },
  { href: "/admin/list-for", label: "List for a seller" },
  { href: "/admin/metrics", label: "Launch metrics" },
] as const;

/** The admin area's frame: a plain heading and tabs. Desktop-first, but works on a phone. */
export function AdminShell({
  current,
  title,
  children,
}: {
  current: (typeof TABS)[number]["href"];
  title: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-304 flex-1 flex-col gap-5 px-4 py-6 md:px-8">
      <div className="flex flex-col gap-3">
        <p className="text-xs font-bold tracking-wider text-brand-ink-muted">ADMIN</p>
        <h1 className="font-display text-2xl font-extrabold text-brand-navy">{title}</h1>
        <nav aria-label="Admin" className="-mx-4 flex gap-2 overflow-x-auto px-4">
          {TABS.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              aria-current={t.href === current ? "page" : undefined}
              className={`inline-flex h-11 shrink-0 items-center rounded-full border border-brand-navy px-4 text-sm font-bold ${
                t.href === current ? "bg-brand-navy text-white" : "bg-white text-brand-navy"
              }`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </div>
      {children}
    </main>
  );
}

export function AdminSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white p-4 md:p-5">
      <h2 className="font-display text-lg font-extrabold text-brand-navy">{title}</h2>
      {children}
    </section>
  );
}
