/** A bottle that burns. What the fire does where it lands is in `features/shells/rules.ts`. */
import type { ArmDef } from "../arm";

export const molotov = {
  id: "molotov",
  group: "throw",
  ...{ label: "Molotov", verb: "Throw" },
  ...{ every: 0.9, lands: 0.14, reach: 15, wide: 0.2, most: 1 },
  ...{ people: 0, player: 0, car: 0, push: 0, hurts: true, breaks: true },
  found: { name: "Molotovs", often: 6 },
  sold: { name: "3 molotovs", price: 90 },
  gun: {
    shot: "molotov",
    ...{ pellets: 1, spread: 0, box: 3, most: 12 },
    ...{ feels: "The ground burns where it lands", fills: "bottles" },
    again: { name: "3 molotovs", price: 90 },
    flies: { speed: 13, goes: "thrown", bang: null },
  },
} as const satisfies ArmDef;
