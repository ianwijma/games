/** The black car of the FBI. From heat 4 on it comes instead of a patrol car (feedback 249). */
import { AIR } from "../law";
import type { PoliceCar } from "../policecar";

export const agents = {
  name: "patrol-fbi",
  side: "fbi",
  armour: 0.8,
  crew: ["agent", "agent"],
  many: (heat) => (heat >= AIR ? Number.POSITIVE_INFINITY : 0),
} as const satisfies PoliceCar;
