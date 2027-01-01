/** What everybody has, always. */
import type { ArmDef } from "../arm";

export const fists = {
  id: "fists",
  group: "hands",
  ...{ label: "Fists", verb: "Punch" },
  ...{ every: 0.36, lands: 0.09, reach: 1.3, wide: 0.9, most: 1 },
  ...{ people: 34, player: 7, car: 1, push: 2.2, hurts: false, breaks: false },
  found: null,
  sold: null,
} as const satisfies ArmDef;
