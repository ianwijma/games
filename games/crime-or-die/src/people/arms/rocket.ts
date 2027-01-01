/** Blows up what it hits. */
import type { ArmDef } from "../arm";

export const rocket = {
  id: "rocket",
  group: "heavy",
  ...{ label: "Rocket", verb: "Fire" },
  // No further than walls are known: see `CLOSE` in `play/nearby/close.ts`.
  ...{ every: 1.2, lands: 0, reach: 32, wide: 0.08, most: 1 },
  ...{ people: 0, player: 0, car: 0, push: 0, hurts: true, breaks: true },
  found: { name: "Rockets", often: 1 },
  sold: { name: "Rocket launcher", price: 3500, den: true },
  gun: {
    shot: "rocket",
    ...{ pellets: 1, spread: 0, box: 2, most: 8 },
    ...{ feels: "Blows up what it hits", fills: "rockets" },
    again: { name: "2 rockets", price: 400 },
    flies: { speed: 27, goes: "straight", high: 1.15, bang: { wrecks: 5.5, pushes: 10.5 } },
  },
} as const satisfies ArmDef;
