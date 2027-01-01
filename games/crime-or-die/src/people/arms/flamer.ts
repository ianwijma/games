/** A can of fuel is ten seconds of fire. */
import type { ArmDef } from "../arm";

export const flamer = {
  id: "flamer",
  group: "heavy",
  ...{ label: "Flamer", verb: "Burn" },
  ...{ every: 0.1, lands: 0, reach: 7.5, wide: 0.24, most: 6 },
  ...{ people: 100, player: 2, car: 2.5, push: 3.4, hurts: true, breaks: false },
  found: { name: "Flamethrower", often: 1 },
  sold: { name: "Flamethrower", price: 1800, den: true },
  gun: {
    shot: "flame",
    ...{ pellets: 1, spread: 0, box: 100, most: 300 },
    ...{ feels: "Burns all before you", fills: "fuel" },
    again: { name: "Can of fuel", price: 80 },
  },
} as const satisfies ArmDef;
