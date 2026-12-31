/** What a page shows of a racing machine. */
import type { View } from "./gameview";
import type { ScoreView } from "./scoreview";

/** On which kind of machine it is. */
export type Machine = "cabinet" | "seat" | "seats" | "bike";

export interface BrakesView extends View, ScoreView {
  game: "brakes";
  machine: Machine;
  /** Every machine has a street and a car of its own: a number from 0 to 999, see `designer/brakes/look.ts`. And which seat this is. */
  look: number;
  seat: number;
}
