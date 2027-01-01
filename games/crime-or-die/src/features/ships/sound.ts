/** The horn of a container ship that burns: it tells everybody to leave it. */
import { isDoomed } from "../../play/shipwreck";
import { hearFrom } from "../../sound/around";
import { hornOf } from "../../sound/hums/horns";
import { onHull } from "../../sound/hums/hull";
import type { Hum } from "../../sound/part";

/** Metres from where it can be heard. */
const REACH = 200;
/** Seconds of the short blasts together, and of the long one. */
const [SHORTS, LONG] = [7 * 0.9, 2.6] as const;

/**
 * The alarm on a ship that everybody has to leave, as it is at sea: seven short blasts and a long one, again and again. `t`: seconds
 * since it began.
 */
function abandons(t: number): boolean {
  if (t < 0) return false;
  const now = t % (SHORTS + LONG + 1);
  return now < SHORTS ? now % 0.9 < 0.5 : now < SHORTS + LONG;
}

export const alarm = (): Hum => ({
  listen({ world, here, all, idOf }) {
    const { spills } = world.town.systems.ships;
    for (const c of world.loose) {
      if (!isDoomed(c) || !abandons(spills.burnsFor(c))) continue;
      const how = hearFrom(here, onHull(c, here), REACH, 1, true);
      if (how) all.set(`horn:${idOf(c)}`, { ...how, ...hornOf(c) });
    }
  },
});
