/**
 * How the screen writes numbers. Money is a whole number on the x100 scale (d148) and is shown as
 * that whole number: the screen only adds the sign and the thousands. Nothing is divided or rounded.
 */

/** `10000` -> "10,000". Negative or odd input is shown as 0. */
export function groupDigits(n: number): string {
  const whole = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  // Grouped by hand: `toLocaleString` differs between devices and money must look the same.
  return String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** `10000` -> "$10,000". */
export const formatMoney = (n: number): string => `$${groupDigits(n)}`;

/** Whole seconds as "m:ss" ("0:07", "30:00"). */
export function formatClock(seconds: number): string {
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The share of the quota earned, 0 to 1 (a quota of 0 reads as done). */
export const quotaShare = (earned: number, quota: number): number =>
  quota > 0 ? Math.max(0, Math.min(1, earned / quota)) : 1;
