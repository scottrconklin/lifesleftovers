import { marketplaceConfig } from "@/config/marketplace";

/**
 * When a seller's money goes to their bank (SPEC "What a sale really costs"): one run a week,
 * $15 minimum, nothing held more than 30 days. The run and the date shown to the seller both use
 * these rules, so they can't disagree.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** Far enough ahead to cover the 30-day rule plus slow clearing. */
const LOOKAHEAD_RUNS = 12;

export type WaitingSale = { cents: number; releasedAt: Date };

/**
 * What one run sends: the oldest sales first (pass them oldest first), as far as the cleared
 * balance goes. Nothing while that's under the minimum, unless one of them is overdue.
 */
export function salesToPay<T extends WaitingSale>(
  sales: readonly T[],
  availableCents: number,
  runAt: Date,
): T[] {
  const { minimumBalanceCents, maxHoldDays } = marketplaceConfig.payouts;
  const overdueBefore = runAt.getTime() - maxHoldDays * DAY_MS;
  const picked: T[] = [];
  let total = 0;
  for (const sale of sales) {
    if (total + sale.cents > availableCents) continue;
    picked.push(sale);
    total += sale.cents;
  }
  const overdue = picked.some((sale) => sale.releasedAt.getTime() <= overdueBefore);
  return total >= minimumBalanceCents || overdue ? picked : [];
}

/** The first weekly run after `after`. */
export function nextRunAfter(after: Date): Date {
  const { runWeekdayUtc, runHourUtc } = marketplaceConfig.payouts;
  const run = new Date(after);
  run.setUTCHours(runHourUtc, 0, 0, 0);
  run.setUTCDate(run.getUTCDate() + ((runWeekdayUtc - run.getUTCDay() + 7) % 7));
  if (run <= after) run.setUTCDate(run.getUTCDate() + 7);
  return run;
}

export type NextPayout = { date: Date; cents: number };

/** The first run that should send something, given what has cleared and what will by then. */
export function nextPayout(input: {
  /** Sales in the seller's Stripe balance and not paid out, oldest first. */
  sales: ReadonlyArray<WaitingSale & { paidAt: Date }>;
  availableCents: number;
  pending: ReadonlyArray<{ cents: number; availableOn: Date }>;
  lastPayoutAt: Date | null;
  now: Date;
}): NextPayout | null {
  const { intervalDays, settleDays } = marketplaceConfig.payouts;
  let run = nextRunAfter(input.now);
  for (let i = 0; i < LOOKAHEAD_RUNS; i++, run = nextRunAfter(run)) {
    // The same day of slack the run itself allows.
    const tooSoon =
      input.lastPayoutAt &&
      input.lastPayoutAt.getTime() > run.getTime() - (intervalDays - 1) * DAY_MS;
    if (tooSoon) continue;
    const cleared = input.pending
      .filter((p) => p.availableOn <= run)
      .reduce((sum, p) => sum + p.cents, input.availableCents);
    const settled = input.sales.filter(
      (s) => s.paidAt.getTime() <= run.getTime() - settleDays * DAY_MS,
    );
    const picked = salesToPay(settled, cleared, run);
    if (picked.length) return { date: run, cents: picked.reduce((sum, s) => sum + s.cents, 0) };
  }
  return null;
}
