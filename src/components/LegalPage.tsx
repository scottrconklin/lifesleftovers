import Link from "next/link";

/** A readable page of plain-language rules: Terms, Privacy, Banned items. */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 md:py-12">
      <article className="flex flex-col gap-5 rounded-2xl bg-white p-6 text-[16px] leading-relaxed text-brand-navy md:p-10 [&_h2]:mt-4 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-extrabold [&_li]:ml-5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5">
        <header>
          <h1 className="font-display text-3xl font-extrabold">{title}</h1>
          <p className="mt-1 text-sm text-brand-ink-muted">Last updated {updated}</p>
        </header>
        {children}
        <nav
          aria-label="Rules"
          className="mt-4 flex flex-wrap gap-x-5 border-t border-brand-line pt-4 text-sm"
        >
          <Link href="/terms" className="inline-flex min-h-11 items-center font-semibold underline">
            Terms
          </Link>
          <Link
            href="/privacy"
            className="inline-flex min-h-11 items-center font-semibold underline"
          >
            Privacy
          </Link>
          <Link
            href="/banned-items"
            className="inline-flex min-h-11 items-center font-semibold underline"
          >
            What you can&apos;t sell
          </Link>
        </nav>
      </article>
    </main>
  );
}
