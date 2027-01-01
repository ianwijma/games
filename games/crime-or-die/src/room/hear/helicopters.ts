/** Somebody says that they hit the helicopter. */
import type { Handlers } from "../handler";

export const HELICOPTERS = {
  air(host, v, r) {
    const { town } = host;
    const { hero } = v;
    const { flying } = town;
    if (!flying || Math.hypot(flying.x - hero.x, flying.y - hero.y) > host.reachOf(v)) return;
    town.hitAir(r[1], v);
  },
} satisfies Partial<Handlers>;
