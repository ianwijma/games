/** What the roads are made of for who drives there. `roads.ts` makes them of the city. */
import type { Line } from "./line";

export interface Stretch {
  id: number;
  /** The junctions at its start and its end. */
  ends: [number, number];
  road: number;
  /** Half the width of the road where it is narrowest. */
  half: number;
  line: Line;
  /** It lies on the deck of a highway on legs, and has one direction only. */
  deck?: boolean;
}

export interface Lane {
  id: number;
  stretch: Stretch;
  /** 1 along the line of the stretch, -1 back. */
  way: 1 | -1;
  /** 0 is the one at the kerb. */
  index: number;
  /** How many there are in this direction. */
  count: number;
  /** From the stop line of one junction to where it leaves the other. */
  line: Line;
  /** A ramp, or the slope of a highway on legs: nobody changes lanes there. */
  fixed?: boolean;
}

/** A road that comes out on a junction. */
export interface Arm {
  stretch: Stretch;
  /** Which end of the stretch lies here. */
  end: 0 | 1;
  /** Out of the junction. */
  dx: number;
  dy: number;
  /** Metres from the end of the line to where the roads are apart, and to where you stop. */
  clear: number;
  stop: number;
  /** Which roads have green at the same time. */
  group: number;
}

export interface Junction {
  id: number;
  x: number;
  y: number;
  arms: Arm[];
  /** No point of it lies further away than this. */
  reach: number;
  lit: boolean;
  groups: number;
  /** Seconds its lights run ahead of the clock. */
  shift: number;
}

/** One way over a junction. */
export interface Turn {
  id: number;
  junction: Junction;
  from: Arm;
  to: Arm;
  line: Line;
  next: Lane;
  /** The most it can be taken with, in metres per second. */
  speed: number;
}
