import { Check, X } from "lucide-react";
import Link from "next/link";
import { ExampleListing } from "./ExampleListing";

const STEPS = [
  ["Snap a photo.", "We suggest the title, category and details from it."],
  ["Pick a price.", "Start at $1 and let bidding do the work, or set your own start."],
  ["Say when buyers can come by.", "Only the winner who has paid gets your address."],
] as const;

const NEEDS = [
  "An email address. No password: we email you a link or a code.",
  "A phone number to check, once, so every seller is a real person.",
  "Payout details only after your first sale, so we can pay you.",
];

/**
 * The first screen of Sell for anyone who hasn't listed before (signed in or not): what it takes,
 * what you'll need, and an example to copy. Returning sellers go straight to photos.
 */
export function SellWelcome({ startHref, closeHref }: { startHref: string; closeHref: string }) {
  return (
    <div className="flex flex-col gap-5">
      <Link
        href={closeHref}
        aria-label="Close"
        className="-ml-3 flex size-11 items-center justify-center rounded-md text-brand-navy"
      >
        <X aria-hidden="true" className="size-5.5" strokeWidth={2.2} />
      </Link>
      <div>
        <h1 className="font-display text-[28px] leading-tight font-extrabold text-brand-navy">
          Sell it in about two minutes
        </h1>
        <p className="mt-1.5 text-[16px] text-brand-ink-muted">
          Free to list, free to sell. It goes live as soon as you post, wherever you are.
        </p>
      </div>
      <ol className="flex flex-col gap-2.5">
        {STEPS.map(([lead, rest], i) => (
          <li key={lead} className="flex items-start gap-3.5 rounded-xl bg-white px-4 py-3.5">
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-mustard font-extrabold text-brand-navy"
            >
              {i + 1}
            </span>
            <span className="text-base leading-snug text-brand-navy">
              <strong>{lead}</strong> {rest}
            </span>
          </li>
        ))}
      </ol>
      <Link
        href={startHref}
        className="inline-flex h-14 items-center justify-center rounded-xl bg-brand-tomato-strong px-7 text-lg font-bold text-white hover:bg-brand-tomato-deep"
      >
        Start selling
      </Link>
      <section aria-labelledby="needs" className="rounded-2xl bg-white p-4">
        <h2 id="needs" className="font-display text-lg font-extrabold text-brand-navy">
          What you&apos;ll need
        </h2>
        <ul className="mt-2 flex flex-col gap-2">
          {NEEDS.map((n) => (
            <li key={n} className="flex items-start gap-2.5 text-[15px] text-brand-navy">
              <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand-avocado" />
              {n}
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="example" className="flex flex-col gap-2">
        <h2 id="example" className="font-display text-lg font-extrabold text-brand-navy">
          Here&apos;s what a listing looks like
        </h2>
        <ExampleListing />
      </section>
    </div>
  );
}
