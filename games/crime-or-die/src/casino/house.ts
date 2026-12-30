/**
 * How much somebody can bet in a casino, and what is in its safe. There is no limit on what a casino can lose (row 407): only
 * the odds are on its side. See docs/crime-or-die/casino.md. Pure.
 */
import { sortOf } from "../shops/sorts";
import type { Unit } from "../shops/units";

/** From a back room to a grand casino. */
export type Level = 0 | 1 | 2 | 3;
const LEVELS: Readonly<Record<string, Level>> = {
  ...{ "Backroom gambling": 0, "Slot hall": 1, Casino: 2, "Grand casino": 3 },
};
/** Null: this is no casino. */
export const levelOf = (u: Pick<Unit, "kind" | "mall">): Level | null =>
  LEVELS[sortOf(u) ?? ""] ?? null;
/** Not a casino, so nobody watches you, but there are machines. */
const HALLS: ReadonlySet<string> = new Set(["Arcade", "Bar with games"]);
/** For how much somebody plays at a machine there: in an arcade as in a back room. Null: nobody can play there. */
export const levelAt = (u: Pick<Unit, "kind" | "mall">): Level | null =>
  levelOf(u) ?? (HALLS.has(sortOf(u) ?? "") ? 0 : null);

/** What is in the safe, as a part of the quota of today, by level. */
const SHARE = [0.1, 0.2, 0.5, 1] as const;
/** The four chips for a table. On the first day, for one player. */
const CHIPS = [
  [5, 10, 25, 50],
  [10, 25, 50, 100],
  [25, 50, 100, 250],
  [50, 100, 250, 500],
] as const;
/** What a card for a slot machine costs: nine turns. Always a number of times 50, see `PARTS` in `slots.ts`. */
const CARDS = [
  [50, 100, 200],
  [50, 100, 250],
  [100, 250, 500],
  [250, 500, 1000],
] as const;
/** What falls out of a slot machine that breaks. */
const SPILLS = [40, 80, 200, 400] as const;
/** What a chip costs for a pusher: a lot of them go in. */
const PUSHES = [5, 5, 10, 25] as const;

/** Dollars that one player has to bring to the bank on the first day of a normal quota. */
export const FIRST_DAY = 5000;
/** What a day asks: of everybody together, and of each of them. Who roams free has the first day for ever. */
export interface Stakes {
  all: number;
  each: number;
  /** No day ends here. */
  free: boolean;
}
export const FREE: Stakes = { all: FIRST_DAY, each: FIRST_DAY, free: true };

export class House {
  /** Dollars in the safe: how much somebody can put on a table follows from it. */
  readonly safe: number;
  readonly chips: readonly number[];
  /** What a card for a slot machine costs, and what falls out of one that breaks. */
  readonly cards: readonly number[];
  readonly spill: number;
  readonly push: number;
  /** What is in the jackpot of its slot machines, one for every price: see `slots.ts`. Empty: nobody played yet. */
  readonly pots: number[] = [];
  /** What it won from everybody so far. Below nothing when it lost more than that. */
  won = 0;
  constructor(level: Level, { all, each }: Stakes) {
    this.safe = Math.round(all * SHARE[level]);
    // When a day asks twice as much, everything costs twice as much.
    const times = 2 ** Math.max(0, Math.floor(Math.log2(each / FIRST_DAY)));
    this.chips = CHIPS[level].map((c) => c * times);
    this.cards = CARDS[level].map((c) => c * times);
    this.spill = SPILLS[level] * times;
    this.push = PUSHES[level] * times;
  }
  /** The most that somebody can put on something simple, such as red: a tenth of what is in the safe. */
  get most(): number {
    return Math.max(this.chips[3] ?? 0, Math.round(this.safe / 10));
  }
  /** Somebody's bet is for the house. */
  gets(much: number) {
    this.won += much;
  }
  /** Somebody wins this much, in whole dollars. */
  gives(much: number): number {
    const real = Math.round(much);
    this.won -= real;
    return real;
  }
}
