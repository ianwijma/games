/** What others may know of a boat race: what a page has to show of it, and where the lap runs. */

/** - race: against boats of the game, and against whoever joins. clock: alone, one lap, as fast as they can. */
export const RACES = ["race", "clock"] as const;
export type RaceKind = (typeof RACES)[number];
/** What somebody wants: begin or join one, begin at once without waiting for the rest, or stop. */
export const RACE_ASKS = ["race", "clock", "go", "stop"] as const;
export type RaceAsk = (typeof RACE_ASKS)[number];
/** - asks: somebody waits for friends. counts: three, two, one. on: they race. over: how it ended. */
export type RacePhase = "asks" | "counts" | "on" | "over";
/** What the time of a lap is worth, from nothing to gold. */
export const MEDALS = ["none", "bronze", "silver", "gold"] as const;
export type Medal = (typeof MEDALS)[number];

/** What one page has to show of it. */
export interface RaceSight {
  phase: RacePhase;
  kind: RaceKind;
  /** They are in it themselves. If not, somebody else asks them to join. */
  mine: boolean;
  /** Who began it, by their name on the list of players. */
  by: string;
  /** Seconds until this phase ends, or since the start when they race. */
  time: number;
  /** Which lap they are in, from 1, of how many, and which mark comes next: its number in `Course.marks`. */
  lap: number;
  laps: number;
  next: number;
  /** Which place they have, of how many. */
  place: number;
  of: number;
  /** Seconds that gold, silver and bronze are worth with this boat, and the best time they had with it before. */
  medals: readonly [gold: number, silver: number, bronze: number];
  best: number;
  /** The numbers of the boats they race against. */
  foes: readonly number[];
  /** How it ended for them: their time, what it paid, and what it was worth. */
  end: { place: number; time: number; pay: number; medal: Medal; record: boolean } | null;
}

export interface Spot {
  x: number;
  y: number;
}
/** Something to pass: a buoy, or the line where it begins and ends. `ux` and `uy`: away from the middle of the lap. */
export interface Mark extends Spot {
  ux: number;
  uy: number;
  /** Metres that count on the inside of it, and on the outside. */
  inside: number;
  outside: number;
  /** Metres to it from the one before. */
  long: number;
}
export interface Course {
  /** The middle of the ring on the water where they wait, and which way they go from there. */
  start: Spot;
  dx: number;
  dy: number;
  /** In the order they pass them. The last one is the line. */
  marks: readonly Mark[];
  /** Metres of a lap, from mark to mark. */
  long: number;
  /** 1 or -1: which way round it goes. */
  turn: number;
}
