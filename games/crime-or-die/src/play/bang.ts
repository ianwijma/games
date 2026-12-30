/** How far an explosion reaches, and what it pays. What it does is in `town.ts`. */
import { TANKERS, TRAMCAR } from "../drive/vehicles";
import type { Loose } from "./loose";

/** Metres a rocket reaches between the walls of a shop. */
export const BOOM = 7;
/** A bang that is smaller than this comes with stars. Then there is no ball of fire, or nobody would see them. */
export const STARS = 4.5;
/** Longer than this, and an explosion sets everything on fire that it pushes away. */
const BIG = 6.9;

/** How far an explosion reaches, in metres, and what it pays. */
export interface Bang {
  /** Within this it all explodes too, one after the other. */
  wrecks: number;
  /** Within this it all flies away. */
  pushes: number;
  /** What it pushes away burns, and explodes a bit later. */
  spreads: boolean;
  pays: number;
  /** So many times as much of it gets through armour. */
  pierces?: number;
}
/** The bigger it is, the further it reaches: a motorbike 5 m, a car 9, a bus 18. Fuel beats everything. */
export function bangOf(car: Pick<Loose, "vehicle" | "long" | "trailer">): Bang {
  if (car.trailer?.kind === "tank") return { wrecks: 25, pushes: 40, spreads: true, pays: 1000 };
  if (TANKERS.has(car.vehicle.name)) return { wrecks: 20, pushes: 32, spreads: true, pays: 1000 };
  if (car.vehicle.name === TRAMCAR) return { wrecks: 14, pushes: 23, spreads: true, pays: 600 };
  const long = car.long + (car.trailer ? car.trailer.long * 0.6 : 0);
  const wrecks = 1.6 + 0.72 * long;
  return { wrecks, pushes: wrecks * 1.75, spreads: long > BIG, pays: 350 };
}
