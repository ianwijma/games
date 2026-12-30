/** The names of what gets better for good in a safehouse. What each does is in `play/upgrades.ts`. */

/** About yourself, and about what everybody on the team earns. */
export const OWN = ["body", "vest", "aid", "bag"] as const;
export const SHARED = ["cars", "jobs", "damage"] as const;
export type OwnUp = (typeof OWN)[number];
export type SharedUp = (typeof SHARED)[number];
export type UpId = OwnUp | SharedUp;
