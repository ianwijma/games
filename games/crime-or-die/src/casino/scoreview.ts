/** What a page shows of every game that is played for points. */

/** What a page hears of every machine like this. */
export interface ScoreView {
  price: number;
  /** Goes up with every play, and what this one begins with. */
  round: number;
  seed: number;
  phase: "idle" | "on";
  /** The record that stands there, and whether somebody who plays set it. */
  best: number;
  beaten: boolean;
  /** Their last score, or null, and what that paid. */
  score: number | null;
  paid: number;
}
