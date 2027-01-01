/** One bullet is enough for anybody on the street (feedback 229). */
import type { ArmDef } from "../arm";

export const revolver = {
  id: "revolver",
  group: "pistols",
  ...{ label: "Revolver", verb: "Shoot" },
  ...{ every: 0.55, lands: 0, reach: 28, wide: 0.13, most: 1 },
  ...{ people: 100, player: 27, car: 12, push: 4, hurts: true, breaks: true },
  found: { often: 3 },
  sold: { price: 700 },
  gun: {
    shot: "bullets",
    ...{ pellets: 1, spread: 0.012, box: 48, most: 240 },
    ...{ feels: "Slow, but one is enough", fills: "bullets" },
    eats: "pistol",
  },
} as const satisfies ArmDef;
