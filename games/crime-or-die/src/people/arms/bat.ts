/** Theirs from the start (row 54). */
import type { ArmDef } from "../arm";

export const bat = {
  id: "bat",
  group: "hands",
  ...{ label: "Bat", verb: "Swing" },
  swings: true,
  ...{ every: 0.6, lands: 0.2, reach: 1.9, wide: 1.25, most: 3 },
  ...{ people: 100, player: 20, car: 7, push: 4.3, hurts: true, breaks: true },
  found: null,
  sold: null,
} as const satisfies ArmDef;
