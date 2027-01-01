/** Further than the walls around them are known: see `trace` in `play/shots.ts`. They see further with it too (feedback 241). */
import type { ArmDef } from "../arm";

export const sniper = {
  id: "sniper",
  group: "sniper",
  ...{ label: "Sniper", verb: "Shoot" },
  ...{ every: 1.5, lands: 0, reach: 58, wide: 0.05, most: 1 },
  ...{ people: 100, player: 62, car: 34, push: 6, hurts: true, breaks: true },
  found: { name: "Sniper rifle", often: 0.7 },
  sold: { name: "Sniper rifle", price: 3000, den: true },
  gun: {
    shot: "bullets",
    ...{ pellets: 1, spread: 0, box: 10, most: 50 },
    ...{ feels: "Further than you can see. Slow", fills: "bullets" },
    // One shot is enough for a soldier too (feedback 349).
    pierces: true,
  },
} as const satisfies ArmDef;
