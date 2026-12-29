/**
 * Playing cards as numbers from 0 to 51: thirteen of every suit, the ace first. And the shoe they
 * come out of. Plain JSON and pure, so a table can move to another device in the middle of a hand.
 */

export const SUITS = ["spades", "hearts", "clubs", "diamonds"] as const;
export const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;
export type Suit = (typeof SUITS)[number];
export type Rank = (typeof RANKS)[number];

/** The back of a card: which one it is nobody may know yet. */
export const HIDDEN = -1;

/** 0 is an ace, 12 a king. */
export const rankOf = (card: number): number => card % 13;
/** Its place in `SUITS`. */
export const suitOf = (card: number): number => Math.floor(card / 13);
export const nameOf = (card: number): string =>
  card < 0 ? "a hidden card" : `${RANKS[rankOf(card)]} of ${SUITS[suitOf(card)]}`;

/** Where luck comes from: `ctx.random` of a game fits. */
export interface Dice {
  /** A whole number from 0 up to, but not with, this one. */
  int(below: number): number;
}

/** Some decks, shuffled. Whoever remembers what is gone knows something: that is allowed, and hard. */
export interface Shoe {
  /** What is left in it. The next card is the last one of the list. */
  cards: number[];
  decks: number;
  /** It was shuffled so many times. */
  shuffles: number;
}

function shuffled(decks: number, dice: Dice): number[] {
  const all = Array.from({ length: decks * 52 }, (_, k) => k % 52);
  for (let k = all.length - 1; k > 0; k--) {
    const other = dice.int(k + 1);
    [all[k], all[other]] = [all[other] as number, all[k] as number];
  }
  return all;
}

export const openShoe = (decks: number, dice: Dice): Shoe => ({
  cards: shuffled(decks, dice),
  decks,
  shuffles: 1,
});

/**
 * Shuffles it again when less than this part of it is left. Between two rounds only, or a card that
 * lies on the table comes twice. Says whether it did.
 */
export function tidy(shoe: Shoe, least: number, dice: Dice): boolean {
  if (shoe.cards.length >= shoe.decks * 52 * least) return false;
  shoe.cards = shuffled(shoe.decks, dice);
  shoe.shuffles++;
  return true;
}

export function draw(shoe: Shoe, dice: Dice): number {
  if (shoe.cards.length === 0) tidy(shoe, 1, dice);
  return shoe.cards.pop() as number;
}
