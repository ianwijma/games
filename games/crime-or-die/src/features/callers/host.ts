/** Who went out of the door of a shop, as the page of somebody close to it saw it. */
import type { Handlers } from "../../room/handler";
import { HASTES } from "../../shops/comings";

export const CALLERS = {
  leaves(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const [, shop, door, who, trip, how] = r;
    // Only of a shop that they are in or look into.
    const unit = host.shopBy(hero, shop);
    const haste = HASTES[how];
    if (unit && haste) town.systems.callers.leaves(v, unit, { door, who, trip, haste });
  },
} satisfies Partial<Handlers>;
