/** What somebody who plays brings into the picture. What that is, and in which order, is in the list of `drawers.ts`. */
import type { World } from "../play/world";
import { DRAWERS } from "./drawers";
import type { Life } from "./life";
import type { Other } from "./other";
import type { Looking, Street } from "./part";

export function drawPlay(at: Street) {
  for (const d of DRAWERS) d.street?.(at);
}
/** The same when nobody plays, and somebody only looks into a shop. */
export function drawPeek(at: Looking) {
  for (const d of DRAWERS) d.peek?.(at);
}

/**
 * The floor of the metro whoever plays is on, with everybody there and everything that happens. In the picture of the
 * street there is nothing of it.
 */
export function drawBelow(life: Life, others: readonly Other[], world: World, clock: number) {
  life.clear();
  life.below = true;
  const at = { life, world, others, clock };
  for (const d of DRAWERS) d.below?.(at);
  life.below = false;
}
