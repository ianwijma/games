/** The armoured van of the FBI: one at heat 4, and one more at heat 5. */
import { AIR } from "../law";
import type { PoliceCar } from "../policecar";

export const van = {
  name: "patrol-van",
  side: "fbi",
  armour: 0.5,
  crew: ["agent", "agent", "agent", "agent"],
  many: (heat) => heat - AIR + 1,
} as const satisfies PoliceCar;
