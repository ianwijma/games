/** What a page shows of three dice for a streak. */
import type { DomeBase } from "./domeview";

export interface Guess {
  up: boolean;
  /** How many dice were open. */
  at: number;
  /** What they have when it is right. */
  to: number;
}
export interface StreakView extends DomeBase {
  way: "streak";
  /** They can still change something. */
  asks: boolean;
  /** It has to be higher or lower than this. */
  than: number;
  pot: number;
  laid: number;
  put: number;
  guess: Guess | null;
  waits: boolean;
  run: number;
  ready: boolean;
  again: number;
  others: {
    seat: number;
    pot: number;
    /** What they say, once everybody has said it. */
    up: boolean | null;
    ready: boolean;
    run: number;
    gain: number;
  }[];
}
