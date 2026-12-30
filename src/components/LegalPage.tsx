import { SiteFooter } from "@/components/SiteFooter";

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
    <>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 md:py-12">
        <article className="flex flex-col gap-5 rounded-2xl bg-white p-6 text-[16px] leading-relaxed text-brand-navy md:p-10 [&_h2]:mt-4 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-extrabold [&_li]:ml-5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5">
          <header>
            <h1 className="font-display text-3xl font-extrabold">{title}</h1>
            <p className="mt-1 text-sm text-brand-ink-muted">Last updated {updated}</p>
          </header>
          {children}
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
