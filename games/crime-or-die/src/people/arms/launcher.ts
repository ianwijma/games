/** A grenade that goes off where it lands, or in whatever is in the way (feedback 208). */
import type { ArmDef } from "../arm";

export const launcher = {
  id: "launcher",
  group: "heavy",
  ...{ label: "Launcher", verb: "Fire" },
  ...{ every: 0.55, lands: 0, reach: 25, wide: 0.12, most: 1 },
  ...{ people: 0, player: 0, car: 0, push: 0, hurts: true, breaks: true },
  found: { name: "Grenade launcher", often: 1 },
  sold: { name: "Grenade launcher", price: 2800, den: true },
  gun: {
    shot: "bomb",
    ...{ pellets: 1, spread: 0, box: 6, most: 24 },
    ...{ feels: "Six grenades, as fast as you can", fills: "grenades" },
    again: { name: "6 for the launcher", price: 320 },
    // Smaller again than one out of a hand, because six of them come in three seconds.
    flies: { speed: 24, goes: "lobbed", bang: { wrecks: 2.7, pushes: 6 } },
  },
} as const satisfies ArmDef;
