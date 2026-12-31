/** What a page shows of every table with three dice. */
import type { View } from "./gameview";

/** See `DomeView` in `@games/tumble/dome`: the picture asks the same. */
export type DomePhase = "shake" | "bet" | "look" | "judge" | "guess" | "open" | "told";

/** What a page hears of any table with a dome. */
export interface DomeBase extends View {
  game: "dice";
  phase: DomePhase;
  /** Who has the dome, or -1: the table opens it itself. */
  turn: number;
  /** `liar`: who has to believe it. */
  judge: number | null;
  /** How many shakes there were. */
  n: number;
  /** What came to light under the dome, and how many come with the next lift. */
  opened: number[];
  opens: number;
  /** `liar`: what lies outside, for all to see. And whether it stayed there. */
  out: number | null;
  stays: boolean;
  /** `liar`: all three, for who looked. */
  mine: number[] | null;
  /** What comes to light now, for who has hold of the dome. */
  next: number[] | null;
  seat: number;
  /** Seconds left, and how many there were. Null: nobody is in a hurry. */
  left: number | null;
  of: number;
  chips: readonly number[];
  /** The most that somebody can put in, and the most that it can bring. */
  most: number;
  cap: number;
  /** How often they got money here, the last time how much, and what they had put in for it. 0 as soon as they bet again. */
  round: number;
  won: number;
  bet: number;
  /** How much richer or poorer the last one made them. */
  gain: number;
}
