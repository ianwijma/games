/**
 * What every game in a casino or an arcade has in common, for `features/casino/rules.ts`. A slot machine is a table for one. It knows
 * no game and none of their views, so every game can take it. Pure.
 */
import type { Own, View } from "./gameview";

/** Money for who sits there: what they won, and what they had bet for it. */
export interface Paid {
  seat: number;
  much: number;
  bet: number;
  /** Something came out as well, by its place in `PRIZES`. */
  prize?: number;
}

/** `V`: what a page shows of it. Without a usual one: a class that does not say it would not be asked for its view at all. */
export interface Game<V extends View> {
  /** Somebody takes this seat. `who`: for a machine that remembers how they left it. */
  sit(seat: number, who?: string): void;
  /**
   * They want something: a bet, a pull, another card. `cash`: what they have on them. Gives back what it costs them: 0 when it
   * is not possible now or free, and less than that when they get something back.
   */
  ask(seat: number, what: number, much: number, cash: number): number;
  /**
   * Whether this is what somebody asks for who is too late: a chip on what came out already, or their own bet back. When it costs them
   * something, or brings it, that is cheating: see `features/casino/rules-eyes.ts`. A game without this has nothing like it.
   */
  cheats?(what: number): boolean;
  /** They let go of the dice, or of the wheel: number `n` of this table, as `handOf` in `dice.ts` or `wheel.ts` writes it down. */
  throws?(seat: number, n: number, hand: readonly number[]): void;
  /** `dt` seconds later. Who gets money now. */
  step(dt: number): Paid[];
  /** What became of a prize that came out: somebody bought it from them, or it is theirs. */
  became?(seat: number, prize: number, sold: boolean): void;
  /** What would still be theirs if everything stopped now: for a save. */
  owed(seat: number): number;
  /** They stand up. What they take with them. */
  leave(seat: number): number;
  view(seat: number): Own<V>;
  /** Nobody who works there looks at this table now: see `features/casino/rules-eyes.ts`. */
  blind?: boolean;
  /** The card that nobody at the table may know yet, or null. */
  readonly secret?: number | null;
  /** What a machine of an arcade has in it, in dollars: for whoever breaks it. */
  readonly worth?: number;
}
