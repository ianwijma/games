/**
 * What goes down in the water, slowly and where you see it. A boat first explodes, and then its stern goes first (feedback 329). A car, or
 * whatever else drives, floats for a moment and then its nose goes first (feedback 357): see `depths.ts`. How far it is goes in
 * `Loose.sunk`, from 0 to 1. Every page counts for itself, from the moment it hears of it. No screen, no dice.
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
/** From here on it is so far down that everything sails over it, its fire is out, and there is no air left in it. */
export const UNDER = 0.6;
/** Seconds until nothing is left of a boat. Something big takes longer. */
export const sinksFor = ({ long }: Pick<Car, "long">): number => 7 + long * 0.45;
/** The same for what drives. It is slower, because somebody can still sit in it. */
export const floatsFor = ({ long }: Pick<Car, "long">): number => 10 + long * 0.5;
/** Whether a boat goes down now. */
export const isSinking = (c: Wreck): boolean => isBoat(c) && c.damage >= 100 && c.fuse < -1;
/** Whether it is a car, or something else that drives, and went in the water. */
export const fellIn = (c: Pick<Wreck, "vehicle" | "sunk">): boolean =>
  c.sunk !== undefined && !isBoat(c);
export const isUnder = ({ sunk = 0 }: { sunk?: number }): boolean => sunk > UNDER;
/** One step. True: it is gone. */
export function sinks(c: Wreck): boolean {
  c.sunk = min(1, (c.sunk ?? 0) + STEP / (isBoat(c) ? sinksFor(c) : floatsFor(c)));
  return c.sunk >= 1;
}
/** How it lies in the water then: metres up, and how far its front and its side go up, in radians. */
export function goesDown({
  vehicle,
  dice,
  long,
  sunk = 0,
}: Pick<Wreck, "dice" | "long" | "sunk"> & {
  vehicle: Pick<Car["vehicle"], "high"> & Partial<Pick<Car["vehicle"], "family">>;
}) {
  // A long one would stand upright, so it leans less.
  const lean = min(0.42, 7 / long);
  // The engine is the heaviest: at the stern of a boat, and in the nose of a car.
  const first = vehicle.family === "boat" ? 1 : -1;
  return {
    z: -(sunk ** 1.7) * (vehicle.high + 2.6 + (long / 2) * lean * 0.7),
    pitch: first * lean * sin((min(1, sunk * 1.7) * PI) / 2),
    roll: (dice - 0.5) * 0.9 * sunk,
  };
}
