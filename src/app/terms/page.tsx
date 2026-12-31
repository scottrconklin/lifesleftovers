import type { Metadata } from "next";
import Link from "next/link";
import { ContactLink } from "@/components/ContactLink";
import { LegalPage } from "@/components/LegalPage";
import { marketplaceConfig as C } from "@/config/marketplace";
import { formatCents } from "@/lib/money";

export const metadata: Metadata = {
  title: "Terms",
  description: "The rules for buying and selling on Life's Leftovers.",
};

/**
 * Terms of service in plain words. Numbers come from the marketplace config, so the page always
 * matches the rules the site runs on. Reviewed by a lawyer before public launch (M11).
 */
export default function TermsPage() {
  const premium = `${C.fees.buyerPremiumBps / 100}%`;
  const premiumMin = formatCents(C.fees.buyerPremiumMinCents);
  const softClose = C.softClose.windowSeconds / 60;
  return (
    <LegalPage title="Terms" updated="December 31, 2026">
      <p>
        Life&apos;s Leftovers is an online auction marketplace, open across the United States, where
        every sale is picked up locally. These terms are the deal between you and us when you use
        the site. By making an account, bidding or listing, you agree to them. We&apos;ve kept them
        short and plain on purpose.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You must be 18 or older and use your real name or a fair version of it.</li>
        <li>
          One account per person. We check a mobile number before your first bid or listing, and a
          number can belong to one account.
        </li>
        <li>
          Keep your sign-in to yourself. You&apos;re responsible for what happens on your account.
        </li>
      </ul>

      <h2>How auctions work</h2>
      <ul>
        <li>
          Every auction ends on its city&apos;s Closing Night, one item ending each minute. A bid in
          the last {softClose} minutes adds {C.softClose.extendToSeconds / 60} minutes, so nobody
          wins by sniping.
        </li>
        <li>
          You enter the most you&apos;ll pay; we bid for you, only as much as it takes to stay
          ahead. Nobody sees your maximum.
        </li>
        <li>
          <strong>A bid is a promise to buy.</strong> If you win, you pay. The starting price is the
          only minimum; there are no hidden reserves.
        </li>
        <li>Sellers can&apos;t bid on their own items, from any account.</li>
        <li>
          Free items go to the highest bidder if anyone bids, otherwise to a random draw among
          people who tapped &ldquo;I want it.&rdquo;
        </li>
      </ul>

      <h2>Fees</h2>
      <ul>
        <li>Listing and selling are free.</li>
        <li>
          Winners pay a buyer&apos;s premium of {premium} of the winning price ({premiumMin}{" "}
          minimum), shown before you bid. Free items won in a draw cost nothing.
        </li>
      </ul>

      <h2>Paying, and payment protection</h2>
      <ul>
        <li>
          We save your card (through Stripe) at your first bid and charge it when you win. If it
          doesn&apos;t go through, you have {C.payments.failedChargeGraceHours} hours to fix it;
          then the item may be offered to the next bidder.
        </li>
        <li>
          Payment protection: we hold the money until you tap &ldquo;Picked up,&rdquo; or{" "}
          {C.payouts.autoReleaseHours} hours after the pickup time if nobody reports a problem. Then
          it goes to the seller.
        </li>
        <li>Pay through the site only. Cash and outside payment apps aren&apos;t covered.</li>
      </ul>

      <h2>Pickup</h2>
      <ul>
        <li>
          The winner picks a time the seller offered. The exact address is shared with the winner
          once they&apos;ve paid; everyone else sees only the area.
        </li>
        <li>Inspect it at pickup. Daytime and public places are a good idea.</li>
        <li>
          If someone misses the pickup, the other side can say so. The first miss gets one new time;
          a second miss refunds the buyer and goes on the record of whoever missed. Two missed
          free-item pickups pause claiming free items for {C.freeItems.claimPauseDays} days.
        </li>
      </ul>

      <h2>If something&apos;s wrong</h2>
      <ul>
        <li>
          If it isn&apos;t as described, don&apos;t tap &ldquo;Picked up.&rdquo; Report it on your
          order; the money stays on hold. The seller can refund you, or we&apos;ll decide.
        </li>
        <li>Once you tap &ldquo;Picked up,&rdquo; the sale is final.</li>
      </ul>

      <h2>Selling</h2>
      <ul>
        <li>
          You must own what you list and describe it honestly, with your own photos. Read{" "}
          <Link href="/banned-items" className="underline">
            what you can&apos;t sell
          </Link>
          .
        </li>
        <li>Give a real pickup address and be there at the time the buyer picks.</li>
        <li>Brand-name items must be genuine; you confirm it when you list.</li>
        <li>
          We pay out to your bank through Stripe once a week, after the buyer&apos;s card payment
          has cleared, when you&apos;re owed {formatCents(C.payouts.minimumBalanceCents)} or more. A
          smaller amount is paid out once it has waited {C.payouts.maxHoldDays} days. You&apos;re
          responsible for any taxes on what you sell; Stripe may send a 1099-K form.
        </li>
      </ul>

      <h2>Keep deals on the site</h2>
      <p>
        Before a sale, questions are public and contact details are blocked. Arranging to buy or
        sell a listed item off the site gets the listing removed, and repeat offenders are
        suspended.
      </p>

      <h2>What we can do</h2>
      <ul>
        <li>Remove listings, questions or ratings that break these rules.</li>
        <li>
          Suspend accounts for fraud, fake bidding, harassment or breaking these rules. A suspended
          account can finish orders already under way but can&apos;t start new ones.
        </li>
      </ul>

      <h2>Our role</h2>
      <p>
        We run the marketplace; sellers sell their own things. Items are used and sold as they are,
        by the seller. We don&apos;t inspect or guarantee items, and we&apos;re not liable for what
        happens at a pickup beyond what the law requires. Our total liability for any claim is
        limited to the fees you paid us in the six months before it. These terms are governed by
        Texas law, and disputes are handled in Harris County, Texas.
      </p>

      <h2>Changes</h2>
      <p>
        If we change these terms, we&apos;ll update the date above and tell members about big
        changes before they apply.
      </p>

      <h2>Questions</h2>
      <p>
        Write to us at <ContactLink /> and we&apos;ll answer.
      </p>
    </LegalPage>
  );
}
