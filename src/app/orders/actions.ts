"use server";

import { redirect } from "next/navigation";
import { withNext } from "@/lib/next-path";
import { getViewer, type Viewer } from "@/server/auth/session";
import { serverEnv } from "@/lib/env";
import {
  acceptOffer,
  confirmFreePickup,
  confirmPickup,
  declineOffer,
  disputeNoShow,
  refundOrder,
  reportNoShow,
  reportProblem,
  retryPayment,
  type ChargeResult,
} from "@/server/payments/orders";
import { payoutDashboardUrl, payoutSetupUrl } from "@/server/payments/payouts";
import { listMessages, sendMessage, type ChatMessage } from "@/server/orders/messages";
import { choosePickupTime } from "@/server/orders/pickup";
import { rateOrder } from "@/server/orders/ratings";
import { marketplaceConfig } from "@/config/marketplace";

/** Every order action re-checks who's signed in; the service checks they're the buyer/seller. */
async function member(orderId: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(withNext("/sign-in", `/orders/${orderId}`));
  return viewer;
}

const idFrom = (formData: FormData) => String(formData.get("orderId") ?? "");
const back = (orderId: string, note?: string): never =>
  redirect(`/orders/${orderId}${note ? `?done=${note}` : ""}`);

export async function confirmPickupAction(formData: FormData): Promise<void> {
  const orderId = idFrom(formData);
  const viewer = await member(orderId);
  const ok = await confirmPickup(orderId, viewer.id);
  back(orderId, ok ? "picked-up" : undefined);
}

/** A free item's winner has it. */
export async function confirmFreePickupAction(formData: FormData): Promise<void> {
  const orderId = idFrom(formData);
  const viewer = await member(orderId);
  const ok = await confirmFreePickup(orderId, viewer.id);
  back(orderId, ok ? "picked-up-free" : undefined);
}

/** "They didn't show", from the side that showed up. */
export async function reportNoShowAction(formData: FormData): Promise<void> {
  const orderId = idFrom(formData);
  const viewer = await member(orderId);
  const result = await reportNoShow(orderId, viewer.id);
  back(orderId, result === "not-allowed" ? undefined : `no-show-${result}`);
}

/** "That's not right": the person marked as a no-show disagrees. */
export async function disputeNoShowAction(formData: FormData): Promise<void> {
  const orderId = idFrom(formData);
  const viewer = await member(orderId);
  const ok = await disputeNoShow(String(formData.get("noShowId") ?? ""), viewer.id);
  back(orderId, ok ? "disputed" : undefined);
}

export type ReportState = { ok: boolean; message: string } | null;

export async function reportProblemAction(
  _prev: ReportState,
  formData: FormData,
): Promise<ReportState> {
  const orderId = idFrom(formData);
  const viewer = await member(orderId);
  const note = String(formData.get("note") ?? "").trim();
  if (note.length < 5) return { ok: false, message: "Tell us what's wrong in a few words." };
  const ok = await reportProblem(orderId, viewer.id, note);
  if (!ok) return { ok: false, message: "This order can't take a report anymore." };
  back(orderId, "reported");
  return null;
}

export async function refundAction(formData: FormData): Promise<void> {
  const orderId = idFrom(formData);
  const viewer = await member(orderId);
  const result = await refundOrder(orderId, { sellerId: viewer.id });
  back(orderId, result === "refunded" ? "refunded" : undefined);
}

export type RateState = { message: string } | null;

const RATE_ERRORS = {
  "not-allowed": "Ratings open after pickup.",
  "already-rated": "You've already rated this one.",
  "contact-details": "Ratings are public, so leave out phone numbers, emails and payment apps.",
  "too-long": `Keep the note under ${marketplaceConfig.ratings.noteMaxLength} characters.`,
} as const;

/** Thumbs up or down for the other person, after pickup. */
export async function rateOrderAction(_prev: RateState, formData: FormData): Promise<RateState> {
  const orderId = idFrom(formData);
  const viewer = await member(orderId);
  const choice = String(formData.get("rating") ?? "");
  if (choice !== "up" && choice !== "down") return { message: "Pick thumbs up or thumbs down." };
  const result = await rateOrder({
    orderId,
    raterId: viewer.id,
    positive: choice === "up",
    note: String(formData.get("note") ?? ""),
  });
  if (result !== "rated") return { message: RATE_ERRORS[result] };
  back(orderId, "rated");
  return null;
}

export type PickupTimeState = { message: string } | null;

const PICKUP_TIME_ERRORS = {
  "not-offered": "That time isn't available anymore. Pick another one.",
  "too-late": "Your pickup time has already started. Message the seller to sort it out.",
  "not-allowed": "This order can't take a pickup time.",
} as const;

/** The winner picks (or changes) the pickup time from the seller's windows. */
export async function choosePickupTimeAction(
  _prev: PickupTimeState,
  formData: FormData,
): Promise<PickupTimeState> {
  const orderId = idFrom(formData);
  const viewer = await member(orderId);
  const startsAt = String(formData.get("startsAt") ?? "");
  if (!startsAt) return { message: "Pick one of the times." };
  const result = await choosePickupTime(orderId, viewer.id, startsAt);
  if (result !== "saved") return { message: PICKUP_TIME_ERRORS[result] };
  back(orderId, "time");
  return null;
}

export type ChargeActionResult = { ok: true } | { ok: false; message: string };

function chargeMessage(result: ChargeResult): ChargeActionResult {
  switch (result.kind) {
    case "paid":
    case "processing":
      return { ok: true };
    case "failed":
      return { ok: false, message: "That didn't go through either. Try a different card." };
    default:
      return { ok: false, message: "This order has moved on. Refresh to see where it stands." };
  }
}

/** Charge again (after saving a new card, or just once more). */
export async function retryPaymentAction(orderId: string): Promise<ChargeActionResult> {
  const viewer = await member(orderId);
  return chargeMessage(await retryPayment(orderId, viewer.id));
}

export async function acceptOfferAction(orderId: string): Promise<ChargeActionResult> {
  const viewer = await member(orderId);
  return chargeMessage(await acceptOffer(orderId, viewer.id));
}

export async function declineOfferAction(formData: FormData): Promise<void> {
  const orderId = idFrom(formData);
  const viewer = await member(orderId);
  await declineOffer(orderId, viewer.id);
  back(orderId);
}

/** Off to Stripe's hosted payout setup (in dev with FAKE_CARDS=1, straight back). */
export type PayoutSetupState = { message: string } | null;

export async function startPayoutSetup(
  _prev: PayoutSetupState,
  formData: FormData,
): Promise<PayoutSetupState> {
  const viewer = await getViewer();
  if (!viewer) redirect(withNext("/sign-in", "/account/payouts"));
  const from = String(formData.get("from") ?? "/account/payouts");
  const safeFrom = from.startsWith("/") && !from.startsWith("//") ? from : "/account/payouts";
  const base = serverEnv().APP_URL;
  let url: string;
  try {
    url = await payoutSetupUrl(
      { id: viewer.id, email: viewer.email },
      {
        returnUrl: `${base}/account/payouts/return?from=${encodeURIComponent(safeFrom)}`,
        refreshUrl: `${base}/account/payouts/refresh`,
      },
    );
  } catch (error) {
    // Stripe down or misconfigured (e.g. Connect not turned on). Log the kind, never the details.
    const { code, type } = error as { code?: string; type?: string };
    console.warn("payout setup failed", { code: code ?? type ?? "unknown" });
    return { message: "We couldn't open payout setup just now. Try again in a few minutes." };
  }
  redirect(url);
}

// ---------------------------------------------------------------------------------------------
// Chat

export type ChatMessageDto = { id: string; body: string; createdAt: string; mine: boolean };

const dto = (m: ChatMessage): ChatMessageDto => ({ ...m, createdAt: m.createdAt.toISOString() });

export type SendMessageResult =
  { ok: true; message: ChatMessageDto } | { ok: false; error: string };

const SEND_ERRORS = {
  empty: "Write a message first.",
  "too-long": "That's a long one. Split it into a few messages.",
  closed: "This chat is closed now.",
  "not-allowed": "You can't message on this order.",
  "rate-limited": "Slow down a little: try again in a minute.",
} as const;

export async function sendMessageAction(orderId: string, body: string): Promise<SendMessageResult> {
  const viewer = await member(orderId);
  const result = await sendMessage({ orderId, senderId: viewer.id, body });
  return result.kind === "sent"
    ? { ok: true, message: dto(result.message) }
    : { ok: false, error: SEND_ERRORS[result.kind] };
}

/** New messages since `after` (an ISO time), for the open chat. */
export async function newMessagesAction(
  orderId: string,
  after: string | null,
): Promise<ChatMessageDto[]> {
  const viewer = await member(orderId);
  const since = after && !Number.isNaN(Date.parse(after)) ? new Date(after) : undefined;
  return (await listMessages(orderId, viewer.id, since)).map(dto);
}

/** "Manage payouts on Stripe": the seller's Express Dashboard (bank account, payout history). */
export async function openPayoutDashboard(): Promise<void> {
  const viewer = await getViewer();
  if (!viewer) redirect(withNext("/sign-in", "/account/payouts"));
  let url: string | null;
  try {
    url = await payoutDashboardUrl(viewer.id);
  } catch (error) {
    const { code, type } = error as { code?: string; type?: string };
    console.warn("payout dashboard failed", { code: code ?? type ?? "unknown" });
    url = null;
  }
  redirect(url ?? "/account/payouts?dashboard=unavailable");
}
