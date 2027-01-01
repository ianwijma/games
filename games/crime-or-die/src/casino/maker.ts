/**
 * Who makes a table or a machine as soon as somebody wants to play at it. Only types. Each game has a maker beside its class, and
 * `makers.ts` is the list of them.
 *
 * - **It decides which way it is played there,** when every kind of house has its own: `wayIn` in `crooks.ts`.
 * - **The dice of that table are thrown in one row,** and what somebody rolls follows from their place in it. So a maker that throws one more
 *   or less, or in another order, gives everybody another evening. `features/casino/evening.test.ts` is red then.
 */
import type { Rng } from "../map/num";
import type { ThingName } from "../shops/kind";
import type { Unit } from "../shops/unit";
import type { Game } from "./game";
import type { View } from "./gameview";
import type { House } from "./house";

/** Where it stands. */
export interface Here {
  house: House;
  /** The dice of this table alone. */
  rng: Rng;
  /** The casino or the arcade: in a mall it is one of many shops on a floor. */
  shop: Unit;
  thing: ThingName;
}
/** `V`: what a page shows of it. */
export type Maker<V extends View> = (here: Here) => Game<V>;
/** What decides which way it is played: see `levelOf` in `house.ts`. */
export type Shop = Pick<Unit, "kind" | "mall">;
