import { expect, test, type Browser, type Page } from "@playwright/test";
import { freshAuction } from "./helpers/auctions";
import { orderInState, pickupTimePassed, userIdForEmail } from "./helpers/payments";
import { signInVerifiedSeller } from "./helpers/selling";

// Milestone 7: pickup, messaging and ratings. Orders start already paid (orderInState); the
// closing and charging that lead there are covered by payments.spec.ts.
test.describe.configure({ timeout: 150_000 });

/** A second person in their own browser (signed in as a new member, unless `signedOut`). */
async function otherPerson(browser: Browser, base: Page, opts: { signedOut?: boolean } = {}) {
  const context = await browser.newContext({ baseURL: new URL(base.url()).origin });
  const page = await context.newPage();
  const email = opts.signedOut ? null : await signInVerifiedSeller(page);
  return { page, email, close: () => context.close() };
}

test("the paid winner sees the address, picks a time and chats with the seller; nobody else can", async ({
  page,
  browser,
}) => {
  const buyer = await userIdForEmail(await signInVerifiedSeller(page));
  const seller = await otherPerson(browser, page);
  const order = await orderInState({
    buyerId: buyer,
    sellerId: await userIdForEmail(seller.email!),
    status: "paid",
    priceCents: 1500,
    street: "77 Bayou Ln",
  });

  // The winner: the exact address, Open in Maps, and the seller's times to pick from.
  await page.goto(`/orders/${order.orderId}`);
  await expect(page.getByTestId("pickup-street")).toHaveText("77 Bayou Ln");
  await expect(page.getByRole("link", { name: "Open in Maps" })).toHaveAttribute(
    "href",
    /77%20Bayou%20Ln/,
  );
  await expect(page.getByRole("group", { name: /^Pick a time .* offered$/ })).toBeVisible();
  await page.getByRole("button", { name: "Confirm time" }).click();
  await expect(page.getByText("Pickup time saved. The seller can see it.")).toBeVisible();
  const time = (await page.getByTestId("pickup-time").innerText())
    .replace("Pickup time", "")
    .trim();

  // The seller sees the picked time, but the address never appears for anyone else.
  await seller.page.goto(`/orders/${order.orderId}`);
  await expect(seller.page.getByTestId("pickup-time")).toContainText(time);
  const stranger = await otherPerson(browser, page);
  await stranger.page.goto(`/orders/${order.orderId}`);
  await expect(stranger.page.getByText("This page could not be found.")).toBeVisible();
  await stranger.page.goto(`/orders/${order.orderId}/chat`);
  await expect(stranger.page.getByText("This page could not be found.")).toBeVisible();
  await stranger.page.goto(order.url);
  await expect(stranger.page.getByText("77 Bayou Ln")).toHaveCount(0);
  await stranger.close();

  // Chat: the winner writes, the seller reads and answers, and the answer arrives live.
  await page.getByRole("link", { name: /^Message / }).click();
  await expect(page.getByRole("heading", { name: /^Messages with / })).toBeVisible();
  await page.getByLabel(/^Message /).fill("Is Tuesday at 6 good? My number is 713-555-0100");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByTestId("message-mine")).toContainText("Is Tuesday at 6 good?");

  await seller.page.goto(`/orders/${order.orderId}/chat`);
  // After payment nothing is filtered.
  await expect(seller.page.getByTestId("message-theirs")).toContainText("713-555-0100");
  await seller.page.getByLabel(/^Message /).fill("Yes, see you then!");
  await seller.page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByTestId("message-theirs")).toHaveText(/Yes, see you then!/, {
    timeout: 30_000,
  });
  await seller.close();
});

test("before the sale, questions are public and contact details are blocked", async ({
  page,
  browser,
}) => {
  const sellerEmail = await signInVerifiedSeller(page);
  const auction = await freshAuction({ sellerId: await userIdForEmail(sellerEmail) });
  const buyer = await otherPerson(browser, page);

  // The seller has no "Ask the seller" shortcut on their own item.
  await page.goto(auction.url);
  await expect(page.getByRole("link", { name: "Ask the seller" })).toHaveCount(0);

  // A buyer gets one near the price, which jumps down to the question box.
  await buyer.page.goto(auction.url);
  await buyer.page.getByRole("link", { name: "Ask the seller" }).click();
  const box = buyer.page.getByLabel("Ask the seller a question");
  await expect(box).toBeInViewport();
  await box.fill("Can you text me at 713 555 0123?");
  await buyer.page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(
    buyer.page.getByText(/phone numbers, emails and outside payment apps/),
  ).toBeVisible();
  await box.fill("Does it come with the lid?");
  await buyer.page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(buyer.page.getByText("Asked! The seller's answer will show here.")).toBeVisible();
  await expect(buyer.page.getByTestId("waiting-question")).toContainText("You asked");

  // No private chat before the sale: there's no way to message the seller from the listing.
  await expect(buyer.page.getByRole("link", { name: /^Message / })).toHaveCount(0);

  // The seller answers on the item page; a signed-out visitor sees question and answer.
  await page.goto(auction.url);
  await page.getByPlaceholder("Your answer (everyone will see it)").fill("Yes, lid included.");
  await page.getByRole("button", { name: "Answer" }).click();
  // Answered: it moves from "waiting" to the public list.
  await expect(page.getByTestId("answered-question")).toContainText("Yes, lid included.");
  await expect(page.getByTestId("waiting-question")).toHaveCount(0);
  const visitor = await otherPerson(browser, page, { signedOut: true });
  await visitor.page.goto(auction.url);
  await expect(visitor.page.getByTestId("answered-question")).toContainText(
    "Does it come with the lid?",
  );
  await expect(visitor.page.getByTestId("answered-question")).toContainText("Yes, lid included.");

  // The link in the email, opened fresh, lands on the questions rather than the top.
  const friendly = new URL(visitor.page.url()).pathname;
  const fromEmail = await otherPerson(browser, page, { signedOut: true });
  await fromEmail.page.goto(`${friendly}#questions`);
  await expect(fromEmail.page.getByRole("heading", { name: /^Questions/ })).toBeInViewport();
  await fromEmail.close();
  await visitor.close();
  await buyer.close();
});

test("a missed pickup gets one reschedule; then picked up, and the buyer rates the seller", async ({
  page,
}) => {
  const buyer = await userIdForEmail(await signInVerifiedSeller(page));
  const order = await orderInState({ buyerId: buyer, status: "paid", priceCents: 800 });
  await page.goto(`/orders/${order.orderId}`);
  await page.getByRole("button", { name: "Confirm time" }).click();
  await expect(page.getByTestId("pickup-time")).toBeVisible();

  // The time came and went with no seller.
  await pickupTimePassed(order.orderId);
  await page.reload();
  await page.getByRole("button", { name: /didn't show$/ }).click();
  await expect(page.getByText("Noted. One more try: pick a new time below.")).toBeVisible();
  await expect(page.getByTestId("reschedule")).toContainText("The pickup was missed");
  await page.getByRole("button", { name: "Confirm time" }).click();
  await expect(page.getByText("Pickup time saved. The seller can see it.")).toBeVisible();
  await expect(page.getByTestId("reschedule")).toHaveCount(0);

  // This time it worked out.
  await page.getByRole("button", { name: "Picked up" }).click();
  await expect(page.getByText("Enjoy it! The seller gets paid now.")).toBeVisible();
  await page.getByText("Thumbs up").click();
  await page
    .getByLabel("A few words (optional, public)")
    .fill("Friendly and on time the second go.");
  await page.getByRole("button", { name: "Send rating" }).click();
  await expect(page.getByText("Thanks for the rating!")).toBeVisible();
  await expect(page.getByTestId("my-rating")).toHaveText(/thumbs up/);

  await page.goto(order.url);
  await expect(page.getByTestId("seller-reputation")).toContainText(/% positive · \d+ ratings?/);
  await expect(page.getByTestId("seller-reputation")).toContainText("missed pickup");
});
