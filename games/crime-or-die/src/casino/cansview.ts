/** What a page shows of the tin cans. */
import type { CansName } from "./cansmachines";
import type { View } from "./gameview";
import type { ScoreView } from "./scoreview";

export interface CansView extends View, ScoreView {
  game: "cans";
  machine: CansName;
  /** What fell out, by its place in `PRIZES`, or null. */
  got: number | null;
}
