import { expect, test, type Browser, type Page } from "@playwright/test";
import { makeAdmin, waitForEmail, withDb } from "./helpers/admin";
import { bidThroughUi, freshAuction } from "./helpers/auctions";
import { userIdForEmail } from "./helpers/payments";
import { addPhotos, continueToReview, postIt, signInVerifiedSeller } from "./helpers/selling";

// Milestone 9: admin, list on behalf, bidding flags, notifications and share links.
test.describe.configure({ timeout: 180_000 });

/** Someone else in their own browser, signed in as a new verified member. */
async function otherPerson(browser: Browser, _base?: Page) {
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const page = await context.newPage();
  const email = await signInVerifiedSeller(page);
  return { page, email, close: () => context.close() };
}

/** Sign in a new member and make them an admin. */
async function signInAdmin(page: Page): Promise<string> {
  const email = await signInVerifiedSeller(page);
  await makeAdmin(email);
  return email;
}

test("the admin area is hidden from members and open to admins", async ({ page }) => {
  const email = await signInVerifiedSeller(page);
  await page.goto("/admin");
  await expect(page.getByText("This page could not be found.")).toBeVisible();
  await makeAdmin(email);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Moderation queue" })).toBeVisible();
  await page
    .getByRole("navigation", { name: "Admin" })
    .getByRole("link", { name: "Metros" })
    .click();
  await expect(page.getByRole("link", { name: "Greater Houston" })).toBeVisible();
  await page.goto("/admin/metrics");
  await expect(page.getByRole("columnheader", { name: "Sell-through" })).toBeVisible();
  await expect(page.getByTestId("metrics-row").first()).toBeVisible(); // the seed's nights
});

test("a reported listing lands in the queue and an admin removes it", async ({ page, browser }) => {
  const auction = await freshAuction();
  const reporter = await otherPerson(browser, page);
  await reporter.page.goto(auction.url);
  await reporter.page.getByRole("button", { name: "Report this listing" }).click();
  await reporter.page.getByLabel("It looks fake or misleading").check();
  await reporter.page.getByLabel("Anything else? (optional)").fill("Photos are from a catalog");
  await reporter.page.getByRole("button", { name: "Send report" }).click();
  await expect(reporter.page.getByText("Thanks. Someone will take a look.")).toBeVisible();

  await signInAdmin(page);
  await page.goto("/admin");
  const row = page.getByTestId("queue-listing").filter({ hasText: auction.title });
  await expect(row).toContainText("Photos are from a catalog");
  await row.getByPlaceholder("Why (for the record)").fill("Catalog photos");
  await row.getByRole("button", { name: "Remove listing" }).click();
  await expect(page.getByTestId("queue-listing").filter({ hasText: auction.title })).toHaveCount(0);

  await reporter.page.goto(auction.url);
  await expect(reporter.page.getByText("This page could not be found.")).toBeVisible();
  await reporter.close();
});

test("a suspended member can't bid, and their account says why", async ({ page, browser }) => {
  await signInAdmin(page);
  const target = await otherPerson(browser, page);
  await page.goto(`/admin/members?q=${encodeURIComponent(target.email)}`);
  const row = page.getByTestId("member-row").filter({ hasText: target.email });
  await row.getByPlaceholder("Why (for the record)").fill("Testing suspension");
  await row.getByRole("button", { name: "Suspend" }).click();
  await expect(row).toContainText("Suspended");

  const auction = await freshAuction();
  await target.page.goto(auction.url);
  await target.page.getByRole("button", { name: "Place Bid" }).click();
  const sheet = target.page.getByRole("dialog", { name: "Place a bid" });
  const saveCard = sheet.getByRole("button", { name: "Save test card", exact: true });
  const maxBid = sheet.getByLabel("Your maximum bid");
  await expect(saveCard.or(maxBid)).toBeVisible();
  if (await saveCard.isVisible()) await saveCard.click();
  await maxBid.fill("5");
  await sheet.getByRole("button", { name: "Place Bid · $5" }).click();
  await expect(sheet.getByText(/This account is suspended/)).toBeVisible();

  await target.page.goto("/account");
  await expect(target.page.getByTestId("suspended-notice")).toBeVisible();
  await target.close();
});

test("an admin lists for a seller; the seller approves it and it goes live", async ({
  page,
  browser,
}) => {
  await signInAdmin(page);
  const seller = await otherPerson(browser, page);

  await page.goto("/admin/list-for");
  await page.getByLabel("Seller's email").fill(seller.email);
  await page.getByRole("button", { name: "Start a listing for them" }).click();
  await expect(page).toHaveURL(/\/sell\/[0-9a-f-]{36}$/);
  await addPhotos(page, "photo", 1);
  await continueToReview(page);
  await page.getByLabel("Pickup zip").fill("77494");
  await postIt(page);
  await expect(page).toHaveURL(/\/admin\/list-for\?ready=/);
  await expect(page.getByText(/waiting for the seller to approve it/)).toBeVisible();

  await seller.page.goto("/alerts");
  await seller.page
    .getByRole("region", { name: "Listed for you" })
    .getByRole("link")
    .first()
    .click();
  await expect(seller.page.getByTestId("approve-listing")).toBeVisible();
  await seller.page.getByRole("button", { name: "Approve and go live" }).click();
  await expect(seller.page.getByText("Posted! It's live now.")).toBeVisible();
  await seller.close();
});

test("a bid refused for sharing the seller's device shows up in the bidding flags", async ({
  page,
}) => {
  const adminEmail = await signInAdmin(page);
  const admin = await userIdForEmail(adminEmail);
  const auction = await freshAuction();
  await withDb(async (sql) => {
    const [a] = await sql<{ seller_id: string }[]>`
      select l.seller_id from public.auctions a join public.listings l on l.id = a.listing_id
      where a.id = ${auction.auctionId}`;
    await sql`
      insert into public.bid_blocks (auction_id, bidder_id, seller_id)
      values (${auction.auctionId}, ${admin}, ${a!.seller_id})`;
  });
  await page.goto("/admin/flags");
  await expect(page.getByTestId("flag-row").filter({ hasText: adminEmail })).toContainText(
    "refused bids",
  );
});

test("an outbid bidder gets an email", async ({ page, browser }) => {
  const auction = await freshAuction();
  const firstEmail = await signInVerifiedSeller(page);
  await page.goto(auction.url);
  await bidThroughUi(page, 5);

  const second = await otherPerson(browser, page);
  await second.page.goto(auction.url);
  await bidThroughUi(second.page, 9);
  expect(await waitForEmail(firstEmail, "Outbid!")).toMatch(/^Outbid! Someone wants that/);

  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
  await page.getByLabel("Outbid by email").uncheck();
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST"),
    page.getByRole("button", { name: "Save notification settings" }).click(),
  ]);
  await page.reload();
  await expect(page.getByLabel("Outbid by email")).not.toBeChecked();
  await expect(page.getByText("Always").first()).toBeVisible(); // receipts can't be turned off
  await second.close();
});

test("short share links redirect to the listing, keep UTM tags and remember where you came from", async ({
  page,
  context,
}) => {
  const auction = await freshAuction();
  const code = `E${Math.floor(Math.random() * 9000 + 1000)}`;
  await withDb(
    (sql) => sql`update public.listings set short_code = ${code} where id = ${auction.listingId}`,
  );
  await page.goto(`/a/${code.toLowerCase()}?utm_source=nextdoor&utm_medium=post`);
  await expect(page).toHaveURL(new RegExp(`/listings/${code}(-[a-z0-9-]+)?\\?utm_source=nextdoor`));
  const cookie = (await context.cookies()).find((c) => c.name === "ll_utm");
  expect(decodeURIComponent(cookie?.value ?? "")).toContain('"source":"nextdoor"');

  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Share this item" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Link copied|\/a\// })).toBeVisible();
});
