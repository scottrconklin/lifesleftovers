"use client";

import { Bell, Home, Plus, Search, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

/**
 * The phone tab bar (SPEC "Bottom tab bar"): Home · Browse · Sell (raised tomato "+") · Alerts ·
 * Account, so selling is one tap from anywhere. Hidden on desktop (the top bar takes over) and on
 * focused flows that have their own bottom bar or don't need one (item page, selling, sign-in,
 * chat), as in the mockups. A seller's own item page has no bid bar, so it shows the tabs itself
 * (`OwnListingTabBar`).
 */
const HIDDEN_ON = [
  /^\/listings\//,
  /^\/sell/,
  /^\/sign-in/,
  /^\/verify-phone/,
  /^\/orders\/[^/]+\/chat/,
];

const TABS = [
  { href: "/", label: "Home", icon: Home, match: (p: string) => p === "/" },
  { href: "/browse", label: "Browse", icon: Search, match: (p: string) => p.startsWith("/browse") },
  { href: "/alerts", label: "Alerts", icon: Bell, match: (p: string) => p.startsWith("/alerts") },
  {
    href: "/account",
    label: "Account",
    icon: User,
    match: (p: string) => p.startsWith("/account") || p.startsWith("/orders"),
  },
] as const;

export function TabBar() {
  const pathname = usePathname();
  if (HIDDEN_ON.some((re) => re.test(pathname))) return null;
  return <Tabs pathname={pathname} />;
}

/** The same bar at the end of the seller's own item page. */
export function OwnListingTabBar() {
  return <Tabs pathname={usePathname()} />;
}

function Tabs({ pathname }: { pathname: string }) {
  const [home, browse, alerts, account] = TABS;
  const tab = (t: (typeof TABS)[number]) => {
    const active = t.match(pathname);
    const Icon = t.icon;
    return (
      <Link
        href={t.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-11 flex-col items-center gap-0.5 pt-1 text-[11px]",
          active ? "font-bold text-brand-navy" : "font-medium text-brand-ink-muted",
        )}
      >
        <Icon aria-hidden="true" className="size-6" strokeWidth={2} />
        {t.label}
      </Link>
    );
  };
  return (
    <>
      {/* Room at the bottom of the page so the bar never covers content. */}
      <div aria-hidden="true" className="h-21 shrink-0 md:hidden" />
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 grid h-21 grid-cols-5 items-start border-t border-brand-line bg-white pt-2 pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {tab(home)}
        {tab(browse)}
        <Link
          href="/sell"
          aria-label="Sell an item"
          aria-current={pathname.startsWith("/sell") ? "page" : undefined}
          className="-mt-6.5 flex flex-col items-center gap-0.5 text-[11px] font-bold text-brand-navy"
        >
          <span className="flex size-14.5 items-center justify-center rounded-full border-4 border-white bg-brand-tomato-strong text-white shadow-[0_4px_10px_rgba(196,62,42,0.35)]">
            <Plus aria-hidden="true" className="size-7" strokeWidth={2.5} />
          </span>
          Sell
        </Link>
        {tab(alerts)}
        {tab(account)}
      </nav>
    </>
  );
}
