/** What `map/quays.ts` adds to a finished city: a harbour, a small pier and a ferry with its landings. */
import type { Point } from "../extras";
import type { Poly } from "../poly";

export type QuayKind = "boats" | "race" | "yachts";
/** Where a boat lies: which one, and which way its bow looks. */
export interface Berth {
  name: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
}
export interface Quay {
  kind: QuayKind;
  island: number;
  /** The middle of its water. */
  x: number;
  y: number;
  /** Where you walk in from the road, and which way the sea is from there. */
  gate: Point;
  dx: number;
  dy: number;
  berths: readonly Berth[];
  /** What it covers of the land that was there: nothing of the old map stands on that any more. */
  covers: readonly Poly[];
  /** The buoys of a lap, in the order you pass them. */
  lap: readonly Point[];
}

/** A small wooden pier with a few boats. `key` says where it is, so the names of its boats never change. */
export interface Pier {
  key: string;
  island: number;
  x: number;
  y: number;
  berths: readonly Berth[];
  covers: readonly Poly[];
}

/** Where the ferry lies on, with everything round it. */
export interface Landing {
  island: number;
  /** The middle of the front that its ramp comes down on, and which way the sea is. */
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** Where you come in from the road. */
  gate: Point;
  /** Before the hall, beside the lanes: where who comes on foot waits. */
  stop: Point;
  covers: readonly Poly[];
}
export interface Ferry {
  landings: readonly [Landing, Landing];
  /** From the front of the one to that of the other, over the water. */
  path: readonly Point[];
  /** Metres by road between the two, about, and seconds that it is faster than a fast driver who never waits. */
  road: number;
  gain: number;
}
