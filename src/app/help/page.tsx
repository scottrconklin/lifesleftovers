import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FaqList, Steps } from "@/components/how/HowItWorksParts";
import { CardSkeleton } from "@/components/PageCard";
import { SiteFooter } from "@/components/SiteFooter";
import { buttonVariants } from "@/components/ui/button";
import { marketplaceConfig } from "@/config/marketplace";
import { formatCents } from "@/lib/money";
import { withNext } from "@/lib/next-path";
import { getViewer } from "@/server/auth/session";
import { ContactForm } from "./ContactForm";

export const metadata: Metadata = {
  title: "Help and contact",
  description: "Answers to common questions, and a way for members to write to us.",
};

const { fees, payouts, softClose } = marketplaceConfig;
const SOFT_CLOSE_MIN = softClose.windowSeconds / 60;

const HELP_FAQ = [
  [
    "I didn't get an email",
    "Check your spam or junk folder (Yahoo may file it under Offers). Signing in? Tap “Send the email again”. You choose which notices we send in your account.",
  ],
  [
    "I didn't get the text with my code",
    "Wait a minute, then tap “Send a new code”. It has to be a mobile number that gets texts: internet numbers such as Google Voice aren't accepted.",
  ],
  [
    "I was outbid. What now?",
    `Bid again before it ends. Enter the most you'd pay and we bid for you, only as much as it takes to stay ahead. A bid in the last ${SOFT_CLOSE_MIN} minutes adds ${SOFT_CLOSE_MIN} more.`,
  ],
  [
    "When is my card charged?",
    "Only if you win, after the auction ends. You see the total, with the buyer's premium, before you bid.",
  ],
  [
    `Why is the buyer's premium at least ${formatCents(fees.buyerPremiumMinCents)}?`,
    `Listing and selling are free, so buyers cover the cost of running the site: ${fees.buyerPremiumBps / 100}% of the winning bid, at least ${formatCents(fees.buyerPremiumMinCents)}. A small sale costs us nearly as much to handle as a big one (the card fee and paying the seller), and the minimum lets us keep everyday leftovers on the site. Free items cost nothing.`,
  ],
  [
    "How do I pick up what I won?",
    "Open it from your account under “Wins and sales”. Once it's paid you see the address, pick one of the seller's times and can message the seller.",
  ],
  [
    "It isn't as described, or the other person didn't show",
    "Not as described: don't tap “Picked up”. Tap “Report a problem” on the order and the money stays on hold. A no-show: once the pickup time has passed, the order page has a button to say so.",
  ],
  [
    "When do sellers get paid?",
    "The money is yours as soon as pickup is confirmed. We send it to your bank on the first Monday after the card payment clears. See “How sellers get paid” below.",
  ],
  [
    "Can I cancel or withdraw my item?",
    "With no bids, tap “Cancel listing” on your item. If people are counting on it, use “Withdraw item” and give a reason. Nothing is sold.",
  ],
  [
    "Why can't I bid on an item?",
    "You can't bid on your own items, including from another account that shares your phone number, card or device.",
  ],
] as const;

const MINIMUM = formatCents(payouts.minimumBalanceCents);

const PAYOUT_STEPS = [
  [
    "The buyer pays first.",
    "Their card is charged when the auction ends, and we hold the money while you arrange pickup.",
  ],
  [
    "Pickup makes it yours.",
    `The moment the buyer taps “Picked up”, the money moves to your payout balance. If they don't, and report no problem, it moves ${payouts.autoReleaseHours} hours after the last pickup time.`,
  ],
  [
    "The card payment clears.",
    "Stripe, our payment company, usually needs a few business days from the day the buyer paid. Holidays, and your first sales, can take a week or more. Nobody can send money before it clears.",
  ],
  [
    "We send it on Monday.",
    `Every Monday we send everything that has cleared, once it adds up to ${MINIMUM}. Smaller amounts don't sit forever: ${payouts.maxHoldDays} days after pickup, they go in the next Monday's payout.`,
  ],
  ["Your bank posts it.", "Usually 1 to 2 business days later. Your first payout can take longer."],
] as const;

export default function HelpPage() {
  return (
    <>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 md:py-12">
        <h1 className="font-display text-3xl font-extrabold text-brand-navy">Help and contact</h1>
        <p className="mt-2 text-brand-ink-muted">Quick answers first. Still stuck? Write to us.</p>

        <section aria-labelledby="answers" className="mt-8">
          <h2 id="answers" className="font-display text-xl font-extrabold text-brand-navy">
            Common questions
          </h2>
          <FaqList items={HELP_FAQ} />
          <Link
            href="/how-it-works"
            className="mt-2 inline-flex min-h-11 items-center font-semibold text-brand-navy underline underline-offset-4"
          >
            More on how it works
          </Link>
        </section>

        <section id="getting-paid" className="mt-8 flex scroll-mt-4 flex-col gap-3">
          <Steps title="How sellers get paid" steps={PAYOUT_STEPS} tone="mustard" />
          <p className="text-brand-navy">
            For example: your item sells on Sunday and is picked up on Tuesday. We&apos;d usually
            send the money the following Monday.
          </p>
          <p className="text-brand-navy">
            Why Mondays and not the same minute? Stripe charges for every payout, and sending once a
            week is part of how selling stays free. You get the whole winning bid.
          </p>
          <p className="text-brand-ink-muted">
            You set up payouts with Stripe once, after your first sale. Until you do, your money
            waits for you.
          </p>
        </section>

        <section
          id="contact"
          aria-labelledby="contact-title"
          className="mt-8 scroll-mt-4 rounded-2xl bg-white p-5 md:p-6"
        >
          <h2 id="contact-title" className="font-display text-xl font-extrabold text-brand-navy">
            Contact us
          </h2>
          <div className="mt-3">
            <Suspense fallback={<CardSkeleton lines={3} />}>
              <ContactPanel />
            </Suspense>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

/** The form is for members, so it can't be used to send us junk. */
async function ContactPanel() {
  const viewer = await getViewer();
  if (!viewer) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-brand-navy">Sign in to send us a message. All it takes is your email.</p>
        <Link href={withNext("/sign-in", "/help")} className={buttonVariants({ size: "lg" })}>
          Sign in to write to us
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="text-brand-ink-muted">We&apos;ll reply to the email you sign in with.</p>
      <ContactForm />
    </div>
  );
}
