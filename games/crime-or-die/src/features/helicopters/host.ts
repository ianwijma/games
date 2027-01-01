/** Somebody says that they hit the helicopter. */
import type { Handlers } from "../../room/handler";

export const HELICOPTERS = {
  air(host, v, r) {
    const { helicopters } = host.town.systems;
    const { hero } = v;
    const { flying } = helicopters;
    if (!flying || Math.hypot(flying.x - hero.x, flying.y - hero.y) > host.reachOf(v)) return;
    helicopters.hit(r[1], v);
  },
} satisfies Partial<Handlers>;
