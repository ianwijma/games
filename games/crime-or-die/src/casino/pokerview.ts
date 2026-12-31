/** What a page shows of a poker table. */
import type { PokerView as Cards } from "@games/cards/poker";
import type { View } from "./gameview";

export interface PokerView extends View {
  game: "poker";
  round: number;
  /** All that this one may know. */
  cards: Cards;
  /** Whole seconds left. Null: nobody waits for somebody. */
  left: number | null;
  /** What a step costs now, or in the next hand. */
  first: number;
  chips: readonly number[];
  /** Which of them is yours. */
  seat: number;
  /** Who is of the house, and which one of `GUESTS` that is. */
  guests: [seat: number, who: number][];
  /** Those who are in the next hand, and paid for it. */
  ready: number[];
}
