/** A bear with something in it. It only falls out of the machines of an arcade (L6 of the feedback). */
import type { ArmDef } from "../arm";

export const teddy = {
  id: "teddy",
  group: "throw",
  ...{ label: "Boom Bear", verb: "Throw" },
  ...{ every: 0.9, lands: 0.14, reach: 13, wide: 0.2, most: 1 },
  ...{ people: 0, player: 0, car: 0, push: 0, hurts: true, breaks: true },
  found: { often: 0 },
  sold: null,
  gun: {
    shot: "teddy",
    ...{ pellets: 1, spread: 0, box: 1, most: 3 },
    ...{ feels: "Throw it, and run far", fills: "bears" },
    // More than a rocket, because it is slow and nobody can buy one. It reaches further than a grenade, so it waits longer.
    flies: {
      speed: 11,
      goes: "thrown",
      fuse: 2.4,
      bang: { wrecks: 6.5, pushes: 12 },
      inside: 9,
    },
  },
} as const satisfies ArmDef;
