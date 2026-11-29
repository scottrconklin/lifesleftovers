import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { signInWithEmailLink } from "./helpers/accounts";

// Milestone 8: the wall, discovery and the landing page. Needs the seeded Houston auctions.

const isPhone = () => test.info().project.name === "mobile";

async function browseFrom(context: BrowserContext, zip = "77494", miles = 15) {
  await context.addCookies([
    { name: "ll_location", value: `${zip}:${miles}`, url: test.info().project.use.baseURL! },
  ]);
}

function cards(page: Page) {
  return page.getByRole("list", { name: "Auctions near you" }).getByRole("listitem");
}

test.describe("landing page and home", () => {
  test("newcomers get the landing page with real auctions; members land on the wall", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Life's leftovers, auctioned locally.", level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Sell something" })).toHaveAttribute(
      "href",
      "/sell",
    );
    await expect(page.getByRole("link", { name: "See what's ending near you" })).toHaveAttribute(
      "href",
      "/browse",
    );
    // No zip yet: real auctions, labeled with where they are, and a nudge to set a location.
    await expect(page.getByRole("heading", { name: "What's for sale near you?" })).toBeVisible();
    const strip = page
      .getByRole("region", { name: /^Live in .+ right now$/ })
      .getByRole("listitem");
    await expect(strip.first()).toBeVisible();
    expect(await strip.count()).toBeLessThanOrEqual(8);
    await expect(strip.first()).toContainText(/\d+ bids?/);
    await expect(page.getByRole("heading", { name: "Selling takes a minute" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Buying is the fun part" })).toBeVisible();
    await page.getByText("How does pickup work?").click();
    await expect(page.getByText(/The exact address is shared once you've paid/)).toBeVisible();

    await signInWithEmailLink(page);
    await browseFrom(page.context());
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Closing Night countdown" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /^Ending \w+ near you$/ })).toBeVisible();
    await expect(cards(page).first()).toBeVisible();
  });
});

test.describe("the wall", () => {
  test("shows the Closing Night banner and cards in the mockup format", async ({
    page,
    context,
  }) => {
    await browseFrom(context);
    await page.goto("/browse");
    const banner = page.getByRole("region", { name: "Closing Night countdown" });
    await expect(banner).toContainText(/\d+ auctions/);
    // Another test may be running a live Closing Night right now; otherwise there's a countdown.
    if (!(await banner.getByText("Closing Night is live").isVisible())) {
      await expect(banner.getByRole("timer").filter({ visible: true })).toHaveAccessibleName(
        /days, .* hours and .* minutes/,
      );
    }
    await expect(cards(page).first()).toContainText(/(\$\d+(\.\d{2})?|Free) · \d+ bids?/);
    await expect(cards(page).first()).toContainText(/(Under 1|\d+) mi · /);
  });

  test("filters by Show, category and search, and sorts", async ({ page, context }) => {
    await browseFrom(context, "77494", 50);
    await page.goto("/browse");

    if (isPhone()) {
      await page
        .getByRole("navigation", { name: "Show" })
        .getByRole("link", { name: "Free" })
        .click();
    } else {
      await page.getByRole("complementary", { name: "Filters" }).getByLabel("Free").check();
    }
    await expect(page).toHaveURL(/show=free/);
    await expect(cards(page).first()).toBeVisible();
    for (const badges of await page.getByTestId("card-badges").all()) {
      await expect(badges).toContainText("FREE");
    }

    await page.goto("/browse?show=nice");
    await expect(cards(page).first()).toBeVisible();
    for (const card of await cards(page).all()) {
      await expect(card).toContainText(/NICE FIND|CLOSING TONIGHT|LOT/);
    }

    await page.goto("/browse?q=toolbox");
    await expect(page.getByRole("heading", { name: "Results for “toolbox”" })).toBeVisible();
    for (const card of await cards(page).all()) {
      await expect(card.getByRole("heading")).toContainText(/toolbox/i);
    }

    await page.goto("/browse?sort=bids");
    const bidCounts = await cards(page).evaluateAll((items) =>
      items.map((li) => Number(/· (\d+) bids?/.exec(li.textContent ?? "")?.[1] ?? 0)),
    );
    expect(bidCounts).toEqual([...bidCounts].sort((a, b) => b - a));

    if (!isPhone()) {
      // Categories and sort are real form controls that update the URL.
      await page.getByRole("complementary", { name: "Filters" }).getByLabel("Furniture").check();
      await expect(page).toHaveURL(/cat=furniture/);
      await page.getByLabel("Sort").filter({ visible: true }).selectOption("closest");
      await expect(page).toHaveURL(/sort=closest/);
    }
  });

  test("a search with no matches gets an empty state with one way out", async ({
    page,
    context,
  }) => {
    await browseFrom(context);
    await page.goto("/browse?q=zzqxv");
    const empty = page.getByTestId("empty-state");
    await expect(empty).toContainText("Nothing matches that yet");
    await empty.getByRole("link", { name: "Clear filters" }).click();
    await expect(cards(page).first()).toBeVisible();
  });

  test("desktop search in the top bar goes to Browse", async ({ page, context }) => {
    test.skip(isPhone(), "Phones search on the Browse tab");
    await browseFrom(context);
    await page.goto("/");
    await page.getByRole("searchbox", { name: "Search auctions" }).fill("skillet");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/browse\?q=skillet/);
  });
});

test.describe("navigation", () => {
  test("phones get the tab bar with a raised Sell button; desktop gets the top bar", async ({
    page,
    context,
  }) => {
    await browseFrom(context);
    await page.goto("/browse");
    const tabs = page.getByRole("navigation", { name: "Main" });
    if (isPhone()) {
      await expect(tabs).toBeVisible();
      for (const name of ["Home", "Browse", "Alerts", "Account"]) {
        await expect(tabs.getByRole("link", { name })).toBeVisible();
      }
      await expect(tabs.getByRole("link", { name: "Browse" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(tabs.getByRole("link", { name: "Sell an item" })).toHaveAttribute(
        "href",
        "/sell",
      );
      // The item page has its own bottom bar instead.
      await cards(page).first().click();
      await expect(page).toHaveURL(/\/listings\//);
      await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
    } else {
      await expect(tabs).toBeHidden();
      await expect(
        page.getByRole("banner").getByRole("link", { name: "Sell an item" }),
      ).toBeVisible();
      await expect(page.getByRole("banner").getByRole("link", { name: "Alerts" })).toBeVisible();
    }
  });

  test("Alerts asks a visitor to sign in; a missing page offers the way back", async ({ page }) => {
    await page.goto("/alerts");
    await expect(page.getByTestId("empty-state")).toContainText("Sign in to see your alerts");
    await page.goto("/listings/00000000-0000-4000-8000-00000000dead");
    const empty = page.getByTestId("empty-state");
    await expect(empty).toContainText("This page could not be found.");
    await expect(empty.getByRole("link", { name: "See what's ending near you" })).toBeVisible();
  });
});

test.describe("sharing", () => {
  test("item pages render a title, description and share image; the sitemap lists them", async ({
    page,
    context,
    request,
  }) => {
    await browseFrom(context);
    await page.goto("/browse");
    const href = await cards(page).first().getByRole("link").getAttribute("href");
    const response = await request.get(href!);
    const html = await response.text();
    expect(html).toMatch(/<meta property="og:title" content="[^"]+"/);
    expect(html).toMatch(/<meta property="og:description" content="(\$\d|Free)[^"]* · \d+ bids?/);
    const image = /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1];
    expect(image).toBeTruthy();
    const png = await request.get(new URL(image!).pathname + new URL(image!).search);
    expect(png.status()).toBe(200);
    expect(png.headers()["content-type"]).toBe("image/png");

    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain(href!);
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /account");
  });
});
