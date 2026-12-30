/** The numbers of the police that shops need too. The others are in `play/law.ts`. */

/**
 * How an officer shoots at heat 3: metres to who they shoot at, at most and at least, seconds to draw and from one shot to
 * the next, and what a hit costs somebody of their 100, or their car. From further away they would shoot from outside the
 * picture: on foot it is ten metres to its closest edge, on a phone and on a computer. `keeps`: so far away they stay, because
 * they arrest nobody then. `window`: from less than this a hit on a car that stands still also costs who sits in it.
 */
export const GUN = {
  ...{ far: 10, near: 3, draws: 0.6, every: 1, hurts: 7, car: 3, push: 1 },
  ...{ keeps: 5, window: 6 },
} as const;
/** Seconds the police know a car or a face after they lost it (rows 122 and 344), and what another colour costs (row 84). */
export const [KNOWN, RESPRAY] = [180, 500];
