/**
 * One officer of a patrol, or a soldier: what there is to know about them, on the street and in the car. And who drives one of their cars, for
 * a town that wants to know who did it. No screen.
 */
import type { Look } from "../people/look";
import type { Walker } from "../traffic/walker";
import type { Guest, Hero } from "./guest";
import type { Premises, Spot } from "./premises";

/** Seconds of sprint they have, and how much of a second they get back in one. Only `patrol/onfoot.ts` asks the second one. */
export const [PUFF, REST] = [3.2, 0.45];

/** Whoever drives a patrol car, for a town that wants to know who did it: nobody who plays. */
export const PATROL: Guest = {
  police: true,
  hero: { x: 0, y: 0 } as Hero,
  near: { doors: [] } as never,
  away: false,
  shake: 0,
  fair: false,
  threat: 0,
  shop: 0,
  focus: () => ({ x: Number.POSITIVE_INFINITY, y: 0 }),
  holds: () => false,
  struck() {},
  blasted() {},
  quake() {},
  mugged() {},
  glimpse() {},
  bumped() {},
  earned() {},
  takes: () => false,
};

export interface Officer {
  look: Look;
  /** On the street. Null: in the car. */
  w: Walker | null;
  /** Seconds of sprint left, and whether they have to get their breath back first. */
  puff: number;
  tired: boolean;
  /** Which piece of the trail they follow, and seconds they still climb over a fence. */
  crumb: number;
  climbs: number;
  /** Until when no fence stops them, because they are on top of it. */
  over: number;
  /** Where they look around now, and seconds they stand still there. */
  to: Spot | null;
  waits: number;
  /** They got to where they saw somebody last, and look around there. */
  there: boolean;
  /** The shop or the station they are in, the way they walk in there and where that ends, and when they thought about it. */
  floor: Premises | null;
  path: Spot[];
  end: Spot | null;
  thought: number;
  /** How many spots in there they looked at, and whether they are on their way out. */
  looked: number;
  leaves: boolean;
  /** They see somebody in a station, but these stairs do not lead there. */
  wrong: boolean;
  /** Seconds they aim already, when they can shoot again, and whether they gave a warning shot. */
  aims: number;
  shot: number;
  warned: boolean;
  /** For a medic of the army: whom they help up, and seconds until that one stands. */
  task: Walker | null;
  mends: number;
}

/** An officer who is not in a shop. */
export const OUTSIDE = {
  ...{ floor: null, end: null, thought: Number.NEGATIVE_INFINITY },
  ...{ looked: 0, leaves: false, wrong: false, there: false },
};
export const recruit = (look: Look, w: Walker | null): Officer => {
  const fresh = { puff: PUFF, tired: false, crumb: -1, climbs: 0, to: null, waits: 0, path: [] };
  const calm = { over: Number.NEGATIVE_INFINITY, aims: 0, shot: 0, warned: false };
  return { look, w, ...fresh, ...calm, ...OUTSIDE, task: null, mends: 0 };
};
