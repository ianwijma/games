/** The dice of a spot on the map: what it looks like, and what somebody finds there. */

/** Always the same throw for the same spot. */
export const diceOf = (spot: number): number => ((spot * 37) % 101) / 101;
