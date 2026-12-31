/** How a boat lies in the water, and what draws one kind of boat. */
import type { Rgb, Vehicle } from "../drive/vehicles";
import type { Colour, Solids } from "./solids";

export interface Afloat {
  colour: Rgb;
  /** 0 to 1, for all that differs between two of the same kind. */
  dice?: number;
  /** Which way the engine pushes, in radians. */
  steer?: number;
  /** Seconds on the clock. Not given: it lies at a pier. */
  clock?: number;
  /** 0 is new, 100 is a wreck. */
  damage?: number;
  /** Tied up, and nobody took it yet. */
  moored?: boolean;
}

export type Shape = (o: Solids, v: Vehicle, c: Colour, steer: number, d: Afloat) => void;
