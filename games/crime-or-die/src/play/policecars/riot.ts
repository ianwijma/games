/** The riot truck of the FBI: one, at heat 5. It does nothing else than drive into somebody. */
import { ALL_OUT } from "../law";
import type { PoliceCar } from "../policecar";

export const riot = {
  name: "patrol-riot",
  side: "fbi",
  armour: 0.35,
  crew: ["agent", "agent"],
  many: (heat) => (heat >= ALL_OUT ? 1 : 0),
  rams: true,
} as const satisfies PoliceCar;
