/**
 * Halfway a round of the squeeze: what a bet is worth now, and what as much again on it would win. Every price is what it is
 * worth on average, so nobody gets richer or poorer by taking it. Pure.
 */
import { type Chances, paysNow, priceOf } from "./count";

/** Money on a side. `more`: as much again, put there halfway, and what that wins besides itself. */
export interface Halfway {
  much: number;
  more: { much: number; wins: number } | null;
}
/** What this bet is worth now, in whole dollars. */
export const worthNow = ({ much, more }: Halfway, now: Chances): number =>
  Math.round(
    much * priceOf(now) + (more ? (more.much + more.wins) * now.win + more.much * now.tie : 0),
  );
/** What as much again would win now. Null: it is decided. */
export function moreWins({ much }: Pick<Halfway, "much">, now: Chances): number | null {
  const each = paysNow(now);
  return each === null ? null : Math.round(much * each);
}
/** It can still go both ways, or end in a draw. */
export const isUndecided = ({ win, tie }: Chances): boolean =>
  [win, tie, 1 - win - tie].filter((part) => part > 0.005).length > 1;
/** What comes back at the end. `won`: their side did, or null when nobody did. */
export function backFor({ much, more }: Halfway, won: boolean | null): number {
  if (won === null) return much + (more?.much ?? 0);
  return won ? much * 2 + (more ? more.much + more.wins : 0) : 0;
}
