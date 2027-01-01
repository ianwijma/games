/** Seven bullets at once, in a fan. */
import type { ArmDef } from "../arm";

export const shotgun = {
  id: "shotgun",
  group: "shotgun",
  ...{ label: "Shotgun", verb: "Shoot" },
  ...{ every: 0.85, lands: 0, reach: 13, wide: 0.1, most: 1 },
  ...{ people: 40, player: 9, car: 5, push: 5, hurts: true, breaks: true },
  found: { often: 4 },
  sold: { price: 900 },
  gun: {
    shot: "bullets",
    ...{ pellets: 7, spread: 0.17, box: 16, most: 80 },
    ...{ feels: "Strong, but only close by", fills: "shells" },
  },
} as const satisfies ArmDef;
