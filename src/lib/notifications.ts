import { formatCents } from "@/lib/money";

/**
 * What each notification says (SPEC "Notifications"; voice: warm, plain, a light wink). Pure, so
 * the words are tested without sending anything.
 */

export const NOTIFICATION_KINDS = {
  outbid: { label: "Outbid", receipt: false },
  question: { label: "A question on something you're selling", receipt: false },
  answered: { label: "A seller answers your question", receipt: false },
  message: { label: "A message from your buyer or seller", receipt: false },
  ending_soon: { label: "Ending in an hour (things you bid on or watch)", receipt: false },
  pickup_reminder: { label: "Pickup reminders", receipt: false },
  first_bid: { label: "First bid on something you're selling", receipt: false },
  selling_ending_soon: { label: "Ending in an hour (things you're selling)", receipt: false },
  withdrawn: { label: "A seller withdraws something you bid on or watch", receipt: false },
  won: { label: "You won", receipt: true },
  sale_withdrawn: { label: "A seller withdraws something you bought", receipt: true },
  paid: { label: "Payment receipts", receipt: true },
  sold: { label: "You sold something", receipt: true },
  payout_sent: { label: "Payouts sent", receipt: true },
} as const;
export type NotificationKind = keyof typeof NOTIFICATION_KINDS;

export type NotificationData =
  | { kind: "outbid"; listingId: string; title: string; priceCents: number }
  | { kind: "question"; listingId: string; listingPath?: string; title: string; question: string }
  | {
      kind: "answered";
      listingId: string;
      listingPath?: string;
      title: string;
      question: string;
      answer: string;
    }
  | { kind: "message"; orderId: string; title: string; from: string }
  | { kind: "ending_soon"; listingId: string; title: string; priceCents: number; bidCount: number }
  | { kind: "first_bid"; listingId: string; title: string; priceCents: number }
  | {
      kind: "selling_ending_soon";
      listingId: string;
      title: string;
      priceCents: number;
      bidCount: number;
    }
  | { kind: "withdrawn"; listingId: string; title: string; reason: string }
  | { kind: "sale_withdrawn"; orderId: string; title: string; reason: string; refundCents: number }
  | { kind: "won"; orderId: string; title: string; totalCents: number; free: boolean }
  | { kind: "paid"; orderId: string; title: string; totalCents: number; cardLast4: string | null }
  | {
      kind: "pickup_reminder";
      orderId: string;
      title: string;
      when: string;
      role: "buyer" | "seller";
    }
  | { kind: "sold"; orderId: string; title: string; priceCents: number; free: boolean }
  | { kind: "payout_sent"; amountCents: number };

export type NotificationMessage = { title: string; body: string; url: string };

/** Question notices open the listing at its questions, not at the top. */
function questionsUrl(data: { listingId: string; listingPath?: string }): string {
  return `${data.listingPath ?? `/listings/${data.listingId}`}#questions`;
}

export function notificationMessage(data: NotificationData): NotificationMessage {
  switch (data.kind) {
    case "outbid":
      return {
        title: `Outbid! Someone wants that ${data.title} more.`,
        body: `It's at ${formatCents(data.priceCents)} now. Bid again before it ends.`,
        url: `/listings/${data.listingId}`,
      };
    case "question":
      return {
        title: `A question about your ${data.title}`,
        body: `"${data.question}" Answer on the listing, where everyone can see it.`,
        url: questionsUrl(data),
      };
    case "answered":
      return {
        title: `The seller answered: ${data.title}`,
        body: `You asked "${data.question}" They said "${data.answer}"`,
        url: questionsUrl(data),
      };
    case "message":
      return {
        title: `${data.from} sent you a message about ${data.title}`,
        body: "Open it to read and reply.",
        url: `/orders/${data.orderId}/chat`,
      };
    case "ending_soon":
      return {
        title: `${data.title} ends in an hour`,
        body: `It's at ${formatCents(data.priceCents)} with ${data.bidCount} ${data.bidCount === 1 ? "bid" : "bids"}.`,
        url: `/listings/${data.listingId}`,
      };
    case "first_bid":
      return {
        title: `First bid on your ${data.title}!`,
        body: `It's at ${formatCents(data.priceCents)}. We'll tell you again an hour before it ends.`,
        url: `/listings/${data.listingId}`,
      };
    case "selling_ending_soon":
      return {
        title: `Your ${data.title} ends in an hour`,
        body:
          data.bidCount === 0
            ? "No bids yet. A good time to share the link."
            : `It's at ${formatCents(data.priceCents)} with ${data.bidCount} ${data.bidCount === 1 ? "bid" : "bids"}.`,
        url: `/listings/${data.listingId}`,
      };
    case "withdrawn":
      return {
        title: `Withdrawn: ${data.title}`,
        body: `The seller pulled it from the auction. ${data.reason}. Nothing is charged.`,
        url: `/listings/${data.listingId}`,
      };
    case "sale_withdrawn":
      return {
        title: `Sale off: ${data.title}`,
        body: `The seller withdrew it. ${data.reason}. ${data.refundCents > 0 ? `We're refunding all ${formatCents(data.refundCents)} to your card.` : "Nothing is charged."}`,
        url: `/orders/${data.orderId}`,
      };
    case "won":
      return data.free
        ? {
            title: `You won the draw for ${data.title}!`,
            body: "It's yours, free. Pick a pickup time from the seller's windows.",
            url: `/orders/${data.orderId}`,
          }
        : {
            title: `You won ${data.title}!`,
            body: `We're charging ${formatCents(data.totalCents)} to your card. Then pick a pickup time.`,
            url: `/orders/${data.orderId}`,
          };
    case "paid":
      return {
        title: `Paid: ${data.title}`,
        body: `We charged ${formatCents(data.totalCents)}${data.cardLast4 ? ` to your card ending ${data.cardLast4}` : ""}. The seller is paid after you pick it up.`,
        url: `/orders/${data.orderId}`,
      };
    case "pickup_reminder":
      return {
        title: `Pickup soon: ${data.title}`,
        body:
          data.role === "buyer"
            ? `${data.when}. The address is on your order.`
            : `${data.when}. The buyer is coming to pick it up.`,
        url: `/orders/${data.orderId}`,
      };
    case "sold":
      return data.free
        ? {
            title: `Claimed! Someone won the draw for ${data.title}`,
            body: "They'll pick a time from your pickup windows.",
            url: `/orders/${data.orderId}`,
          }
        : {
            title: `Sold! ${data.title} went for ${formatCents(data.priceCents)}`,
            body: "We're charging the buyer now. Payment protection holds the money until pickup.",
            url: `/orders/${data.orderId}`,
          };
    case "payout_sent":
      return {
        title: `Payout sent: ${formatCents(data.amountCents)}`,
        body: "It's on its way to your bank and usually lands in 1 to 2 business days.",
        url: "/account/payouts",
      };
  }
}

/** Whether a channel goes out, given the member's choice (receipts always email). */
export function shouldSend(
  kind: NotificationKind,
  channel: "email" | "push",
  choice: { email: boolean; push: boolean } | undefined,
): boolean {
  if (channel === "email" && NOTIFICATION_KINDS[kind].receipt) return true;
  return choice ? choice[channel] : true;
}
