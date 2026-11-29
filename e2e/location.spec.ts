import { expect, test, type Page } from "@playwright/test";
import { signInWithEmailLink } from "./helpers/accounts";

// Metros, areas and location. Needs the local stack with `pnpm db:seed` (geography loaded).

/** The location pill in the top bar ("Katy · 15 mi"); it opens the location sheet. */
function pill(page: Page, text: string | RegExp) {
  return page.getByRole("button", {
    name: typeof text === "string" ? new RegExp(`Browsing near ${text}`) : text,
  });
}

async function browseFromZip(page: Page, zip: string) {
  await page.goto("/browse");
  await page.getByLabel("Zip code").fill(zip);
  await page.getByRole("button", { name: "Show auctions" }).click();
}

test.describe("choosing where to browse", () => {
  test("asks for a zip first, then shows the area, metro and 15-mile default", async ({ page }) => {
    await page.goto("/browse");
    await expect(page.getByRole("heading", { name: "Where are you browsing from?" })).toBeVisible();
    await browseFromZip(page, "77494");
    await expect(pill(page, "Katy · 15 mi")).toBeVisible();
    await expect(page.getByRole("list", { name: "Auctions near you" })).toBeVisible();
    await pill(page, "Katy").click();
    const sheet = page.getByRole("dialog", { name: "Your location" });
    await expect(sheet.getByRole("heading", { name: "Browsing near Katy" })).toBeVisible();
    await expect(sheet.getByText("Greater Houston · 77494")).toBeVisible();
    await expect(sheet.getByText("Within 15 mi")).toBeVisible();
    await expect(sheet.getByLabel("Distance")).toHaveValue("15");
  });

  test("the distance slider runs 5–50 miles and remembers the choice", async ({ page }) => {
    await browseFromZip(page, "77008");
    await expect(pill(page, "Heights")).toBeVisible();
    await page.goto("/location");
    const slider = page.getByLabel("Distance");
    await expect(slider).toHaveAttribute("min", "5");
    await expect(slider).toHaveAttribute("max", "50");
    // Retry until the page has hydrated and the slider reacts.
    // Each try moves it off 30 first: setting the same value again fires no change event.
    await expect(async () => {
      await slider.fill("25");
      await slider.fill("30");
      await expect(page.getByText("Within 30 mi")).toBeVisible({ timeout: 1000 });
    }).toPass();
    await page.waitForResponse((r) => r.request().method() === "POST");
    await page.reload();
    await expect(page.getByLabel("Distance")).toHaveValue("30");
    await expect(pill(page, "Heights · 30 mi")).toBeVisible();
  });

  test("explains zips it can't use", async ({ page }) => {
    await browseFromZip(page, "123");
    await expect(
      page.getByRole("alert").filter({ hasText: "Use a 5-digit zip code." }),
    ).toBeVisible();
    await page.getByLabel("Zip code").fill("00000");
    await page.getByRole("button", { name: "Show auctions" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "We don't recognize that zip code." }),
    ).toBeVisible();
  });

  test("'Use my location' turns the browser's position into the nearest zip", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      geolocation: { latitude: 29.7858, longitude: -95.8244 }, // Katy
      permissions: ["geolocation"],
    });
    const page = await context.newPage();
    await page.goto("/browse");
    await page.getByRole("button", { name: "Use my location" }).click();
    await expect(pill(page, "Katy")).toBeVisible();
    await context.close();
  });

  test("the location pill opens a sheet on the same page, where a new zip takes over", async ({
    page,
  }) => {
    await browseFromZip(page, "77494");
    await pill(page, "Katy").click();
    const sheet = page.getByRole("dialog", { name: "Your location" });
    await expect(sheet.getByRole("heading", { name: "Browsing near Katy" })).toBeVisible();
    await expect(page).toHaveURL(/\/browse$/);
    await sheet.getByLabel("Zip code").fill("77008");
    await sheet.getByRole("button", { name: "Show auctions" }).click();
    await expect(sheet).toBeHidden();
    await expect(pill(page, "Heights")).toBeVisible();
    // Escape closes it too.
    await pill(page, "Heights").click();
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  });

  test("a search without a zip asks where to look, then runs", async ({ page }) => {
    await page.goto("/browse?q=toolbox");
    await expect(
      page.getByRole("heading", { name: "Where should we look for “toolbox”?" }),
    ).toBeVisible();
    await page.getByLabel("Zip code").fill("77494");
    await page.getByRole("button", { name: "Show auctions" }).click();
    await expect(pill(page, "Katy")).toBeVisible();
    await expect(page).toHaveURL(/q=toolbox/);
  });
});

test.describe("anywhere in the US (no waitlists)", () => {
  test("a zip far from every city gets a place of its own and an honest, useful wall", async ({
    page,
  }) => {
    await browseFromZip(page, "59801"); // Missoula, Montana
    await expect(pill(page, "Missoula · 15 mi")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Nothing for sale near Missoula yet" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Sell something" }).first()).toHaveAttribute(
      "href",
      "/sell",
    );
    // Real auctions from elsewhere, labeled as elsewhere, with no distance on them.
    const elsewhere = page.getByRole("region", { name: /^Live in .+ right now$/ });
    await expect(elsewhere).toBeVisible();
    await expect(elsewhere.getByRole("listitem").first()).not.toContainText(/\d+ mi · /);
    await expect(page.getByText(/isn't open yet|waitlist/i)).toHaveCount(0);
  });

  test("cities that used to have a waitlist are simply open", async ({ page }) => {
    await browseFromZip(page, "78701"); // Austin
    await expect(pill(page, "Austin · 15 mi")).toBeVisible();
    await expect(page.getByText(/isn't open yet/)).toHaveCount(0);
  });

  test("the home page asks for a zip first, then is honest about what's near", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "What's for sale near you?" })).toBeVisible();
    await expect(page.getByRole("region", { name: /^Live in .+ right now$/ })).toBeVisible();
    await page.getByRole("main").getByRole("button", { name: "Set your location" }).click();
    const sheet = page.getByRole("dialog", { name: "Your location" });
    await sheet.getByLabel("Zip code").fill("59801");
    await sheet.getByRole("button", { name: "Show auctions" }).click();
    await expect(sheet).toBeHidden();
    await expect(
      page.getByRole("heading", { name: "Nothing for sale near Missoula yet" }),
    ).toBeVisible();

    await page
      .getByRole("banner")
      .getByRole("button", { name: /Browsing near/ })
      .click();
    await sheet.getByLabel("Zip code").fill("77494");
    await sheet.getByRole("button", { name: "Show auctions" }).click();
    await expect(page.getByRole("heading", { name: /^Ending \w+ near you$/ })).toBeVisible();
  });
});

test.describe("home zip", () => {
  test("a member's first location becomes their home zip, once", async ({ page }) => {
    await signInWithEmailLink(page);
    await browseFromZip(page, "77006");
    await expect(pill(page, "Montrose")).toBeVisible();
    await page.goto("/account");
    await expect(page.getByLabel("Home zip code")).toHaveValue("77006");
  });

  test("profile zips must be real zip codes", async ({ page }) => {
    await signInWithEmailLink(page);
    await page.getByLabel("Display name").fill("Zip Tester");
    await page.getByLabel("Home zip code").fill("00000");
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "We don't recognize that zip code." }),
    ).toBeVisible();
  });
});
