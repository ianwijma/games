/**
 * How a container ship is lost (feedback 316 to 318, rows 483 to 486). With a lot of damage it leaks oil. Once that burns as far as the
 * ship, whoever is on board has less than half a minute to jump off. Then it explodes from its stern to its bow, breaks in two, and
 * both halves go down. How far it is goes in `Loose.sunk`, as for every other boat: see `sinking.ts`. No screen, no dice.
 */
import type { Car } from "../drive/car";
import { isCargo } from "../drive/vehicles";
import type { Bang } from "./bang";
import type { Loose } from "./loose";
import { isSinking, sinksFor } from "./sinking";
import { isShip } from "./vessel";

const { cos, min, PI, sin } = Math;

type Wreck = Pick<Car, "vehicle" | "long" | "damage"> & {
  fuse: number;
  dice: number;
  sunk?: number;
};

/** From this much damage on it leaks oil. */
export const LEAKS = 45;
/** Seconds that it burns until it explodes: the time to jump off. */
export const JUMPS = 25;
/** How much of an explosion right beside it is damage, for every metre that this wrecks. Six rockets, and it leaks. */
export const HOLES = 1.45;

/** One of the blasts that end it: so many seconds after the first one, and where on the ship. */
export interface Blast {
  at: number;
  a: number;
  b: number;
  bang: Bang;
}
const SMALL: Bang = { wrecks: 12, pushes: 21, spreads: true, pays: 0 };
/** Back, middle and front, and then the one that breaks it. */
export const BLASTS: readonly Blast[] = [
  { at: 0, a: -39, b: 0, bang: SMALL },
  { at: 0.9, a: -15, b: 5, bang: SMALL },
  { at: 1.6, a: 10, b: -5, bang: SMALL },
  { at: 2.4, a: 37, b: 2, bang: SMALL },
  // What it pays is question 278.
  { at: 4.2, a: 0, b: 0, bang: { wrecks: 26, pushes: 46, spreads: true, pays: 2500 } },
];
/** Seconds after the first blast that it breaks. */
export const BREAKS = BLASTS.at(-1)?.at ?? 0;
/** How many of its containers float after that (row 484). */
export const FLOATS = 10;

/** Seconds since the first blast. */
export const timeOf = (c: Wreck): number => (isSinking(c) ? (c.sunk ?? 0) * sinksFor(c) : 0);
/** Whether it is in two parts now, so nobody can stand on it. */
export const isBroken = (c: Wreck): boolean => isShip(c) && timeOf(c) >= BREAKS;
/** Whether it burns, and explodes in a moment. */
export const isDoomed = (c: Wreck): boolean =>
  isShip(c) && c.damage < 100 && c.damage >= LEAKS && c.fuse !== Number.POSITIVE_INFINITY;

/** Metres that they drift apart, how steep they lie, and how deep they go. */
const [APART, STEEP, DEEP] = [5, 0.32, 27] as const;
/** How one half lies in the water, seen from its own middle: 0 is the stern and 1 the bow. The broken ends go down first. */
export function halfDown(c: Wreck, half: 0 | 1) {
  const all = sinksFor(c) - BREAKS;
  // The stern is heavier, with the engine in it.
  const t = min(1, ((timeOf(c) - BREAKS) / all) * (half === 0 ? 1.22 : 1));
  const way = half === 0 ? -1 : 1;
  const soon = sin((min(1, t * 3.2) * PI) / 2);
  return {
    /** Metres along the ship from where it was. */
    off: way * APART * soon,
    z: -(t ** 1.8) * DEEP,
    pitch: way * STEEP * sin((min(1, t * 1.7) * PI) / 2),
    roll: way * (c.dice - 0.3) * 0.3 * t,
    /** And a bit out of line. */
    turn: way * (0.5 - c.dice) * 0.22 * (1 - cos(soon * (PI / 2))),
    /** From 0 to 1. */
    gone: t,
  };
}

/** Where it burns on its deck, in metres of the ship, and how big. The first ones come first. */
export const FIRES: readonly (readonly [a: number, b: number, size: number])[] = [
  [-51, 5, 6],
  [-51, -4, 5.4],
  [-40, 9.4, 5.2],
  [-29, -9, 5.8],
  [-26, 2, 5],
  [-15.8, 8.6, 5.6],
  [-15.8, -3, 6.4],
  [-1.4, -9, 5.8],
  [-1.4, 4, 6.4],
  [13, 9, 5.6],
  [13, -5, 6],
  [30, 0, 7],
  [42, -3, 5.6],
];

/** Whether it is a container that floats. On land none of them ever lies that low. */
export const bobs = (c: Pick<Loose, "vehicle" | "h">): boolean => isCargo(c.vehicle) && c.h < -0.5;
