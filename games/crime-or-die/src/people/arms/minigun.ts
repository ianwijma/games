/** Fifteen bullets a second. A car lasts two seconds, and a shop not much longer (feedback 208). */
import type { ArmDef } from "../arm";

export const minigun = {
  id: "minigun",
  group: "heavy",
  ...{ label: "Minigun", verb: "Shoot" },
  ...{ every: 0.066, lands: 0, reach: 28, wide: 0.14, most: 1 },
  ...{ people: 45, player: 5, car: 4, push: 3.2, hurts: true, breaks: true },
  slow: 0.85,
  spins: 0.55,
  tears: true,
  found: { often: 0.5 },
  sold: { price: 6500, den: true },
  gun: {
    shot: "bullets",
    ...{ pellets: 1, spread: 0.07, box: 300, most: 1200 },
    ...{ feels: "Hold it: it needs a moment. No running", fills: "bullets" },
    again: { name: "300 for the minigun", price: 250 },
  },
} as const satisfies ArmDef;
