/** What a page shows of every money wheel. */
import type { Hangs, Swung } from "@games/wheels/upright";
import type { View } from "./gameview";

export interface Roll extends Swung {
  id: number;
  seat: number;
}
export interface WheelBase extends View {
  game: "moneywheel";
  /**
   * - bet: chips go down. swing: it waits for `turn`. turns: nobody knows yet where it ends.
   * - choose (`stay`): do they stay on? told: this is how it ended, and everybody looks.
   */
  phase: "bet" | "swing" | "turns" | "choose" | "told";
  /** Who swings it. */
  turn: number;
  /** They can swing it now. Alone that is as soon as there is something on it. */
  swings: boolean;
  /** How many swings there were at this wheel. */
  n: number;
  hangs: Hangs;
  /** The last swing, and how many seconds ago it was let go. */
  roll: (Roll & { since: number }) | null;
  seat: number;
  /** Seconds left, and how many there were. Null: nobody is in a hurry. */
  left: number | null;
  of: number;
  chips: readonly number[];
  /** The most that somebody can put on something simple. */
  most: number;
  ready: boolean;
  /** Dollars of the same bet as the last time, or 0. */
  again: number;
  /** How often they got money here, the last time how much, and what they had put in for it. 0 as soon as they bet again. */
  round: number;
  won: number;
  bet: number;
  /** How much richer or poorer the last swing made them. */
  gain: number;
}
