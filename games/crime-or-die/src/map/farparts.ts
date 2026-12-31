/** What there is on the islands without a bridge. `farislands.ts` lays them out. */

/** What can be on such an island. One island can have more than one of them. */
export const FAR_PARTS = ["mansions", "casino", "prison", "smugglers", "nature"] as const;
export type FarPart = (typeof FAR_PARTS)[number];
