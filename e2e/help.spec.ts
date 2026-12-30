import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { signInWithEmailLink } from "./helpers/accounts";

const MAILPIT = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:54324";

test("the footer is on the pages people read, not on focused screens", async ({ page }) => {
  for (const path of ["/", "/browse", "/how-it-works", "/help", "/terms", "/privacy"]) {
    await page.goto(path);
    const footer = page.locator("footer");
    await expect(footer.getByRole("link", { name: "Help & contact" })).toHaveAttribute(
      "href",
      "/help",
    );
    await expect(footer.getByText(`© ${new Date().getFullYear()}`)).toBeVisible();
  }
  await page.goto("/sign-in");
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.locator("footer")).toHaveCount(0);
});

test("anyone can read the answers; only members can write to us", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/help");
  await page.getByText("I didn't get an email").click();
  await expect(page.getByText("Check your spam or junk folder")).toBeVisible();
  await expect(page.getByLabel("Your message")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sign in to write to us" })).toHaveAttribute(
    "href",
    "/sign-in?next=%2Fhelp",
  );

  const email = await signInWithEmailLink(page, undefined, "/help");
  const topic = page.getByLabel("What's it about?");
  const message = page.getByLabel("Your message");
  const send = page.getByRole("button", { name: "Send message" });

  // Refused: what was typed stays.
  await topic.selectOption("Selling");
  await message.fill("too short");
  await send.click();
  await expect(page.getByText("Tell us a little more")).toBeVisible();
  await expect(topic).toHaveValue("Selling");
  await expect(message).toHaveValue("too short");

  const marker = `help-${randomUUID().slice(0, 8)}`;
  await message.fill(`My photo won't upload. ${marker}`);
  await send.click();
  await expect(page.getByText("Sent. We'll write back to your email.")).toBeVisible();
  await expect(message).toHaveValue("");

  // It reaches our address, and "Reply" goes to the member.
  let id = "";
  await expect
    .poll(async () => {
      const res = await fetch(`${MAILPIT}/api/v1/search?query=${marker}`);
      const found = (await res.json()) as { messages?: { ID: string }[] };
      id = found.messages?.[0]?.ID ?? "";
      return id !== "";
    })
    .toBe(true);
  const mail = (await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json()) as {
    Subject: string;
    To: { Address: string }[];
    ReplyTo: { Address: string }[];
  };
  expect(mail.Subject).toMatch(/^Help: Selling/);
  expect(mail.To[0]?.Address).toBe("hello@lifesleftovers.com");
  expect(mail.ReplyTo[0]?.Address).toBe(email);

  await page.goto("/account");
  await expect(page.getByRole("link", { name: "Help and contact" })).toBeVisible();
  await expect(page.locator("footer")).toBeVisible();
});
