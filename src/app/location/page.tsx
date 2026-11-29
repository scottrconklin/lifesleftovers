import { MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LocationPicker } from "@/components/location/LocationPicker";
import { RadiusSlider } from "@/components/location/RadiusSlider";
import { CardSkeleton } from "@/components/PageCard";
import { buttonVariants } from "@/components/ui/button";
import { getViewerLocation } from "@/server/geo/viewer-location";

export const metadata: Metadata = { title: "Your location" };

/** Where you browse from, as a page (the location pill opens a sheet; this is the fallback). */
export default function LocationPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-8">
      <Suspense fallback={<CardSkeleton lines={3} />}>
        <Location />
      </Suspense>
    </main>
  );
}

async function Location() {
  const location = await getViewerLocation();
  return (
    <>
      {location ? (
        <section
          aria-labelledby="browsing-heading"
          className="flex flex-col gap-4 rounded-2xl border border-brand-line bg-white p-6"
        >
          <div className="flex items-start gap-2">
            <MapPin aria-hidden="true" className="mt-1 size-5 shrink-0 text-brand-tomato-strong" />
            <div>
              <h1 id="browsing-heading" className="font-display text-xl font-bold text-brand-navy">
                Browsing near{" "}
                {location.place.area?.name ?? location.place.placeName ?? location.zip}
              </h1>
              <p className="text-sm text-brand-ink-muted">
                {location.place.metro ? `${location.place.metro.name} · ` : ""}
                {location.zip}
              </p>
            </div>
          </div>
          <RadiusSlider key={location.radiusMiles} radiusMiles={location.radiusMiles} />
          <Link href="/browse" className={buttonVariants({ className: "self-start" })}>
            See auctions near you
          </Link>
        </section>
      ) : null}
      <LocationPicker />
    </>
  );
}
