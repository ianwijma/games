/** What others may know of breaking into the rooms of a hotel: what somebody can do at a door, and what came of a room. */
import type { Inside } from "../../shops/inside";
import type { Lock } from "../../shops/roomparts";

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
/** A door of a hotel that they can pick, or a room that they can go through. */
export interface Break {
  shop: Inside;
  lock: Lock;
  what: "lock" | "room";
}
