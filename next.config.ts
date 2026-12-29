import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import { serverEnv } from "./src/lib/env";
import { searchHeaders } from "./src/lib/search-visibility";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  headers: async () => searchHeaders(serverEnv().HIDE_FROM_SEARCH),
  // Share images read the brand fonts from disk; make sure they ship with those routes.
  outputFileTracingIncludes: {
    "/opengraph-image": ["./assets/fonts/**"],
    "/listings/[id]/opengraph-image": ["./assets/fonts/**"],
    "/email/header": ["./assets/fonts/**"],
  },
  // `pnpm dev:phone` sets PHONE_HOST to this computer's Wi-Fi address so a phone on the same
  // network can use the dev server (dev only; production ignores this option).
  allowedDevOrigins: process.env.PHONE_HOST ? [process.env.PHONE_HOST] : [],
  experimental: {
    // Keep Turbopack's dev cache in memory only. Reused from disk after a NEXT_PUBLIC_ value
    // changes (`pnpm dev:phone` gets a new photo address every start), it reloads pages in an
    // endless loop: https://github.com/vercel/next.js/issues/100267
    turbopackFileSystemCacheForDev: false,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  // Source maps upload only when a token is present (Vercel production builds).
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  silent: !process.env.CI,
  telemetry: false,
});
