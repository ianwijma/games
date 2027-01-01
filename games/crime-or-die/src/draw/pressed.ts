/** When a car in the press is a cube, so nobody draws the car itself any more. The press is in `features/dealers/`. */
import { CLOSE } from "../play/pads";
import type { World } from "../play/world";

/** While the press closes, the car in it is not drawn any more. */
export const isCube = (world: World, car: unknown): boolean =>
  world.dealers.deals.some((d) => d.car === car && d.pad.what === "press" && d.t > CLOSE * 0.75);
