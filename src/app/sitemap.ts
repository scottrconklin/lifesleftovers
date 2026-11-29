import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getSql } from "@/db/client";
import { serverEnv } from "@/lib/env";

/** Public pages and every listing people can see now (live, or recently closed, in open cities). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = serverEnv().APP_URL;
  const rows = await getSql()<{ id: string; updated_at: Date }[]>`
    select l.id, l.updated_at from public.listings l
    join public.metros m on m.id = l.metro_id and m.status = 'open'
    where l.status in ('live', 'sold', 'ended')
    order by l.updated_at desc
    limit 5000`;
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/browse`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${base}/how-it-works`, changeFrequency: "monthly", priority: 0.6 },
    ...rows.map((r) => ({
      url: `${base}/listings/${r.id}`,
      lastModified: r.updated_at,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
  ];
}
