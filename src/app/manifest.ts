import type { MetadataRoute } from "next";

/**
 * Installable web app (SPEC: "Installable PWA. No native apps."): Add to Home Screen on phones,
 * opening full-screen like an app. Installing is also what lets iPhones get push notifications.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Life's Leftovers",
    short_name: "Leftovers",
    description: "Life's leftovers, auctioned locally. Too good to toss. Not worth shipping.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F4EBDD",
    theme_color: "#F4EBDD",
    categories: ["shopping", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
