import { BadgeCheck, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NotificationSettings } from "@/components/account/NotificationSettings";
import { PushToggle } from "@/components/account/PushToggle";
import { Avatar } from "@/components/Avatar";
import { PayoutSetupButton } from "@/components/orders/PayoutSetupButton";
import { CardSkeleton, PageCard } from "@/components/PageCard";
import { SiteFooter } from "@/components/SiteFooter";
import { Button, buttonVariants } from "@/components/ui/button";
import { getSql } from "@/db/client";
import type { NotificationKind } from "@/lib/notifications";
import { maskPhone } from "@/lib/phone";
import { requireViewer } from "@/server/auth/session";
import { payoutSummary } from "@/server/payments/payouts";
import { signOut } from "./actions";
import { ProfileForm } from "./ProfileForm";

export const metadata: Metadata = { title: "Your account" };

export default function AccountPage() {
  return (
    <>
      <PageCard title="Your account">
        <Suspense fallback={<CardSkeleton lines={4} />}>
          <AccountDetails />
        </Suspense>
      </PageCard>
      <SiteFooter />
    </>
  );
}

async function AccountDetails() {
  const viewer = await requireViewer("/account");
  const [payouts, settings] = await Promise.all([
    payoutSummary(viewer.id),
    getSql()<{ kind: NotificationKind; email: boolean; push: boolean }[]>`
      select kind, email, push from public.notification_settings where user_id = ${viewer.id}`,
  ]);
  const choices = Object.fromEntries(settings.map((s) => [s.kind, s]));
  return (
    <div className="flex flex-col gap-8">
      {viewer.suspended ? (
        <p
          role="status"
          className="rounded-xl bg-brand-tomato-strong/10 p-4 text-[15px] text-brand-navy"
          data-testid="suspended-notice"
        >
          <strong>Your account is suspended.</strong> You can still finish orders you&apos;re part
          of (pickups, payments and messages), but you can&apos;t bid, list, claim free items or ask
          questions. Questions?{" "}
          <Link href="/help#contact" className="font-semibold underline underline-offset-4">
            Write to us
          </Link>
          .
        </p>
      ) : null}
      {viewer.isAdmin ? (
        <Link
          href="/admin"
          className={buttonVariants({ variant: "outline", className: "self-start bg-white" })}
        >
          Admin
        </Link>
      ) : null}
      <div className="flex items-center gap-4">
        <Avatar displayName={viewer.displayName} email={viewer.email} size="lg" />
        <div className="min-w-0">
          <p className="truncate font-display text-lg font-bold text-brand-navy">
            {viewer.displayName ?? "Add your name below"}
          </p>
          <p className="truncate text-sm text-brand-ink-muted">{viewer.email}</p>
        </div>
      </div>

      <section aria-labelledby="profile-heading" className="flex flex-col gap-4">
        <h2 id="profile-heading" className="font-display text-lg font-bold">
          Profile
        </h2>
        <ProfileForm displayName={viewer.displayName ?? ""} homeZip={viewer.homeZip ?? ""} />
      </section>

      <section aria-labelledby="notifications-heading" className="flex flex-col gap-3">
        <h2 id="notifications-heading" className="font-display text-lg font-bold">
          Notifications
        </h2>
        <PushToggle vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null} />
        <NotificationSettings choices={choices} />
      </section>

      <section aria-labelledby="phone-heading" className="flex flex-col gap-3">
        <h2 id="phone-heading" className="font-display text-lg font-bold">
          Phone
        </h2>
        {viewer.phoneE164 && viewer.phoneVerified ? (
          <p className="flex items-center gap-2 text-brand-avocado">
            <BadgeCheck aria-hidden="true" className="size-5" />
            <span>
              Verified <span className="text-brand-navy">{maskPhone(viewer.phoneE164)}</span>
            </span>
          </p>
        ) : (
          <>
            <p className="flex items-start gap-2 text-brand-ink-muted">
              <Phone aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
              <span>
                Not verified yet. We&apos;ll ask the first time you bid or list something.
              </span>
            </p>
            <Link
              href="/verify-phone?next=%2Faccount"
              className={buttonVariants({ variant: "outline", className: "self-start bg-white" })}
            >
              Verify now
            </Link>
          </>
        )}
      </section>

      {payouts.hasSales && payouts.setup !== "ready" ? (
        <section className="flex flex-col gap-3 rounded-xl bg-brand-sand/60 p-4">
          <p className="text-brand-navy">
            You sold something! Set up payouts so we can pay you. We hold your money until it&apos;s
            done.
          </p>
          <div className="self-start">
            <PayoutSetupButton
              from="/account"
              label={payouts.setup === "started" ? "Finish payout setup" : "Set up payouts"}
            />
          </div>
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-bold">Buying and selling</h2>
        <Link
          href="/account/bids"
          className="self-start font-semibold text-brand-navy underline underline-offset-4"
        >
          Your bids
        </Link>
        <Link
          href="/account/orders"
          className="self-start font-semibold text-brand-navy underline underline-offset-4"
        >
          Wins and sales
        </Link>
        <Link
          href="/account/listings"
          className="self-start font-semibold text-brand-navy underline underline-offset-4"
        >
          Your listings
        </Link>
        <Link
          href="/account/payouts"
          className="self-start font-semibold text-brand-navy underline underline-offset-4"
        >
          Payouts
        </Link>
        <Link
          href="/account/watching"
          className="self-start font-semibold text-brand-navy underline underline-offset-4"
        >
          Watching
        </Link>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-bold">Help</h2>
        <Link
          href="/how-it-works"
          className="self-start font-semibold text-brand-navy underline underline-offset-4"
        >
          How it works
        </Link>
        <Link
          href="/banned-items"
          className="self-start font-semibold text-brand-navy underline underline-offset-4"
        >
          What you can&apos;t sell
        </Link>
        <Link
          href="/help"
          className="self-start font-semibold text-brand-navy underline underline-offset-4"
        >
          Help and contact
        </Link>
      </section>

      <section className="flex flex-col gap-3 border-t border-brand-line pt-6">
        <form action={signOut}>
          <Button type="submit" variant="outline" className="bg-white">
            Sign out
          </Button>
        </form>
        <Link
          href="/account/delete"
          className="self-start py-3 text-sm font-medium text-brand-tomato-deep underline underline-offset-4"
        >
          Delete my account
        </Link>
      </section>
    </div>
  );
}
