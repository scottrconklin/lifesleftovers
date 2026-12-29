import { expect, test } from "@playwright/test";

test.describe("brand basics", () => {
  test("shows the Life's Leftovers logo with an accessible name", async ({ page }) => {
    await page.goto("/");
    const home = page.getByRole("link", { name: "Life's Leftovers home" });
    await expect(home).toBeVisible();
    await expect(home.getByRole("img", { name: "Life's Leftovers" })).toBeVisible();
    await expect(page).toHaveTitle("Life's Leftovers");
  });

  test("uses the brand canvas and display font", async ({ page }) => {
    await page.goto("/");
    const body = await page.locator("body").evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(body).toBe("rgb(244, 235, 221)"); // brand-cream #F4EBDD

    const logoFont = await page
      .getByRole("link", { name: "Life's Leftovers home" })
      .getByRole("img", { name: "Life's Leftovers" })
      .evaluate((el) => getComputedStyle(el).fontFamily);
    expect(logoFont).toMatch(/Manrope/i);
  });

  test("has no italic text anywhere (brand rule)", async ({ page }) => {
    await page.goto("/");
    const italic = await page.evaluate(() =>
      [...document.querySelectorAll("body *")]
        .filter((el) => getComputedStyle(el).fontStyle !== "normal")
        .map((el) => el.tagName),
    );
    expect(italic).toEqual([]);
  });
});

test("server time endpoint is live, not prerendered", async ({ request }) => {
  const first = await (await request.get("/api/time")).json();
  await new Promise((r) => setTimeout(r, 50));
  const second = await (await request.get("/api/time")).json();
  expect(typeof first.epochMs).toBe("number");
  expect(second.epochMs).toBeGreaterThan(first.epochMs);
});

test("sends nothing to Sentry or PostHog when they aren't configured", async ({ page }) => {
  const thirdParty: string[] = [];
  page.on("request", (req) => {
    if (/sentry\.io|ingest\.sentry|posthog\.com/.test(req.url())) thirdParty.push(req.url());
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(thirdParty).toEqual([]);
});

test("the rules are public and linked from the landing page and sign-in", async ({ page }) => {
  for (const [path, heading] of [
    ["/terms", "Terms"],
    ["/privacy", "Privacy"],
    ["/banned-items", "What you can't sell"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
  }
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Terms", exact: true })).toHaveAttribute(
    "href",
    "/terms",
  );
  await page.goto("/sign-in");
  await expect(page.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
});

test("Terms and Privacy say where to write", async ({ page }) => {
  for (const path of ["/terms", "/privacy"]) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: "hello@lifesleftovers.com" })).toHaveAttribute(
      "href",
      "mailto:hello@lifesleftovers.com",
    );
  }
});

test("How it works explains the whole thing and is linked from the footer and header", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page.locator("footer").getByRole("link", { name: "How it works" }).click();
  await expect(page.getByRole("heading", { name: "How it works", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Payment protection" })).toBeVisible();
  await expect(page.getByText("buyer's premium on the winning bid (at least $1)")).toBeVisible();
  if (testInfo.project.name === "desktop") {
    await page.goto("/browse");
    await page.getByRole("banner").getByRole("link", { name: "How it works" }).click();
    await expect(page).toHaveURL(/\/how-it-works$/);
  }
});

test("the site is installable: a manifest with icons, and an Apple touch icon", async ({
  page,
  request,
}) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({
    name: "Life's Leftovers",
    display: "standalone",
    start_url: "/",
  });
  for (const icon of manifest.icons as Array<{ src: string }>) {
    const res = await request.get(icon.src);
    expect(res.headers()["content-type"]).toBe("image/png");
  }
  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.webmanifest",
  );
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
});
