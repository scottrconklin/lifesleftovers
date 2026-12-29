import type { MetadataRoute } from "next";
import { serverEnv } from "@/lib/env";

/**
 * Crawl the public pages; keep accounts, orders, selling and the API out. With HIDE_FROM_SEARCH
 * on, crawl nothing.
 */
export default function robots(): MetadataRoute.Robots {
  const { APP_URL: base, HIDE_FROM_SEARCH } = serverEnv();
  if (HIDE_FROM_SEARCH) return { rules: { userAgent: "*", disallow: "/" } };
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
