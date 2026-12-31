/** How a life ends and what is known of it, how they look, and a friend who helps them up. */
import { BESIDE } from "../../people/health";
import { ENDS, endOf } from "../../play/lives";
import type { Handlers } from "../handler";

export const LIFE = {
  end(host, v, r) {
    const { town } = host;
    const how = ENDS[r[1]] ?? "other";
    v.stats = endOf(v.stats, how);
    const [bill] = v.stats.past;
    if (bill) town.events.push({ k: "bill", to: v.id, bill });
  },
  stats(host, v) {
    const { town } = host;
    town.events.push({ k: "stats", to: v.id, stats: structuredClone(v.stats) });
  },
  look(host, v, r) {
    const { town } = host;
    town.unknown(v);
    host.dressed?.(v.id, { top: r[1], hair: r[2], legs: r[3] });
  },
  help(host, v, r) {
    const { hero } = v;
    const o = host.guests.get(r[1]);
    // Two can help at once. For the second one there is nothing left to do.
    if (!o || o === v || o.pose?.state !== "down") return;
    if (Math.hypot(o.hero.x - hero.x, o.hero.y - hero.y) > BESIDE * 2) return;
    o.helped = (o.helped + 1) & 255;
  },
} satisfies Partial<Handlers>;
