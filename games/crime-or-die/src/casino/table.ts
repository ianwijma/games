/** What every game in a casino has in common, for `play/casinos.ts`. A slot machine is a table for one. Pure. */
import type { SlotsView } from "./slots";

/** Money for who sits there: what they won, and what they had bet for it. */
export interface Paid {
  seat: number;
  much: number;
  bet: number;
}
/** What a page shows of any game. */
export interface View {
  /** Dollars in the purse of the house. */
  purse: number;
  /** Won minus lost since they sat down. */
  sum: number;
}
export type TableView = SlotsView;
/** Without what is the same for all of them. */
type Own<T> = T extends View ? Omit<T, keyof View> : never;

export interface Game {
  /**
   * Somebody wants something: a bet, a pull, another card. `cash`: what they have on them. Gives back what it costs them,
   * or 0 when it is not possible now, or free.
   */
  ask(seat: number, what: number, much: number, cash: number): number;
  /** `dt` seconds later. Who gets money now. */
  step(dt: number): Paid[];
  /** What would still be theirs if everything stopped now: for a save. */
  owed(seat: number): number;
  /** They stand up. What they take with them. */
  leave(seat: number): number;
  view(seat: number): Own<TableView>;
}
