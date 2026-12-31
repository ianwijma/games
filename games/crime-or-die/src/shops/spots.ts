/** Spots and rectangles in a shop, in metres from the left end of its front. */
import type { Rgb, ThingName } from "./kind";

/** Which way the front of a thing looks: 0 the street, 1 the right, 2 the back, 3 the left. */
export type Turn = 0 | 1 | 2 | 3;
/** A rectangle in the shop: `a` metres along the front from the left, `b` metres inwards. */
export interface Rect {
  a0: number;
  a1: number;
  b0: number;
  b1: number;
}
/** A wall of a shop. With `glass` it is a pane of its window, by that name, and it can break. */
export interface Side extends Rect {
  glass?: string;
  /** The colour of the shop it belongs to. */
  tone?: Rgb;
  /** The big door of a warehouse, as long as it is shut. */
  gate?: boolean;
  /** Round a vault: fire does nothing to it. */
  steel?: boolean;
}
export interface Placed extends Rect {
  thing: ThingName;
  turn: Turn;
  high: number;
  dice: number;
  tone: number | undefined;
  /** Stands in the room behind the shop. */
  behind: boolean;
}
export interface Point {
  a: number;
  b: number;
}
/** Somewhere to stand, and what to look at. */
export interface Stand extends Point {
  da: number;
  db: number;
  /** The toilet they came for: the middle of the bowl. They stand in the stall, right before it. */
  uses?: Point;
}
