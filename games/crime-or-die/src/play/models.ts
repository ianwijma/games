/**
 * Which cars there can be on a list, and what players call them: for the ones that somebody wants today (`features/dealers/`) and for
 * everybody's own hit list (`features/hitlist/`).
 */
import { VEHICLES, type Vehicle, vehicleOf } from "../drive/vehicles";

/** Vans, lorries, taxis, the police and everything odd nobody asks for. Nor for what is longer than a garage. */
const KINDS = new Set<Vehicle["family"]>([
  ...(["small", "family", "sporty", "luxury", "classic", "pickup"] as const),
]);
export const MODELS: readonly Vehicle[] = VEHICLES.filter(
  (v) => KINDS.has(v.family) && v.often > 0 && v.long < 6.4,
);
/** What players call it. */
export const labelOf = (name: string): string => vehicleOf(name).label;
