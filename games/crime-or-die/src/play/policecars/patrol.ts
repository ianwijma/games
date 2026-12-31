/** The ordinary patrol car. It also drives around in the traffic by itself, and joins in when it is close: see `Police.joins`. */
import type { PoliceCar } from "../policecar";

export const patrol = {
  name: "patrol",
  side: "police",
  crew: ["officer", "officer"],
  many: () => Number.POSITIVE_INFINITY,
} as const satisfies PoliceCar;
