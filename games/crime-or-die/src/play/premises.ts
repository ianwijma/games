/** Where officers go in after somebody, and its doors. */
import type { Indoors } from "../traffic/people";

export interface Spot {
  x: number;
  y: number;
  /** Metres above the street, of who plays and of the others. Only a station asks: a shop has one floor. */
  h?: number;
  low?: number;
}
/** A door in the wall, with a spot on both sides of it. */
export interface Door extends Spot {
  out: Spot;
  in: Spot;
}
/** Where officers go in after somebody: a shop, or a station (`stationfloor.ts`). */
export interface Premises extends Indoors {
  /** Metres they see in there, and at how many spots one of them looks before all of them give up. */
  readonly sight: number;
  readonly corners: number;
  /** Whether nothing as tall as they are stands between two spots. */
  clear(from: Spot, to: Spot): boolean;
  /** The door to the street that is closest to a spot. */
  door(at: Spot): Door;
  /** Whether this spot is in there. */
  holds(at: Spot): boolean;
  /** The way to a spot, or as close to it as they can get. Empty: there is none. */
  way(from: Spot, to: Spot): Spot[];
  /** Somewhere to look for somebody. `dice`: from 0 to 1. */
  corner(dice: number): Spot;
}
