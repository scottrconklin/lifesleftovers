/** Display rules for the admin launch metrics (no database; unit-tested). */

/** Whole-number percent, or a dash when there's nothing to divide by. */
export function percentLabel(part: number, whole: number): string {
  if (whole <= 0) return "–";
  return `${Math.round((part * 100) / whole)}%`;
}

/** Sell-through counts only auctions that have ended (open ones haven't had their chance). */
export function sellThroughLabel(sold: number, unsold: number): string {
  return percentLabel(sold, sold + unsold);
}

/** One decimal place ("1.4"), for averages like bidders per item. */
export function averageLabel(value: number): string {
  return (Math.round(value * 10) / 10).toFixed(1);
}
