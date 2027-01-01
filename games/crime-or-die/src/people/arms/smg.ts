/** Eleven bullets a second, close by. */
import type { ArmDef } from "../arm";

export const smg = {
  id: "smg",
  group: "smg",
  ...{ label: "SMG", verb: "Shoot" },
  ...{ every: 0.09, lands: 0, reach: 22, wide: 0.14, most: 1 },
  ...{ people: 34, player: 6, car: 2.5, push: 2.6, hurts: true, breaks: true },
  found: { often: 3 },
  sold: { price: 1200 },
  gun: {
    shot: "bullets",
    ...{ pellets: 1, spread: 0.08, box: 90, most: 450 },
    ...{ feels: "Keeps on shooting", fills: "bullets" },
  },
} as const satisfies ArmDef;
