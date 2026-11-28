import type { Metadata, Viewport } from "next";
import { DM_Sans, Manrope } from "next/font/google";
import { Suspense } from "react";
import { TabBar } from "@/components/nav/TabBar";
import { serverEnv } from "@/lib/env";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  display: "swap",
});

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  // Absolute URLs for share images and canonical links.
  metadataBase: new URL(serverEnv().APP_URL),
  title: {
    default: "Life's Leftovers",
    template: "%s · Life's Leftovers",
  },
  description: "Life's leftovers, auctioned locally. Too good to toss. Not worth shipping.",
  applicationName: "Life's Leftovers",
  // Opened from the home screen on an iPhone: full screen, with our name under the icon.
  appleWebApp: { capable: true, title: "Leftovers", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#F4EBDD",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${manrope.variable} ${dmSans.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        <SiteHeader />
        {children}
        {/* The bar depends on the path, which is only known at request time. */}
        <Suspense fallback={null}>
          <TabBar />
        </Suspense>
      </body>
    </html>
  );
}
