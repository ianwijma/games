/**
 * What a casino or arcade game is on the screen of who plays it. Only types, and it knows none of the games: the list of them is in `panels.ts`.
 *
 * **A new game,** once it is in the lists of the rules (see `casino/gamedef.ts`): its panel in a folder here, with a `panel.tsx` that says this
 * about it, and its line in `panels.ts`. The compiler names a game that has none.
 *
 * Everything round the game itself `casino.tsx` does: the name of the house, how to get up, and how much of the city it covers.
 */
import type { ComponentType } from "react";
import type { View } from "../casino/gameview";
import type { Takings } from "../casino/takings";
import type { CasinoProps } from "./casinoparts";

/** What stands between the coins when they win. The usual ones are in `winwords.ts`. */
export type Says<V extends View> = (table: V, takings: Takings) => string;

/** `V`: what a page shows of the game. */
export interface Panel<V extends View> {
  /** The game. One that is played in another way in every kind of house chooses here which of them it is. */
  Show: ComponentType<CasinoProps & { table: V }>;
  /**
   * What the coins over the panel say. **"own": it shows how it ends in its own time,** because the cards, the ball, the drums or the dice have
   * to say it first. Then it has to draw a `Party` itself: without one nobody sees coins when they win, and **the compiler does not say so.** The
   * slot machine has none, because its own coins are real.
   */
  party: Says<V> | "own";
  /** What stands beside the name of the house. "none": not even that name, because the game has more to say there. */
  header?: ComponentType<{ table: V }> | "none";
}
