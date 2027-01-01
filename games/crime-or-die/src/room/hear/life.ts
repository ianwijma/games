/** How a life ends and what is known of it, and how they look. */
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
} satisfies Partial<Handlers>;
