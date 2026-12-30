/**
 * A boat that is a wreck: first it explodes, and after that it goes down slowly, its stern first (feedback 329). How far it is goes in
 * `Loose.sunk`, from 0 to 1. Every page counts for itself, from the moment it hears of the explosion. No screen, no dice.
 */
import { type Car, STEP } from "../drive/car";
import { isBoat } from "../drive/vehicles";

const { PI, min, sin } = Math;

type Wreck = Pick<Car, "vehicle" | "long" | "damage"> & {
  /** Below zero: it exploded. */
  fuse: number;
  dice: number;
  sunk?: number;
};
/** Seconds until nothing is left of it. Something big takes longer. */
export const sinksFor = ({ long }: Pick<Car, "long">): number => 7 + long * 0.45;
/** Whether it goes down now. */
export const isSinking = (c: Wreck): boolean => isBoat(c) && c.damage >= 100 && c.fuse < -1;
/** So far down that everything sails over it, and its fire is out. */
export const isUnder = ({ sunk = 0 }: { sunk?: number }): boolean => sunk > 0.6;
/** One step. True: it is gone. */
export function sinks(c: Wreck): boolean {
  c.sunk = min(1, (c.sunk ?? 0) + STEP / sinksFor(c));
  return c.sunk >= 1;
}
/** How it lies in the water then: metres up, and how far its bow and its side go up, in radians. */
export function goesDown({ vehicle, dice, long, sunk = 0 }: Wreck) {
  // A long one would stand upright, so it leans less.
  const lean = min(0.42, 7 / long);
  return {
    z: -(sunk ** 1.7) * (vehicle.high + 2.6 + (long / 2) * lean * 0.7),
    pitch: lean * sin((min(1, sunk * 1.7) * PI) / 2),
    roll: (dice - 0.5) * 0.9 * sunk,
  };
}
