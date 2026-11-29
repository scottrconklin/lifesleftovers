import { Bell, Plus, Search } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/Avatar";
import { BrandLogo } from "@/components/BrandLogo";
import { LocationPill, LocationPillSkeleton } from "@/components/nav/LocationPill";
import { buttonVariants } from "@/components/ui/button";
import { getViewer } from "@/server/auth/session";

/**
 * The top bar. Phone: logo and the location pill (the tab bar at the bottom does the rest).
 * Desktop (SPEC "Desktop rules"): logo, search, location, alerts, account and a tomato
 * "Sell an item" button. Session- and cookie-reading parts stream in behind Suspense.
 */
export function SiteHeader() {
  return (
    <header className="border-b border-brand-line bg-white">
      <div className="mx-auto flex min-h-16 w-full max-w-304 flex-wrap items-center gap-3 px-4 py-2.5 md:gap-5 md:px-8">
        <Link href="/" aria-label="Life's Leftovers home" className="rounded-md">
          <BrandLogo compact />
        </Link>
        <form
          role="search"
          action="/browse"
          className="hidden h-11.5 max-w-130 flex-[1_1_320px] items-center gap-2 rounded-full border-[1.5px] border-brand-line-strong bg-white px-3.5 md:flex"
        >
          <Search aria-hidden="true" className="size-4.5 shrink-0 text-brand-ink-muted" />
          <label htmlFor="site-search" className="sr-only">
            Search auctions
          </label>
          <input
            id="site-search"
            name="q"
            type="search"
            placeholder="Search toolboxes, purses, tile…"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-brand-navy outline-none"
          />
        </form>
        <div className="ml-auto flex items-center gap-2.5">
          <Link
            href="/how-it-works"
            className="hidden min-h-11 items-center px-2 text-[15px] font-semibold text-brand-navy lg:inline-flex"
          >
            How it works
          </Link>
          <Suspense fallback={<LocationPillSkeleton />}>
            <LocationPill />
          </Suspense>
          <Link
            href="/alerts"
            aria-label="Alerts"
            className="hidden size-11 items-center justify-center rounded-full text-brand-navy md:inline-flex"
          >
            <Bell aria-hidden="true" className="size-5.5" />
          </Link>
          <Suspense
            fallback={<span className="hidden size-11 md:inline-block" aria-hidden="true" />}
          >
            <AccountLink />
          </Suspense>
          <Link
            href="/sell"
            className={buttonVariants({
              size: "lg",
              className: "rounded-xl max-md:hidden",
            })}
          >
            <Plus aria-hidden="true" />
            Sell an item
          </Link>
        </div>
      </div>
    </header>
  );
}

/** Signed out: "Sign in" everywhere (mockup Landing.dc.html). Signed in: the avatar on desktop;
 * phones use the Account tab. */
async function AccountLink() {
  const viewer = await getViewer();
  if (!viewer) {
    return (
      <Link
        href="/sign-in"
        className={buttonVariants({ variant: "ghost", className: "px-2.5 md:px-4" })}
      >
        Sign in
      </Link>
    );
  }
  return (
    <Link
      href="/account"
      className="hidden size-11 items-center justify-center rounded-full md:inline-flex"
      aria-label="Your account"
    >
      <Avatar displayName={viewer.displayName} email={viewer.email} size="sm" />
    </Link>
  );
}
