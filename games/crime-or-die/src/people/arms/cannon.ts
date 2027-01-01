/** The gun of a tank (feedback 230). It goes where the barrel points: see `trains` in `play/army.ts`. */
import type { ArmDef } from "../arm";

export const cannon = {
  id: "cannon",
  // Nobody has it in their hands, so nobody picks it, finds it or buys it.
  group: null,
  ...{ label: "Cannon", verb: "Fire" },
  mounted: true,
  ...{ every: 2.4, lands: 0, reach: 46, wide: 0.06, most: 1 },
  ...{ people: 0, player: 0, car: 0, push: 0, hurts: true, breaks: true },
  found: null,
  sold: null,
  gun: {
    shot: "shell",
    ...{ pellets: 1, spread: 0, box: 0, most: 0 },
    ...{ feels: "A gun", fills: "bullets" },
    // No bigger a bang than that of a rocket, but made to go through armour.
    flies: {
      speed: 62,
      goes: "straight",
      high: 1.95,
      bang: { wrecks: 4.6, pushes: 9, pierces: 2.2 },
    },
  },
} as const satisfies ArmDef;
