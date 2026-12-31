/**
 * What every game in a casino or an arcade has in common, for `play/casinos.ts`. A slot machine is a table for one. Pure.
 */
import type { BaccaratView } from "./baccaratview";
import type { BlackjackView } from "./blackjack";
import type { BoardView } from "./boardview";
import type { BonkView } from "./bonkview";
import type { BrakesView } from "./brakesview";
import type { CansView } from "./cansview";
import type { ClawView } from "./claw";
import type { CrooksView } from "./crooksview";
import type { DiceTableView } from "./dice";
import type { LiarView } from "./domeliarview";
import type { OpenView } from "./domeopenview";
import type { StreakView } from "./domestreakview";
import type { Own } from "./gameview";
import type { PokerView } from "./pokerview";
import type { PusherView } from "./pusherview";
import type { SlotsView } from "./slots";
import type { ColoursView } from "./wheelcoloursview";
import type { StayView } from "./wheelstayview";

/** Money for who sits there: what they won, and what they had bet for it. */
export interface Paid {
  seat: number;
  much: number;
  bet: number;
  /** Something came out as well, by its place in `PRIZES`. */
  prize?: number;
}
/** Three dice under a dome: every kind of house has its own way to play. */
export type DomeTableView = LiarView | StreakView | OpenView;
/** And so has the money wheel. */
export type WheelTableView = ColoursView | StayView;
export type TableView =
  | (SlotsView | BlackjackView | BoardView | PokerView | CrooksView | DiceTableView)
  | (DomeTableView | BaccaratView | WheelTableView)
  | (ClawView | PusherView | CansView | BrakesView | BonkView);

export interface Game {
  /** Somebody takes this seat. `who`: for a machine that remembers how they left it. */
  sit(seat: number, who?: string): void;
  /**
   * They want something: a bet, a pull, another card. `cash`: what they have on them. Gives back what it costs them: 0 when it
   * is not possible now or free, and less than that when they get something back.
   */
  ask(seat: number, what: number, much: number, cash: number): number;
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
  view(seat: number): Own<TableView>;
  /** Nobody who works there looks at this table now: see `eyes.ts`. */
  blind?: boolean;
  /** The card that nobody at the table may know yet, or null. */
  readonly secret?: number | null;
  /** What a machine of an arcade has in it, in dollars: for whoever breaks it. */
  readonly worth?: number;
}
