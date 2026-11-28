import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "What you can't sell",
  description: "Items that aren't allowed on Life's Leftovers, and why.",
};

/** The banned items list (SPEC "Banned items"), in plain words with the reason for each. */
export default function BannedItemsPage() {
  return (
    <LegalPage title="What you can't sell" updated="November 28, 2026">
      <p>
        Almost anything legal that&apos;s too good to toss belongs here. A few things don&apos;t,
        because they&apos;re dangerous, illegal to resell, or unfair to the buyer. Listings with
        them come down, and selling them on purpose can get an account suspended.
      </p>
      <h2>Not allowed</h2>
      <ul>
        <li>
          <strong>Weapons and ammunition</strong>, including parts, magazines, and anything made to
          look like a real gun.
        </li>
        <li>
          <strong>Drugs and drug gear</strong>, including prescription and over-the-counter
          medicine, supplements and CBD.
        </li>
        <li>
          <strong>Alcohol, tobacco and vapes</strong>, including empty vape devices and parts.
        </li>
        <li>
          <strong>Recalled products.</strong> Check{" "}
          <a
            href="https://www.cpsc.gov/Recalls"
            className="underline"
            rel="noopener noreferrer"
            target="_blank"
          >
            cpsc.gov/Recalls
          </a>{" "}
          if you&apos;re not sure.
        </li>
        <li>
          <strong>Used car seats and drop-side cribs.</strong> You can&apos;t tell from the outside
          whether a car seat has been in a crash, and drop-side cribs are banned from sale.
        </li>
        <li>
          <strong>Counterfeits and knockoffs.</strong> Brand-name items must be genuine; nicer ones
          need photos of the tag, inside and serial number, and you confirm they&apos;re real.
        </li>
        <li>
          <strong>Live animals</strong>, including fish, insects and plants sold as pets.
        </li>
        <li>
          <strong>Hazardous materials:</strong> fuel, propane and pool chemicals, pesticides,
          fireworks, and paint or solvents with no lid.
        </li>
        <li>
          <strong>Stolen goods, and anything you don&apos;t own</strong> or have the right to sell.
        </li>
        <li>
          <strong>Adult content, and personal data</strong> like phones or drives that haven&apos;t
          been wiped.
        </li>
      </ul>
      <h2>Fine, with care</h2>
      <ul>
        <li>Tools, including power tools. Batteries are fine; leave fuel out of gas tools.</li>
        <li>Kitchen knives and garden tools, as household items.</li>
        <li>Partly used building leftovers: tile, lumber, flashing, closed cans of paint.</li>
        <li>Clothes, shoes and handbags, including designer pieces that are genuine.</li>
        <li>Baby gear other than car seats and drop-side cribs, if it isn&apos;t recalled.</li>
      </ul>
      <p>
        Not sure? Ask before you list, or leave it out. Every listing gets an automatic check, and
        anyone can report one. A person looks at what&apos;s flagged.
      </p>
    </LegalPage>
  );
}
