/** What a page shows of a roulette table. */
import type { Thrown } from "./boards";
import type { View } from "./gameview";

/** - bet: chips go on the table. shows: no more bets, everybody sees the result come. paid: who got what. */
export type BoardPhase = "bet" | "shows" | "paid";

/** So many dollars on a field. */
export type Stake = [field: number, much: number];
export interface BoardView extends View {
  game: "roulette";
  round: number;
  phase: BoardPhase;
  /** Seconds left to bet, and how many there were. Null: nobody is in a hurry. */
  left: number | null;
  of: number;
  chips: readonly number[];
  /** The most on something simple. Of a field: see `mostOn`. */
  most: number;
  mine: Stake[];
  others: { seat: number; bets: Stake[]; won: number; ready: boolean }[];
  /** What came out. Empty as long as they can still bet. */
  result: number[];
  /** The ball that brings it, and how many seconds ago it was "no more bets". */
  roll?: Thrown & { since: number };
  /** The results before this one, the newest first. */
  before: number[][];
  ready: boolean;
  /** Dollars of the same bets as the last time, or 0. */
  again: number;
  /** What came back for them in this round, and what they had on the table. */
  won: number;
  decided: number;
  seat: number;
  /** Nobody looks: on this field a chip still fits, of so much at most. */
  late?: Stake;
}
