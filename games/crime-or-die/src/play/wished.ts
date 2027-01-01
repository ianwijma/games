/**
 * The cars that somebody wants today, for who only has to know that a car is one, or about where it stands. The list itself is in
 * `features/dealers/`.
 */

/** Metres from the middle of the circle that everybody sees to its edge. */
export const AROUND = 90;

/** What the parked one is called in the town, in `Loose.from`. And which one of the list that is, or -1. */
export const wishOf = (k: number): string => `wanted:${k}`;
export const whichOf = (from: string): number =>
  /^wanted:\d$/.test(from) ? Number(from[from.length - 1]) : -1;
