import { MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LocationPicker } from "@/components/location/LocationPicker";
import { RadiusSlider } from "@/components/location/RadiusSlider";
import { CardSkeleton, PageCard } from "@/components/PageCard";
import { buttonVariants } from "@/components/ui/button";
import { getViewerLocation } from "@/server/geo/viewer-location";

export const metadata: Metadata = { title: "Your location" };

/** Where you browse from: a zip (or "Use my location") and how far you'll drive. */
export default function LocationPage() {
  return (
    <PageCard title="Where are you browsing?">
      <Suspense fallback={<CardSkeleton lines={3} />}>
        <Location />
      </Suspense>
    </PageCard>
  );
}

async function Location() {
  const location = await getViewerLocation();
  return (
    <div className="flex flex-col gap-6">
      {location ? (
        <>
          <p className="flex items-start gap-2 text-brand-navy">
            <MapPin
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-brand-tomato-strong"
            />
            <span>
              Browsing near <strong>{location.place.area?.name ?? location.zip}</strong>
              {location.place.metro ? ` · ${location.place.metro.name}` : ""} · {location.zip}
            </span>
          </p>
          <RadiusSlider key={location.radiusMiles} radiusMiles={location.radiusMiles} />
          <Link href="/" className={buttonVariants({ className: "self-start" })}>
            See auctions near you
          </Link>
          <h2 className="font-display text-base font-extrabold text-brand-navy">Somewhere else?</h2>
        </>
      ) : null}
      <LocationPicker />
    </div>
  );
}
