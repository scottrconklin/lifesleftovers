/**
 * Builds data/geo/zip-places.csv.gz: a town name, state and time zone for every zip in
 * data/geo/zcta-centroids.csv.gz, so places outside our starter metros get a real name
 * ("Los Angeles, CA") and a Closing Night in their own time zone.
 *
 * Town names: GeoNames US postal codes (CC BY 4.0, https://www.geonames.org). Time zones: worked
 * out offline from each zip's centroid with @photostructure/tz-lookup (CC0). Run only when
 * refreshing the data:
 *
 *   curl -o US.zip https://download.geonames.org/export/zip/US.zip
 *   unzip US.zip
 *   pnpm exec tsx scripts/data/build-zip-places.ts US.txt
 *
 * Output: "zip,place,state,tz", sorted by zip. Zips GeoNames doesn't know get an empty place.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import tzlookup from "@photostructure/tz-lookup";

const input = process.argv[2];
if (!input) {
  console.error("Usage: tsx scripts/data/build-zip-places.ts <GeoNames US.txt>");
  process.exit(1);
}

/** GeoNames columns: country, zip, place, state name, state code, county, ..., lat, lng, accuracy. */
const towns = new Map<string, { place: string; state: string }>();
for (const line of readFileSync(input, "utf8").split("\n")) {
  const cols = line.split("\t");
  const zip = cols[1]?.trim();
  if (cols[0] !== "US" || !zip || !/^\d{5}$/.test(zip)) continue;
  towns.set(zip, { place: (cols[2] ?? "").trim(), state: (cols[4] ?? "").trim() });
}

const centroids = gunzipSync(readFileSync("data/geo/zcta-centroids.csv.gz"))
  .toString("utf8")
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => {
    const [zip, lat, lng] = line.split(",");
    return { zip: zip!, lat: Number(lat), lng: Number(lng) };
  });

/** Commas and quotes can't appear in a field (none do in US town names; this keeps it so). */
const field = (s: string) => s.replace(/[",\r\n]/g, " ").trim();

let named = 0;
const rows = centroids.map(({ zip, lat, lng }) => {
  const town = towns.get(zip);
  if (town?.place) named++;
  return [zip, field(town?.place ?? ""), field(town?.state ?? ""), tzlookup(lat, lng)].join(",");
});
writeFileSync(
  "data/geo/zip-places.csv.gz",
  gzipSync(`${["zip,place,state,tz", ...rows].join("\n")}\n`, { level: 9 }),
);
console.info(`Wrote ${rows.length} zips (${named} with a town name) to data/geo/zip-places.csv.gz`);
