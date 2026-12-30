import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getSql } from "@/db/client";
import { serverEnv } from "@/lib/env";
import { listingPath } from "@/lib/listing-path";

/** Public pages and every listing people can see now (live, or recently closed, in open cities). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = serverEnv().APP_URL;
  const rows = await getSql()<
    { id: string; short_code: string | null; title: string | null; updated_at: Date }[]
  >`
    select l.id, l.short_code, l.title, l.updated_at from public.listings l
    join public.metros m on m.id = l.metro_id and m.status = 'open'
    where l.status in ('live', 'sold', 'ended')
    order by l.updated_at desc
    limit 5000`;
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/browse`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${base}/how-it-works`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/help`, changeFrequency: "monthly", priority: 0.4 },
    ...rows.map((r) => ({
      url: `${base}${listingPath({ id: r.id, shortCode: r.short_code, title: r.title })}`,
      lastModified: r.updated_at,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
  ];
}
