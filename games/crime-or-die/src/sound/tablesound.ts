/**
 * What is heard of a casino or arcade game without a desk of its own, besides what they win. Only types. The list of all games is in `tables.ts`,
 * and one that has more to say than a win has it in `games/<game>.ts`.
 */
import type { View } from "../casino/gameview";
import type { Takings } from "../casino/takings";

/** `V`: what a page shows of the game. All of these only go up within one round. */
export interface TableSound<V extends View> {
  /** Dollars on the table. When there are more, a chip goes down. */
  chips?: (table: V) => number;
  /** They had something on it, and it is over. Without a win the dealer takes it. */
  over?: (table: V, own: Takings) => boolean;
}
