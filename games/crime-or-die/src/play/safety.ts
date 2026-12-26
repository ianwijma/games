/**
 * A seatbelt and a helmet (feedback 245 and 246). Both are an action: nobody has them on by themselves. Only the numbers, and
 * which vehicle has which: what it does to somebody who crashes is in `world.ts`.
 */
import type { Vehicle } from "../drive/vehicles";

/** Which part of what a fall costs is left with a helmet on, and how likely it comes off when they land. */
export const HELMET = { hurts: 0.4, lost: 0.35 } as const;

export type Safety = "belt" | "helmet";
/** What there is to put on in this one. Null: nothing, on the deck of a boat, or in a tank that nobody flies out of. */
export const safetyOf = ({ family, drive }: Vehicle): Safety | null =>
  family === "bike" ? "helmet" : family === "boat" || drive === "tank" ? null : "belt";
