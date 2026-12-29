/**
 * The HIDE_FROM_SEARCH switch (the test site): robots.txt disallows everything (src/app/robots.ts)
 * and every response carries `noindex` (next.config.ts). Both are fixed when the site is built,
 * so changing the switch takes a redeploy.
 */
export function searchHeaders(hidden: boolean) {
  if (!hidden) return [];
  return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
}
