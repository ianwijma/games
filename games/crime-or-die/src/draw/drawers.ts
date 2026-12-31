/**
 * What is drawn while somebody plays, one drawer for each thing. **Written by hand, in the order in which it is drawn:** where two
 * things are just as high, you see the first one. Nothing adds itself when its file loads.
 *
 * It begins empty. What is not in here yet, `play.ts` still calls by name. It walks this list on two spots:
 *
 * - `street`, in `drawPlay`: right behind the marks of a race, and before the loose cars. The first to move in is the boat race, and
 *   there it is drawn at the very moment that it is today.
 * - `below`, in `drawBelow`: behind the people and the officers in a station, and before what lies there. A race has nothing there.
 *
 * One list is enough for both: in the metro things are drawn in the same order as on the street, only fewer of them. So whoever turns
 * all of `play.ts` into drawers gives each its place in here, and nothing has to stand in two lists.
 */
import type { World } from "../play/world";
import type { Life } from "./life";
import type { Other } from "./other";

/**
 * What every drawer gets for one picture. It is one object, so there can be more in it later without a change in any drawer.
 *
 * **A drawer may not change the game,** because a page draws as often as its screen wants. Nothing stops one that does: it gets the
 * whole `World` and the whole `Life`, and no type or test sees it. Into the `Life` all of them write, so there the order of the list
 * counts. Whoever switches something on in there, such as `drowns` of `life.solids`, switches it off again.
 */
export interface Drawing {
  /** Where everything goes that is drawn: on the street, in a shop, in a storm drain, or as light. */
  readonly life: Life;
  readonly world: World;
  /** Everybody else who plays. */
  readonly others: readonly Other[];
  /** Seconds, on the clock of the picture. */
  readonly clock: number;
}

export interface Drawer {
  /** In the picture of the street, and of the shop somebody is in. */
  street?(at: Drawing): void;
  /** In the picture of the floor of the metro that whoever plays is on. */
  below?(at: Drawing): void;
}

export const DRAWERS: readonly Drawer[] = [];
