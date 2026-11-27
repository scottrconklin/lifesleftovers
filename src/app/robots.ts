import type { MetadataRoute } from "next";
import { serverEnv } from "@/lib/env";

/** Crawl the public pages; keep accounts, orders, selling and the API out. */
export default function robots(): MetadataRoute.Robots {
  const base = serverEnv().APP_URL;
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/account",
        "/orders",
        "/sell",
        "/alerts",
        "/api",
        "/sign-in",
        "/verify-phone",
      ],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
