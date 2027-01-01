/** All that others may know of a safehouse: where its door at the water is, and whose it is. */
import type { Unit } from "../../shops/unit";

export interface WaterDoor {
  unit: Unit;
  x: number;
  y: number;
  /** Which way the water is, where a boat lies. */
  dx: number;
  dy: number;
}
