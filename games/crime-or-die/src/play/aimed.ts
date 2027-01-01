/** What a parked car is called in the town that only one player is after, in `Loose.from`. Their hit list itself is in `features/hitlist/`. */

/** What a parked car is called in the town that only one player is after, in `Loose.from`. And which number that is, or -1. */
export const aimOf = (n: number): string => `hit:${n}`;
export const aimed = (from: string): number => {
  const n = /^hit:\d+$/.test(from) ? Number(from.slice(4)) : -1;
  return n < MOST_AIMS ? n : -1;
};
/** So many of those can stand in a city: everybody could have one, also who left today. */
export const MOST_AIMS = 24;
