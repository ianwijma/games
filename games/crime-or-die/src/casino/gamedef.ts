/**
 * What one game in a casino or an arcade is, for everybody who does not play it: where they sit down for it, what the button says, and what a
 * round brought them. Only types. Each game has such a definition in `games/<game>.ts`, and `games.ts` is the list of them.
 *
 * - **It stays light.** The sound and the screen ask it in every picture. So it takes what a page shows of the game as a type, and never the
 *   class that plays it: that one brings its engine along.
 * - **`V` is what a page shows of it.** A game that is played in another way in every kind of house has more of them: `LiarView | OpenView`.
 */
import type { ThingName } from "../shops/kind";
import type { View } from "./gameview";
import type { Stool } from "./stools";
import type { Takings } from "./takings";

/** A machine or a table that it is played at, as it stands in a room. */
export interface PlayedAt {
  /** Exactly where `draw/gamethings.ts` draws them. */
  stools: readonly Stool[];
  /** There are no stools: they stand at it. */
  stands?: boolean;
  /** What it says on the button here, when that is something else than at the others. */
  label?: string;
  /** Somebody works at it, and stands so many metres behind the edge: see `casinoFloor`. */
  dealer?: number;
}
export interface GameDef<V extends View> {
  /** What it says on the button. */
  label: string;
  /** Everything that it is played at. Two games never have the same thing. */
  at: Partial<Record<ThingName, PlayedAt>>;
  /** What a round brought them. The coins over the panel and the sound both ask this, as soon as another `round` is there. */
  takings: (view: V) => Takings;
}
