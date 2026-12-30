import { cacheLife } from "next/cache";
import Link from "next/link";

/**
 * The footer on the pages people read and browse: landing, the listings, How it works, Help,
 * Account and the rules. Not on focused screens (item, sell, bid, sign-in, chat, Closing Night).
 * It scrolls with the page, so on a phone it sits above the fixed tab bar.
 */

const FOOTER_LINKS = [
  ["/how-it-works", "How it works"],
  ["/help", "Help & contact"],
  ["/banned-items", "What you can't sell"],
  ["/terms", "Terms"],
  ["/privacy", "Privacy"],
] as const;

async function currentYear(): Promise<number> {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

export async function SiteFooter() {
  const year = await currentYear();
  return (
    <footer className="border-t border-brand-line bg-white">
      <div className="mx-auto flex w-full max-w-304 flex-wrap items-center gap-x-6 gap-y-1 px-4 py-5 text-sm text-brand-ink-muted md:px-8">
        {FOOTER_LINKS.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="inline-flex min-h-11 items-center font-semibold text-brand-navy"
          >
            {label}
          </Link>
        ))}
        <p className="w-full lg:ml-auto lg:w-auto">© {year} Life&apos;s Leftovers · Houston, TX</p>
      </div>
    </footer>
  );
}
