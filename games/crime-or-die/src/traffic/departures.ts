/** What trams, trains and buses tell to whoever travels with them. `rides.ts` drives them. */
import type { Timetable, Kind as TripKind } from "../map/journey";
import type { System } from "../map/types";

/** One tram, train or bus: which line, and which one of that line. */
export interface VehicleId {
  service: number;
  number: number;
}
export interface Departure {
  /** "Bus B3", "M1", and where it goes. */
  title: string;
  towards: string;
  system: TripKind;
  colour: readonly [number, number, number];
  /** Seconds until it comes in. 0: it stands here now. And until the one after it. */
  in: number;
  after: number;
  /** The next stops after this one, four at most. */
  via: string[];
}
/** One that stands still and lets people on and off. */
export interface Standing {
  id: VehicleId;
  title: string;
  towards: string;
  system: System;
  island: number;
  /** A place in `Transit.lines`. */
  line: number;
  /** At the end of its line it goes back, and still stands on the track where it came in. */
  back?: boolean;
}
/** One that is over a spot: the middle of its track beside that spot, how it moves, and how high its rails lie. */
export interface Passes {
  x: number;
  y: number;
  vx: number;
  vy: number;
  high: number;
}
/** One that drives by: where it is closest, and how many metres it does in a second. */
export interface Passing {
  id: VehicleId;
  x: number;
  y: number;
  v: number;
}
export interface Vehicles extends Timetable {
  /** What calls at these stops of an island, the first one first. `side`: only what drives that way. */
  departures(
    island: number,
    stops: readonly number[],
    now: number,
    side?: readonly [number, number],
  ): Departure[];
  /** The closest one that stands still, no more than `reach` metres from its side. */
  standing(
    x: number,
    y: number,
    reach: number,
    now: number,
    systems: readonly System[],
  ): Standing | null;
  /** The one that is over this spot, how it moves in metres per second, and how high its rails lie. */
  over(x: number, y: number, now: number, system: System): Passes | null;
  /** The closest one, no more than `reach` metres from any part of it. */
  passing(
    x: number,
    y: number,
    reach: number,
    now: number,
    systems: readonly System[],
  ): Passing | null;
  /** Metres from the front of one to a spot on its way. Null when that is not on it, or further than `most`. */
  nears(id: VehicleId, x: number, y: number, now: number, most: number): number | null;
  /** Whether this one stands still now. */
  stands(id: VehicleId, now: number): Standing | null;
  where(
    id: VehicleId,
    now: number,
  ): { x: number; y: number; high: number; dx: number; dy: number } | null;
  /** Where it stops next, and in how many seconds. The closest one first. */
  ahead(id: VehicleId, now: number, many: number): { name: string; seconds: number }[];
}
