/** A car that came loose from the traffic, and a trailer that nobody pulls. */
import type { Float } from "../drive/boat";
import type { Car, Trailer } from "../drive/car";
import type { Moor } from "../drive/drift";
import type { Heft } from "../drive/heft";
import { HITCH, type Rgb, TRAILERS } from "../drive/vehicles";
import type { Look } from "../people/look";
import type { Guest } from "./guest";

/** Faster than this nobody gets into a car, in the traffic or beside a friend. */
export const SLOW = 5;
/** Faster than this nobody steps out of a car: they jump, and roll over the ground. */
export const JUMP = 4;

export interface Loose extends Car {
  /** Its own number, for who hears about it from somewhere else. */
  id: number;
  /** What it was before it came loose: a parking place, or one in the traffic. Empty: nothing. */
  from: string;
  colour: Rgb;
  dice: number;
  /** Seconds until it explodes, once it burns. */
  fuse: number;
  /** Seconds since somebody sat in it. */
  idle: number;
  /** Who still sits in it, and seconds until the next one gets out. */
  aboard: Look[];
  next: number;
  /** The first one of them is the driver. */
  driven: boolean;
  /** How many of those who came along are still on the deck of a boat: see `matesOn`. */
  mates?: number;
  /** Something close by is about to explode. */
  scared: boolean;
  /** Whoever drove it jumped out, so nobody brakes. */
  wild: boolean;
  /** Metres above the street, or below it, and metres per second up. */
  h: number;
  vh: number;
  /** A wreck that was hosed down. */
  doused: boolean;
  /** How far the arm of a digger is turned while it swings, or the turret of a tank, in radians. */
  arm?: number | undefined;
  /** Its turret holds still now, because a shell comes. Whoever drives it does not play. */
  locks?: boolean;
  /** Who drove it or pushed it last. They get the money for what it breaks. */
  by: Guest | null;
  /** When it last went through something in a building or the wall of an upper floor, and through a real wall. */
  broke: number;
  walled: number;
  /** How often it got better. Damage only grows in between, so who hears both sides knows which is newer. */
  mends: number;
  /** Its springs, and how it leans or lies. Null: it stands flat on its wheels, and that costs nothing. */
  heft: Heft | null;
  /** How a boat lies in the water, once it was moved or somebody saw it: see `drive/boat.ts`. */
  float?: Float;
  /** A boat that is tied up or at anchor (row 479). Without it the wind takes it along. */
  moor?: Moor | null;
  /** How far it went down in the water, from 0 to 1: the wreck of a boat, or a car that fell in. See `sinking.ts` and `depths.ts`. */
  sunk?: number;
  /** A car that fell in before it ever exploded: it keeps its colour. */
  whole?: boolean;
  /** Whoever drives it turned its lamps off (feedback 311). */
  dim?: boolean;
  /** Its nitro burns now. */
  burst?: boolean;
  /** Supplies that somebody stole and put on it: how many. See `features/warehouses/`. */
  load?: number;
}
/** A trailer that nobody pulls. */
export interface Dropped extends Trailer {
  id: number;
  dice: number;
  /** The lorry that dropped it is still close by, so it does not click on again at once. */
  near: boolean;
  /** As `Loose.sunk`. */
  sunk?: number;
}
/** All you have to know of a trailer that stands somewhere. */
export type Standing = Pick<Dropped, "id" | "kind" | "x" | "y" | "dir"> & { dice?: number };
export function standing({ id, kind, x, y, dir, dice = 0.5 }: Standing): Dropped {
  const still = { vx: 0, vy: 0, spin: 0, out: 0, hx: x, hy: y, line: dir };
  const size = { long: TRAILERS[kind].long, wide: HITCH.wide, mass: 9000 };
  return { id, kind, x, y, dir, dice, near: false, ...still, ...size };
}
