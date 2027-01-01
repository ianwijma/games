/** A shop window that somebody breaks themselves: with a blow, a bullet or their car, from the street or in a shop. No screen. */
import type { Indoors } from "../../play/indoors";

/**
 * Something hits a spot, from inside or from the street: every shop window within `reach` metres of it breaks.
 * `vx, vy`: which way the glass flies. How many panes that were.
 */
export function cracks(
  me: Indoors,
  x: number,
  y: number,
  reach: number,
  vx: number,
  vy: number,
): number {
  // What happens in a station stays there.
  if (me.hall) return 0;
  let count = 0;
  // The floors of a mall lie above each other: only the one they are on counts.
  const { inside } = me;
  const { hole } = me.holes;
  const shops = [...me.shops.values()].filter((s) => {
    return s === inside || s === hole || !s.unit.mall;
  });
  for (const shop of shops) {
    for (const { pane, at } of shop.panesNear(shop.toRoom(x, y), reach)) {
      const [px, py] = shop.toMap(at.a, at.b);
      me.town.tearDown(shop.paneKey(pane), px, py, vx, vy, "glass");
      count++;
      shop.panic(at, "blow", shop === inside ? me.foeIn(shop) : null, "runs");
    }
  }
  return count;
}
