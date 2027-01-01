/** As an SMG, but further (feedback 233). */
import type { ArmDef } from "../arm";

export const rifle = {
  id: "rifle",
  group: "rifles",
  ...{ label: "Rifle", verb: "Shoot" },
  ...{ every: 0.12, lands: 0, reach: 31, wide: 0.12, most: 1 },
  ...{ people: 50, player: 9, car: 4, push: 3, hurts: true, breaks: true },
  found: { name: "Assault rifle", often: 1.5 },
  sold: { name: "Assault rifle", price: 2200, den: true },
  gun: {
    shot: "bullets",
    ...{ pellets: 1, spread: 0.035, box: 60, most: 360 },
    ...{ feels: "Keeps on shooting, and far", fills: "bullets" },
  },
} as const satisfies ArmDef;
