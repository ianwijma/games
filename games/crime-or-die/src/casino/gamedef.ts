/**
 * What one game in a casino or an arcade is, for everybody who does not play it: where they sit down for it, what the button says, and what a
 * round brought them. Only types. Each game has such a definition in `games/<game>.ts`, and `games.ts` is the list of them.
 *
 * **A new game,** on the side of the rules. The compiler names the ones that you forget:
 *
 * 1. What a page shows of it: `<game>view.ts`, with its name in `game`.
 * 2. How it is played: a class with the functions of `Game` in `game.ts`, and below it who makes one: `maker.ts`.
 * 3. This definition, in `games/<game>.ts`, and its line in `games.ts`.
 * 4. The line of its maker in `makers.ts`.
 * 5. Does its dealer hide a card, or does a bet fit that comes too late? Then also `hides` in here, and `cheats` in the class. **These two
 *    the compiler cannot name,** because a game may go without.
 *
 * **Then what somebody sees and hears of it:** three sister lists, that each say at the top what goes in there. Without a line in one of them the
 * compiler is red: `designer/panels.ts` (the panel, and what the coins say), `sound/tables.ts`, and `draw/gamethings.ts` (how it stands in a room).
 *
 * - **It stays light.** The sound and the screen ask it in every picture. So it takes what a page shows of the game as a type, and never the
 *   class that plays it: that one brings its engine along.
 * - **`V` is what a page shows of it.** A game that is played in another way in every kind of house has more of them: `LiarView | OpenView`.
 */
import type { ThingName } from "../shops/kind";
import type { View } from "./gameview";
import type { House } from "./house";
import type { Stool } from "./stools";
import type { Takings } from "./takings";

/** A machine or a table that it is played at, as it stands in a room. */
export interface PlayedAt {
  /** Exactly where `draw/games/<game>.ts` draws them: `draw/gamethings.test.ts` holds both. */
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
  /** One card of the dealer nobody may know, and who stands behind them sees it: `secret` of the game says which one. */
  hides?: true;
  /** It has money of the house in it, and this comes out when it breaks. Others give their own `worth`. */
  spills?: (house: House) => number;
}
