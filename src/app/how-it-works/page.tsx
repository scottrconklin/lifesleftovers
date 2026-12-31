import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  BUY_STEPS,
  FAQ,
  FaqList,
  PROMISES,
  SELL_STEPS,
  Steps,
} from "@/components/how/HowItWorksParts";
import { SiteFooter } from "@/components/SiteFooter";
import { marketplaceConfig } from "@/config/marketplace";
import { formatCents } from "@/lib/money";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "Local auctions for the stuff in your garage: start at $1, end Sunday night, pick up nearby. Free to sell.",
};

const { fees, payouts, softClose, closingNight } = marketplaceConfig;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "19:00" as "7 PM". */
function clockLabel(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}

const NIGHT = WEEKDAYS[closingNight.defaultWeekday];
const STARTS = clockLabel(closingNight.defaultStartLocalTime);
const SOFT_CLOSE_MIN = softClose.windowSeconds / 60;
const PREMIUM_PERCENT = fees.buyerPremiumBps / 100;

const SECTIONS: Array<{
  title: string;
  body: string[];
  link?: { href: string; label: string };
}> = [
  {
    title: `${NIGHT} is Closing Night`,
    body: [
      `Every auction ends on ${NIGHT} evening. Items close one at a time from ${STARTS}, a minute apart, so you can follow along and grab a few things in one night.`,
      `A bid in the last ${SOFT_CLOSE_MIN} minutes adds ${SOFT_CLOSE_MIN} more minutes, so nobody wins by sniping. There are no hidden reserves: the starting price is the lowest it sells for.`,
    ],
  },
  {
    title: "Payment protection",
    body: [
      "Your card is saved when you first bid and charged only if you win. We hold the money until you've picked the item up.",
      `Tap "Picked up" and the seller is paid. If you don't and nothing's reported, the money is released ${payouts.autoReleaseHours} hours after the pickup time. Not as described? Report it before confirming pickup and you're refunded.`,
    ],
  },
  {
    title: "What it costs",
    body: [
      `Listing and selling are free. Buyers pay a ${PREMIUM_PERCENT}% buyer's premium on the winning bid (at least ${formatCents(fees.buyerPremiumMinCents)}), and the bid sheet shows the total before you bid. Free items cost nothing.`,
      `Sellers get the whole winning bid. It's theirs as soon as pickup is confirmed, and we send it to their bank on the first Monday after the card payment clears (${formatCents(payouts.minimumBalanceCents)} minimum, held at most ${payouts.maxHoldDays} days).`,
    ],
    link: { href: "/help#getting-paid", label: "How and when sellers are paid" },
  },
  {
    title: "Safety and privacy",
    body: [
      "Only the winner who has paid sees the exact pickup address. Everyone else sees the neighborhood and a distance rounded to the mile.",
      "Before payment, questions go on the listing for everyone to see. After payment, buyer and seller can chat in the app. Location data is stripped from every photo.",
    ],
  },
];

/** The plain explanation of the whole thing, linked from the header, footer and Account. */
export default function HowItWorksPage() {
  return (
    <main className="flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-304 flex-col gap-12 px-4 pt-8 pb-14 md:px-8 md:pt-12">
        <section className="max-w-180">
          <h1 className="font-display text-[34px] leading-tight font-extrabold text-brand-navy md:text-[44px]">
            How it works
          </h1>
          <p className="mt-4 text-lg text-brand-navy md:text-xl">
            Life&apos;s Leftovers is a weekly auction for the stuff in garages, closets and
            basements: too good to toss, not worth shipping. Everything is local. You bid on things
            a short drive away and pick them up in person.
          </p>
          <p className="mt-3 text-[17px] text-brand-ink-muted">
            We built it because selling used things online usually means haggling, no-shows and
            strangers with cash. Here, bidding settles the price, the buyer pays up front, and the
            seller is paid after pickup.
          </p>
        </section>

        <section aria-label="Selling and buying" className="flex flex-wrap gap-8">
          <Steps title="Selling takes a minute" steps={SELL_STEPS} tone="mustard" />
          <Steps title="Buying is the fun part" steps={BUY_STEPS} tone="navy" />
        </section>

        <div className="grid gap-4 md:grid-cols-2">
          {SECTIONS.map((s) => (
            <section key={s.title} className="rounded-2xl bg-white p-5 md:p-6">
              <h2 className="font-display text-xl font-extrabold text-brand-navy">{s.title}</h2>
              {s.body.map((p) => (
                <p key={p} className="mt-2.5 text-[16px] leading-relaxed text-brand-navy">
                  {p}
                </p>
              ))}
              {s.link ? (
                <Link
                  href={s.link.href}
                  className="mt-2 inline-flex min-h-11 items-center font-semibold text-brand-navy underline underline-offset-4"
                >
                  {s.link.label}
                </Link>
              ) : null}
            </section>
          ))}
        </div>

        <section className="rounded-2xl bg-brand-navy px-6 py-8 text-white md:px-10">
          <h2 className="font-display text-2xl font-extrabold md:text-[28px]">
            What Facebook Marketplace should have been.
          </h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {PROMISES.map((p) => (
              <li key={p} className="flex items-center gap-2.5 text-[17px]">
                <Check aria-hidden="true" className="size-5 shrink-0 text-brand-mustard" />
                {p}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="faq">
          <h2 id="faq" className="font-display text-2xl font-extrabold text-brand-navy">
            Questions
          </h2>
          <FaqList items={FAQ} />
        </section>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/sell"
            className="inline-flex h-14 items-center justify-center rounded-xl bg-brand-tomato-strong px-7 text-lg font-bold text-white hover:bg-brand-tomato-deep"
          >
            Sell something
          </Link>
          <Link
            href="/browse"
            className="inline-flex h-14 items-center justify-center rounded-xl bg-brand-navy px-7 text-lg font-bold text-white hover:bg-brand-navy/90"
          >
            See what&apos;s ending near you
          </Link>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
