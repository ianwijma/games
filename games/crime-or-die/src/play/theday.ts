/**
 * What the game round it tells a town of the day. The days themselves are in `room/run.ts`, and a system hears of them in `today`. It has
 * what the systems of today need: the next one that has to know more adds it here.
 */
export interface Day {
  /** Which day it is. Null: they roam free, and there are no days. */
  readonly nr: number | null;
  /** Dollars that this day asks for. Null: they roam free, and nobody asks for anything. */
  readonly quota: number | null;
  /** The same as a number to reckon with. For who roams free: what a first day would ask of so many. */
  readonly asks: number;
  /** What this day would ask of somebody who plays alone. For who roams free a first day. */
  readonly alone: number;
  /** They are out in the city. At night and while they vote they are not. For who roams free it is always so. */
  readonly isOn: boolean;
  /** What a first day asks of so many. */
  readonly first: (crew: number) => number;
  /**
   * A dice of the round with so many sides, from 0. Nobody can work out what it throws, as with everything that follows from the seed of a
   * city. Whoever throws it changes the row of dice for all that comes after, so only when it is needed.
   */
  readonly throws: (sides: number) => number;
}
