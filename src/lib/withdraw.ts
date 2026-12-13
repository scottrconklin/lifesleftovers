/**
 * Withdrawing an item that people are already counting on (SPEC "Withdraw an item"): the reasons
 * a seller can give, and when the button shows. Pure, so the rules are tested without a database.
 */

import type { OrderStatus } from "./orders";

export const WITHDRAW_REASONS = [
  { slug: "damaged", label: "It got damaged" },
  { slug: "lost_or_stolen", label: "It was lost or stolen" },
  { slug: "unavailable", label: "It's no longer available" },
  { slug: "other", label: "Something else" },
] as const;

export type WithdrawReason = (typeof WITHDRAW_REASONS)[number]["slug"];
export const WITHDRAW_REASON_SLUGS = WITHDRAW_REASONS.map((r) => r.slug) as [
  WithdrawReason,
  ...WithdrawReason[],
];

export const WITHDRAW_NOTE_MAX = 200;

export const isWithdrawReason = (value: string): value is WithdrawReason =>
  WITHDRAW_REASON_SLUGS.includes(value as WithdrawReason);

export const withdrawReasonLabel = (reason: WithdrawReason) =>
  WITHDRAW_REASONS.find((r) => r.slug === reason)!.label;

/**
 * After the sale: up to pickup. Not while the card is being charged, and a reported problem has
 * its own refund button.
 */
export function canWithdrawOrder(order: { status: OrderStatus; pickedUpAt: Date | null }): boolean {
  if (order.pickedUpAt) return false;
  return ["paid", "payment_failed", "offered", "claimed"].includes(order.status);
}
