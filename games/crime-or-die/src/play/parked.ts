/** Whether a car that the map parked is still there. */
import type { Kerb } from "./kerb";

/** A parked car on the street that is still there. */
export const isParked = (o: Kerb, taken: ReadonlySet<string>): boolean =>
  o.what === "car" && Math.abs(o.h) < 0.3 && !taken.has(o.key);
