/** The first gun of nearly everybody. */
import type { ArmDef } from "../arm";

export const pistol = {
  id: "pistol",
  group: "pistols",
  ...{ label: "Pistol", verb: "Shoot" },
  ...{ every: 0.28, lands: 0, reach: 26, wide: 0.14, most: 1 },
  ...{ people: 50, player: 14, car: 6, push: 2.8, hurts: true, breaks: true },
  found: { often: 7 },
  sold: { price: 400 },
  gun: {
    shot: "bullets",
    ...{ pellets: 1, spread: 0.02, box: 48, most: 240 },
    ...{ feels: "Shoots far", fills: "bullets" },
  },
} as const satisfies ArmDef;
