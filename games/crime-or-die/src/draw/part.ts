/**
 * What a drawer is: one thing that is drawn while somebody plays, in a file of its own. The list of them is in `drawers.ts`, and its
 * order is the order in which they are drawn. Only types in here, so who makes a drawer does not need that list.
 */
import type { World } from "../play/world";
import type { Inside } from "../shops/inside";
import type { Bounds } from "./gl";
import type { Life } from "./life";
import type { Other } from "./other";
import type { Camera, Indoors } from "./viewstate";
import type { Spray } from "./water";

/**
 * What every drawer gets for one picture. It is one object, so there can be more in it later without a change in any drawer.
 *
 * **A drawer may not change the game,** because a page draws as often as its screen wants. Nothing stops one that does: it gets the
 * whole `World` and the whole `Life`, and no type or test sees it. Into the `Life` all of them write, so there the order of the list
 * counts. Whoever switches something on in there, such as `drowns` of `life.solids`, switches it off again.
 *
 * **Beside its boxes a drawer may leave only two things for whoever comes after it:** `life.glows`, the light, and `life.bites`, what is
 * cut out of the houses. Both are empty again when the next picture begins.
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

/** What there is to know of a picture of the street when nobody plays: somebody only looks into a shop. */
export interface Looking {
  readonly life: Life;
  readonly clock: number;
  /** The edges of the screen on the map. What is outside of them does not have to be drawn. */
  readonly view: Bounds;
  /** Its middle, and how high it hangs. */
  readonly camera: Readonly<Camera>;
  /** The shop they are in or look into, the ones next door that are open to it, and how far the roof is gone, from 0 to 1. */
  readonly indoors: Readonly<Pick<Indoors, "shop" | "beside" | "gone">>;
  /** How high the floor of a shop lies. */
  level(shop: Inside): number;
}

/** A picture of the street with somebody who plays in it. */
export interface Street extends Drawing, Looking {
  /** Seconds since the last picture, never more than 0.1. For what moves only on the screen, and is no part of the game. */
  readonly passed: number;
  /** The drops round boats. **Only one drawer may walk them:** with a second one they fly twice as fast. */
  readonly spray: Spray;
}

/**
 * Write one as `{ street: drawIt } satisfies Drawer`, and let `drawIt` ask for the least it needs: `Drawing`, `Looking` or `Street`. Then a
 * test only has to give it that.
 */
export interface Drawer {
  /** In the picture of the street, and of the shop somebody is in. */
  street?(at: Street): void;
  /** In the picture of the floor of the metro that whoever plays is on. */
  below?(at: Drawing): void;
  /** In the picture of a shop that somebody looks into while nobody plays, as from the list of buildings of the map maker. */
  peek?(at: Looking): void;
}
