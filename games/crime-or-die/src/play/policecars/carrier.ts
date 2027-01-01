/**
 * The armoured carrier of the army, with its squad (feedback 232). From heat 6 on nothing else is sent: see `mobilises` in `armyrules.ts`.
 */
import { CARRIER, SQUAD } from "../army";
import { ARMY } from "../law";
import type { PoliceCar } from "../policecar";

export const carrier = {
  name: CARRIER,
  side: "army",
  armour: 0.25,
  crew: SQUAD,
  many: (heat) => (heat >= ARMY ? Number.POSITIVE_INFINITY : 0),
} as const satisfies PoliceCar;
