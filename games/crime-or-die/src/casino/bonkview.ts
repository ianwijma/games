/** What a page shows of a hammer game. */
import type { View } from "./gameview";
import type { ScoreView } from "./scoreview";

export interface BonkView extends View, ScoreView {
  game: "bonk";
  /** Every machine has a hammer, hats and paint of its own: a number from 0 to 999, see `designer/bonk/look.ts`. */
  look: number;
  /** What fell out, by its place in `PRIZES`, or null. */
  got: number | null;
}
