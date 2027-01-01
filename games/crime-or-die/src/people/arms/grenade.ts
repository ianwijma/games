/** It lies there for a moment before it goes off: long enough to run from it. */
import type { ArmDef } from "../arm";

export const grenade = {
  id: "grenade",
  group: "throw",
  ...{ label: "Grenade", verb: "Throw" },
  ...{ every: 0.9, lands: 0.14, reach: 16, wide: 0.2, most: 1 },
  ...{ people: 0, player: 0, car: 0, push: 0, hurts: true, breaks: true },
  found: { name: "Grenades", often: 5 },
  sold: { name: "3 grenades", price: 150 },
  gun: {
    shot: "grenade",
    ...{ pellets: 1, spread: 0, box: 3, most: 12 },
    ...{ feels: "Throw it, and run", fills: "grenades" },
    again: { name: "3 grenades", price: 150 },
    // Smaller than a rocket, or nobody would ever buy that one.
    flies: { speed: 14, goes: "thrown", fuse: 1.2, bang: { wrecks: 3.4, pushes: 7.5 } },
  },
} as const satisfies ArmDef;
