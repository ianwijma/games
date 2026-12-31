/** What a round at a game brought somebody. Each game says it in its definition: see `gamedef.ts`. Pure. */
import type { View } from "./gameview";
import { prizeOf } from "./prizes";
import type { ScoreView } from "./scoreview";

/** What a round at a game brought them. */
export interface Takings {
  round: number;
  /** Dollars that came back, or that a thing is worth which came out, and what they had put in. */
  won: number;
  bet: number;
}
/** It brought nothing, or nobody knows yet what. */
export const nothing = (round: number): Takings => ({ round, won: 0, bet: 0 });
/** For points: the record, and what fell out. */
export const ofPoints = (t: View & ScoreView & { got: number | null }): Takings => ({
  ...{ round: t.round, won: t.paid + (t.got === null ? 0 : prizeOf(t.got).pays), bet: t.price },
});
