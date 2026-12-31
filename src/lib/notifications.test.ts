import { describe, expect, it } from "vitest";
import { notificationMessage, shouldSend } from "./notifications";

describe("notificationMessage", () => {
  it("speaks in the brand voice and links to the right place", () => {
    expect(
      notificationMessage({ kind: "outbid", listingId: "l1", title: "toaster", priceCents: 900 }),
    ).toEqual({
      title: "Outbid! Someone wants that toaster more.",
      body: "It's at $9 now. Bid again before it ends.",
      url: "/listings/l1",
    });
    expect(
      notificationMessage({
        kind: "paid",
        orderId: "o1",
        title: "Lamp",
        totalCents: 2200,
        cardLast4: "4242",
      }).body,
    ).toBe("We charged $22 to your card ending 4242. The seller is paid after you pick it up.");
    expect(notificationMessage({ kind: "payout_sent", amountCents: 4500 })).toMatchObject({
      title: "Payout sent: $45",
      url: "/account/payouts",
    });
  });

  it("carries a question to the seller and the answer back to whoever asked", () => {
    const base = { listingId: "l1", title: "Stockpot", question: "Does it have a lid?" };
    expect(notificationMessage({ kind: "question", ...base })).toEqual({
      title: "A question about your Stockpot",
      body: '"Does it have a lid?" Answer on the listing, where everyone can see it.',
      url: "/listings/l1#questions",
    });
    const listingPath = "/listings/AB12C-stockpot";
    expect(notificationMessage({ kind: "answered", ...base, listingPath, answer: "Yes." })).toEqual(
      {
        title: "The seller answered: Stockpot",
        body: 'You asked "Does it have a lid?" They said "Yes."',
        url: "/listings/AB12C-stockpot#questions",
      },
    );
    // Nudges, not receipts: members can turn them off.
    expect(shouldSend("question", "email", { email: false, push: true })).toBe(false);
    expect(shouldSend("answered", "push", { email: true, push: false })).toBe(false);
  });

  it("has words for free items too", () => {
    expect(
      notificationMessage({ kind: "won", orderId: "o", title: "Bricks", totalCents: 0, free: true })
        .title,
    ).toBe("You won the draw for Bricks!");
    expect(
      notificationMessage({
        kind: "sold",
        orderId: "o",
        title: "Bricks",
        priceCents: 0,
        free: true,
      }).title,
    ).toBe("Claimed! Someone won the draw for Bricks");
  });

  it("points a message notice at the chat, without quoting it", () => {
    expect(
      notificationMessage({ kind: "message", orderId: "o", title: "Lava lamp", from: "Sam T." }),
    ).toEqual({
      title: "Sam T. sent you a message about Lava lamp",
      body: "Open it to read and reply.",
      url: "/orders/o/chat",
    });
    expect(shouldSend("message", "email", { email: false, push: true })).toBe(false);
  });

  it("reminds each side differently", () => {
    const base = {
      kind: "pickup_reminder",
      orderId: "o",
      title: "Mower",
      when: "Today, 5–8 PM",
    } as const;
    expect(notificationMessage({ ...base, role: "buyer" }).body).toBe(
      "Today, 5–8 PM. The address is on your order.",
    );
    expect(notificationMessage({ ...base, role: "seller" }).body).toBe(
      "Today, 5–8 PM. The buyer is coming to pick it up.",
    );
  });
});

describe("shouldSend", () => {
  it("lets members turn off nudges on either channel", () => {
    expect(shouldSend("outbid", "email", undefined)).toBe(true);
    expect(shouldSend("outbid", "email", { email: false, push: true })).toBe(false);
    expect(shouldSend("ending_soon", "push", { email: true, push: false })).toBe(false);
  });

  it("always emails receipts, but push is optional", () => {
    expect(shouldSend("paid", "email", { email: false, push: false })).toBe(true);
    expect(shouldSend("payout_sent", "push", { email: true, push: false })).toBe(false);
  });
});
