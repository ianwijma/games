/** Playing cards as numbers from 0 to 51: thirteen of every suit, the ace first. And the shoe they come out of. Pure. */
import type { Rng } from "../map/index";

export const SUITS = ["spades", "hearts", "clubs", "diamonds"] as const;
export const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;
/** The back of a card: which one it is nobody may know yet. */
export const HIDDEN = -1;
export const rankOf = (card: number): number => card % 13;
export const suitOf = (card: number): number => Math.floor(card / 13);
export const nameOf = (card: number): string =>
  card < 0 ? "a hidden card" : `${RANKS[rankOf(card)]} of ${SUITS[suitOf(card)]}`;

/** What a card counts at blackjack. An ace is 11 as long as that fits: see `countOf`. */
export const worthOf = (card: number): number => {
  const rank = rankOf(card);
  return rank === 0 ? 11 : Math.min(10, rank + 1);
};
/** What a hand counts. `soft`: an ace in it still counts as 11, so one more card can never be too much. */
export function countOf(cards: readonly number[]): { sum: number; soft: boolean } {
  let sum = 0;
  let aces = 0;
  for (const c of cards) {
    if (c < 0) continue;
    sum += worthOf(c);
    if (rankOf(c) === 0) aces++;
  }
  while (sum > 21 && aces > 0) {
    sum -= 10;
    aces--;
  }
  return { sum, soft: aces > 0 };
}
export const isNatural = (cards: readonly number[]): boolean =>
  cards.length === 2 && countOf(cards).sum === 21;

/** Decks in a shoe, and which part of it may be left before it is shuffled again. */
const [DECKS, LAST] = [4, 0.25];
/** Four decks, shuffled. Whoever remembers what is gone knows something: that is allowed, and hard. */
export class Shoe {
  private cards: number[] = [];
  /** It was shuffled so many times. */
  shuffles = 0;
  constructor(private readonly rng: Rng) {
    this.shuffle();
  }
  private shuffle() {
    const all = Array.from({ length: DECKS * 52 }, (_, k) => k % 52);
    for (let k = all.length - 1; k > 0; k--) {
      const other = this.rng.int(k + 1);
      [all[k], all[other]] = [all[other] as number, all[k] as number];
    }
    this.cards = all;
    this.shuffles++;
  }
  /** Between two rounds only, or a card that lies on the table comes twice. */
  tidy() {
    if (this.cards.length < DECKS * 52 * LAST) this.shuffle();
  }
  draw(): number {
    if (this.cards.length === 0) this.shuffle();
    return this.cards.pop() as number;
  }
}
