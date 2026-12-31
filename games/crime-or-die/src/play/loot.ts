/** What there is to find in a room of a hotel. */

/** How it is told, by the number that goes over the wire. */
export const LOOT = ["empty", "suitcase", "mattress", "ring", "gun", "bag"] as const;
export type LootName = (typeof LOOT)[number];
/** What came of it. `much`: only money. `heard`: somebody calls the police. */
export interface Haul {
  what: LootName;
  much: number;
  heard: boolean;
}
