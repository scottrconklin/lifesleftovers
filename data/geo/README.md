# Geography reference data

- `zcta-centroids.csv.gz`: every US ZIP Code Tabulation Area (ZCTA) with its internal point (`zip,lat,lng`, 5 decimals). Source: US Census Bureau, 2025 Gazetteer Files (ZCTA, national), public domain. Rebuild with `scripts/data/build-zcta.ts` (instructions in its header).
- `zip-places.csv.gz`: each of those zips with its town, state and time zone (`zip,place,state,tz`). Town names: [GeoNames](https://www.geonames.org) US postal codes, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Time zones: worked out from each centroid with `@photostructure/tz-lookup` (CC0). Rebuild with `scripts/data/build-zip-places.ts` (instructions in its header).

`pnpm db:geo` loads both into the `zip_codes` table, along with the starter metros and areas from `src/server/geo/starter-metros.ts`.
