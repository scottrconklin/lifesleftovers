import { MapPin } from "lucide-react";
import Link from "next/link";
import { getViewerLocation } from "@/server/geo/viewer-location";

/** "Katy · 15 mi": where the visitor is browsing from; opens the location page to change it. */
export async function LocationPill() {
  const location = await getViewerLocation();
  const label = location
    ? `${location.place.area?.name ?? location.zip} · ${location.radiusMiles} mi`
    : "Set your location";
  return (
    <Link
      href="/location"
      aria-label={location ? `Browsing near ${label}. Change location` : "Set your location"}
      className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-brand-navy bg-white px-3.5 text-sm font-bold text-brand-navy"
    >
      <MapPin aria-hidden="true" className="size-4" />
      <span className="max-w-36 truncate">{label}</span>
    </Link>
  );
}

export function LocationPillSkeleton() {
  return <span aria-hidden="true" className="h-11 w-32 rounded-full bg-brand-sand" />;
}
