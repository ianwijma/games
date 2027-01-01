/** The numbers that only the army itself asks: who sits in a carrier, how many come and when, and from how far. All are first guesses. */

/** Who sits in a carrier (feedback 232). The first one drives. */
export const SQUAD = [
  ...(["soldier", "sharpshooter", "warmedic"] as const),
  ...(["soldier", "soldier", "soldier"] as const),
] as const;
export const CARRIER = "army-carrier";
/** Seconds between two carriers for the same player. */
export const NEXT_SQUAD = 16;
/**
 * Tanks come one at a time, and not without end (feedback 230): so many in one war, by how strong the police are. Seconds until
 * the first one, and from when one is gone to the next.
 */
export const TANKS = { low: 2, normal: 3, high: 4 } as const;
export const [FIRST_TANK, NEXT_TANK] = [25, 40] as const;
/** Metres from somebody where a tank stops, and how fast it drives. */
export const [STANDS_OFF, ROLLS] = [27, 13] as const;
/** A medic: metres from which they come for somebody, and seconds until that one stands again. */
export const [CALLED, MENDS] = [50, 4] as const;
/** Metres round somebody the army is after where no ambulance comes (feedback 234). */
export const WAR_ZONE = 120;
