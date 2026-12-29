/** What cards are worth at blackjack. Pure. */
import { rankOf } from "../cards";

/** An ace is 11 as long as that fits: see `countOf`. */
export const worthOf = (card: number): number => {
  const rank = rankOf(card);
  return rank === 0 ? 11 : Math.min(10, rank + 1);
};

export interface Count {
  sum: number;
  /** An ace in it still counts as 11, so one more card can never be too much. */
  soft: boolean;
}

/** Hidden cards count for nothing. */
export function countOf(cards: readonly number[]): Count {
  let sum = 0;
  let aces = 0;
  for (const card of cards) {
    if (card < 0) continue;
    sum += worthOf(card);
    if (rankOf(card) === 0) aces++;
  }
  while (sum > 21 && aces > 0) {
    sum -= 10;
    aces--;
  }
  return { sum, soft: aces > 0 };
}

export const isBust = (cards: readonly number[]): boolean => countOf(cards).sum > 21;

/** An ace with a ten. After a split it is only 21: see `Hand.split`. */
export const isNatural = (cards: readonly number[]): boolean =>
  cards.length === 2 && countOf(cards).sum === 21;
