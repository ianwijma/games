/** A friend who helped somebody up. */
import { BESIDE } from "../../people/health";
import type { Handlers } from "../../room/handler";

export const HEALTH = {
  help(host, v, r) {
    const { hero } = v;
    const o = host.guests.get(r[1]);
    // Two can help at once. For the second one there is nothing left to do.
    if (!o || o === v || o.pose?.state !== "down") return;
    if (Math.hypot(o.hero.x - hero.x, o.hero.y - hero.y) > BESIDE * 2) return;
    o.helped = (o.helped + 1) & 255;
  },
} satisfies Partial<Handlers>;
