import type { Metadata } from "next";
import { ContactLink } from "@/components/ContactLink";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Life's Leftovers collects, why, and who sees it.",
};

/**
 * The privacy policy, matching what the code actually does (CLAUDE.md "Privacy and safety").
 * Reviewed by a lawyer before public launch (M11).
 */
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" updated="December 30, 2026">
      <p>
        We collect what it takes to run local auctions safely, and no more. We don&apos;t sell your
        information or use it for ads.
      </p>

      <h2>What we collect, and why</h2>
      <ul>
        <li>
          <strong>Your email</strong>, to sign you in and send notices about your bids, wins, sales
          and payouts.
        </li>
        <li>
          <strong>A display name and home zip</strong>, which you choose. Others see your display
          name, your ratings, and the area of your listings.
        </li>
        <li>
          <strong>Your mobile number</strong>, checked once to keep fake accounts out. It&apos;s
          never shown to anyone.
        </li>
        <li>
          <strong>Your pickup address</strong>, when you sell. It&apos;s stored encrypted and shown
          only to the person who won and paid, until a couple of weeks after pickup. Everyone else
          sees the area and a distance rounded to the mile.
        </li>
        <li>
          <strong>Card details</strong> go straight to Stripe. We only see the brand and the last
          four digits. Payout bank details stay with Stripe too.
        </li>
        <li>
          <strong>Your listings, bids, questions, messages and ratings.</strong> Messages between a
          winner and a seller stay in the app.
        </li>
        <li>
          <strong>Messages you send us</strong> from the Help page, emailed to us with your name and
          email so we can answer.
        </li>
        <li>
          <strong>Photos.</strong> Location data and camera details are removed on your phone before
          upload and again on our servers.
        </li>
        <li>
          <strong>Where you browse from</strong> (a zip code, in a cookie). &ldquo;Use my
          location&rdquo; turns your position into the nearest zip once; we never store the exact
          spot.
        </li>
        <li>
          <strong>A device cookie</strong>, used only to stop accounts on the same device from
          bidding on each other&apos;s items, and <strong>a link-source cookie</strong> that
          remembers which shared link brought you, for 90 days.
        </li>
      </ul>

      <h2>Who else handles it</h2>
      <ul>
        <li>Stripe (payments and payouts), Twilio (the phone check).</li>
        <li>
          Supabase (our database and sign-in), Vercel (hosting), Cloudflare (photo storage and bot
          checks), Inngest (background jobs), Resend (email).
        </li>
        <li>
          Anthropic, when you list: your photos may be sent to its AI to suggest a title and details
          and to check for banned items. It isn&apos;t used to train their models.
        </li>
        <li>
          PostHog (visit counts, no session recordings) and Sentry (error reports with personal
          details removed).
        </li>
      </ul>
      <p>
        Each only gets what its job needs. We share information with police only when the law
        requires it.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>Turn notifications on or off in your account, per kind, for email and push.</li>
        <li>
          Delete your account from your account settings once you have no open auctions or orders.
          Records of completed sales are kept as long as tax and payment law requires.
        </li>
        <li>
          Questions or requests: write to us at <ContactLink /> and we&apos;ll answer.
        </li>
      </ul>

      <h2>Kids</h2>
      <p>
        Life&apos;s Leftovers is for adults. We don&apos;t knowingly collect information from anyone
        under 18.
      </p>
    </LegalPage>
  );
}
