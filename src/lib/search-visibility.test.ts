import { afterEach, describe, expect, it, vi } from "vitest";

/** Load robots.txt and the Next config afresh with the switch set (the environment is cached). */
async function load(value: string) {
  vi.resetModules();
  vi.stubEnv("HIDE_FROM_SEARCH", value);
  vi.stubEnv("APP_URL", "https://example.test");
  const robots = (await import("@/app/robots")).default;
  const config = (await import("../../next.config")).default;
  return { robots: robots(), headers: await config.headers!() };
}

// Loading the Next config (with Sentry's wrapper) takes seconds when the whole suite runs.
describe("HIDE_FROM_SEARCH", { timeout: 30_000 }, () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is off by default: public pages can be crawled and nothing says noindex", async () => {
    for (const value of ["", "0"]) {
      const { robots, headers } = await load(value);
      expect(robots).toMatchObject({
        rules: { allow: "/" },
        sitemap: "https://example.test/sitemap.xml",
      });
      expect(headers).toEqual([]);
    }
  });

  it("on: robots.txt disallows everything and every response says noindex", async () => {
    const { robots, headers } = await load("1");
    expect(robots).toEqual({ rules: { userAgent: "*", disallow: "/" } });
    expect(headers).toEqual([
      { source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ]);
  });
});
