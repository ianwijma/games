/** Playing cards as numbers from 0 to 51: thirteen of every suit, the ace first, as in `@games/cards`. Pure. */
export const SUITS = ["spades", "hearts", "clubs", "diamonds"] as const;
export const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;
/** The back of a card: which one it is nobody may know yet. */
export const HIDDEN = -1;
export const rankOf = (card: number): number => card % 13;
export const suitOf = (card: number): number => Math.floor(card / 13);
export const nameOf = (card: number): string =>
  card < 0 ? "a hidden card" : `${RANKS[rankOf(card)]} of ${SUITS[suitOf(card)]}`;
