import Link from "next/link";

/** Pieces shared by the landing page and the How it works page. */

export const SELL_STEPS = [
  ["Snap it.", "We fill in the title and details from your photos."],
  ["Start it at $1,", "or set your own price for nicer things."],
  ["Hand it off after Sunday.", "The buyer has already paid."],
] as const;

export const BUY_STEPS = [
  ["Browse near you.", "Everything is a short drive away."],
  ["Bid what it's worth to you.", "Charged only if you win."],
  ["Pick it up nearby.", "Inspect it first; the seller is paid after."],
] as const;

export const PROMISES = [
  "Free to list and free to sell",
  "No haggling, no ghosting",
  "No strangers with cash",
  "No shipping, ever",
];

export const FAQ = [
  [
    "How does pickup work?",
    "After Closing Night you pick a time the seller offered. The exact address is shared once you've paid.",
  ],
  [
    "What if it isn't as described?",
    "Don't confirm pickup. Report it and you're refunded before the seller is paid.",
  ],
  [
    "What can't I sell?",
    "Weapons, drugs, alcohol, recalled items, counterfeits, live animals and hazardous materials.",
  ],
] as const;

export function Steps({
  title,
  steps,
  tone,
}: {
  title: string;
  steps: ReadonlyArray<readonly [string, string]>;
  tone: "mustard" | "navy";
}) {
  return (
    <div className="min-w-0 flex-[1_1_420px]">
      <h2 className="mb-3.5 font-display text-2xl font-extrabold text-brand-navy md:text-[26px]">
        {title}
      </h2>
      <ol className="flex flex-col gap-2.5">
        {steps.map(([lead, rest], i) => (
          <li key={lead} className="flex items-start gap-3.5 rounded-xl bg-white px-4.5 py-4">
            <span
              aria-hidden="true"
              className={`flex size-8.5 shrink-0 items-center justify-center rounded-full font-extrabold ${tone === "mustard" ? "bg-brand-mustard text-brand-navy" : "bg-brand-navy text-white"}`}
            >
              {i + 1}
            </span>
            <span className="text-base leading-snug text-brand-navy">
              <strong>{lead}</strong> {rest}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function FaqList({ items }: { items: ReadonlyArray<readonly [string, string]> }) {
  return (
    <div className="mt-4 flex flex-col gap-2">
      {items.map(([q, a]) => (
        <details
          key={q}
          className="rounded-xl bg-white px-4 [&_summary::-webkit-details-marker]:hidden"
        >
          <summary className="flex min-h-12 cursor-pointer list-none items-center font-bold text-brand-navy">
            {q}
          </summary>
          <p className="pb-4 text-[15px] text-brand-navy">{a}</p>
        </details>
      ))}
    </div>
  );
}

const FOOTER_LINKS = [
  ["/how-it-works", "How it works"],
  ["/terms", "Terms"],
  ["/privacy", "Privacy"],
  ["/banned-items", "What you can't sell"],
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-brand-line bg-white">
      <div className="mx-auto flex w-full max-w-304 flex-wrap items-center gap-x-6 gap-y-2 px-4 py-5 text-sm text-brand-ink-muted md:px-8">
        <span>Life&apos;s Leftovers · Houston, TX</span>
        {FOOTER_LINKS.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="inline-flex min-h-11 items-center font-semibold text-brand-navy"
          >
            {label}
          </Link>
        ))}
      </div>
    </footer>
  );
}
