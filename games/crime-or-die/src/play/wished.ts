/** What a parked car is called in the town that somebody wants today, in `Loose.from`, and how big the circle is that it stands in. What is wanted is in `features/dealers/`. */

/** Metres from the middle of that circle to its edge. */
export const AROUND = 90;

/** What the parked one is called in the town, in `Loose.from`. And which one of the list that is, or -1. */
export const wishOf = (k: number): string => `wanted:${k}`;
export const whichOf = (from: string): number =>
  /^wanted:\d$/.test(from) ? Number(from[from.length - 1]) : -1;
