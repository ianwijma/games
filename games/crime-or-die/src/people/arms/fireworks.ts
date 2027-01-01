/** More noise than anything else. But it burns, and so does what it lands in (feedback 208). */
import type { ArmDef } from "../arm";

export const fireworks = {
  id: "fireworks",
  group: "heavy",
  ...{ label: "Fireworks", verb: "Light" },
  ...{ every: 0.3, lands: 0, reach: 23, wide: 0.12, most: 1 },
  ...{ people: 0, player: 0, car: 0, push: 0, hurts: false, breaks: true },
  found: { often: 2 },
  sold: { price: 600, den: true },
  gun: {
    shot: "party",
    ...{ pellets: 1, spread: 0, box: 10, most: 40 },
    ...{ feels: "Pretty, and it burns", fills: "fireworks" },
    again: { name: "10 fireworks", price: 120 },
    // They mostly scare: they dent a car, and never blow it up at once. In a shop they reach no further than outside.
    flies: { speed: 19, goes: "lobbed", bang: { wrecks: 0, pushes: 3.8 }, inside: 3.8 },
  },
} as const satisfies ArmDef;
