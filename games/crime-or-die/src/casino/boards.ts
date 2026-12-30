/**
 * What there is to bet on at roulette, what each field pays, and how the ball is thrown. How a round goes is in `board.ts`. The other
 * tables where one result counts for everybody have rules of their own: see `wheel.ts`, `dice.ts`, `dome.ts`, `baccarat.ts` and
 * `crooks.ts`. Pure.
 */
import { FIELDS, POCKETS, type Throw, worth as worthOf } from "@games/wheels";
import type { Rng } from "../map/index";

/** Something to bet on. */
export interface Field {
  label: string;
  /** Dollars for every dollar on it, besides that dollar itself. */
  pays: number;
}
export interface Thrown {
  thrown: Throw;
  /** Which ball it is of all that fall in the number that was drawn. */
  seed: number;
}

export const NUMBERS = POCKETS;
/** How hard the ball is thrown, in radians a second. Softer than on the site: here the city goes on while it rolls. */
const [SOFT, HARD] = [4.6, 5.2] as const;
/** How fast the numbers go the other way. */
const TURN = -1.7;
/** The game on the site: its wheel, its fields and what they pay, so the house keeps nothing. */
export const ROULETTE = {
  fields: FIELDS.map(
    ({ says, many }, n): Field => ({
      label: n < NUMBERS ? `${n}` : says,
      pays: n === 0 ? 36 : 36 / many - 1,
    }),
  ),
  /** The most on this field, as a part of the most at the table. A number wins so much that only a small bet fits on it. */
  part: (field: number): number => (field < NUMBERS ? 0.1 : 1),
  /** Draws a number, as the list that a page gets of it. */
  draw: (rng: Rng): number[] => [rng.int(NUMBERS)],
  /** What a dollar on this field is worth with that number, with the dollar itself: 0 when it is lost, 1 when they get it back. */
  worth: (field: number, [came = 0]: readonly number[]): number => worthOf(field, came),
  /** How the ball is thrown: it says itself when it lies still, and every page sees the same. */
  throws: (rng: Rng): Thrown => ({
    seed: rng.int(2 ** 31),
    thrown: {
      ...{ angle: rng.next() * 2 * Math.PI, speed: SOFT + rng.next() * (HARD - SOFT) },
      ...{ wheel: rng.next() * 2 * Math.PI, turn: TURN },
    },
  }),
  /** Seconds from "no more bets" until everybody has seen it: the longest that takes. */
  shows: 12.5,
} as const;
