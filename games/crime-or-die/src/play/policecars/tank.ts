/** The tank of the army. It has a clock of its own, one at a time and not without end: see `rollsOut` in `armyrules.ts`. */
import { TANK } from "../army";
import type { PoliceCar } from "../policecar";

export const tank = {
  name: TANK,
  side: "army",
  // A bullet is of no use against a tank.
  armour: 0.03,
  // Five rockets, or three shells of another tank.
  blast: 0.16,
  crew: ["soldier", "soldier"],
} as const satisfies PoliceCar;
