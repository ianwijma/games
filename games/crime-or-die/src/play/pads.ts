/**
 * A mat on the ground or on the water where somebody buys what was stolen: what the town, the maps, the drawing and the jobs know of it. Who
 * buys there, and what they pay, is in `features/dealers/`.
 */
import type { Machine } from "../traffic/atwork";
import type { Front } from "./chops";

export type Dealer = "export" | "press" | "loads" | "chop" | "dock";
export interface Pad {
  what: Dealer;
  name: string;
  slogan: string;
  x: number;
  y: number;
  /** Which way the sea or the shed lies. */
  dx: number;
  dy: number;
  /** The crane that does the work. */
  crane: Machine | null;
  /** What a chop shop looks like, and metres from the middle of its mat to the wall. */
  front?: Front;
  wall?: number;
  /** One on the water: where they stand on the pier. */
  foot?: { x: number; y: number };
}
/** How far from its middle a mat still counts, in metres. */
export const MAT = 3.4;
/** Seconds until a press is closed, and until the cube comes out. */
export const [CLOSE, CUBE] = [2.6, 4.2];
