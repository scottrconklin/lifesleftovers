import { LocationMenu } from "@/components/location/LocationMenu";
import { getViewerLocation } from "@/server/geo/viewer-location";

/** "Katy · 15 mi": where the visitor is browsing from; opens the location sheet to change it. */
export async function LocationPill() {
  const location = await getViewerLocation();
  if (!location) return <LocationMenu label="Set your location" current={null} />;
  const name = location.place.area?.name ?? location.place.placeName ?? location.zip;
  return (
    <LocationMenu
      label={`${name} · ${location.radiusMiles} mi`}
      current={{
        name,
        detail: `${location.place.metro ? `${location.place.metro.name} · ` : ""}${location.zip}`,
        radiusMiles: location.radiusMiles,
      }}
    />
  );
}

export function LocationPillSkeleton() {
  return <span aria-hidden="true" className="h-11 w-32 rounded-full bg-brand-sand" />;
}
