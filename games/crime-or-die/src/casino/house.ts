/**
 * What a casino has to lose, and how much somebody can bet there. Every casino has a purse for the day: wins come out of
 * it and losses go into it, and empty is empty. So whatever trick somebody finds, it can never bring more than that. See
 * docs/crime-or-die/casino.md. Pure.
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

/** What the purse is of the quota of today, by level. */
const SHARE = [0.1, 0.2, 0.5, 1] as const;
/** The four chips for a table, and the three bets of a slot machine. On the first day, for one player. */
const CHIPS = [
  [5, 10, 25, 50],
  [10, 25, 50, 100],
  [25, 50, 100, 250],
  [50, 100, 250, 500],
] as const;
const PULLS = [
  [1, 5, 10],
  [1, 5, 20],
  [5, 25, 50],
  [10, 50, 100],
] as const;
/** How much heat the door of every level still lets in. A back room asks nothing. */
const LETS_IN = [5, 1, 0, 0] as const;
export const letsIn = (level: Level, heat: number): boolean => heat <= LETS_IN[level];

/** Dollars that one player has to bring to the bank on the first day of a normal quota. */
export const FIRST_DAY = 5000;
/** What a day asks: of everybody together, and of each of them. Who roams free has the first day for ever. */
export interface Stakes {
  all: number;
  each: number;
  /** Nobody ends the day here, so the purse fills up again by itself. */
  free: boolean;
}
export const FREE: Stakes = { all: FIRST_DAY, each: FIRST_DAY, free: true };
/** Seconds in which an empty purse is full again, for who roams free. */
const REFILL = 900;

export class House {
  /** Dollars it can still lose. */
  purse: number;
  private readonly full: number;
  readonly chips: readonly number[];
  readonly pulls: readonly number[];
  constructor(
    readonly level: Level,
    private readonly stakes: Stakes,
    left: number | null = null,
  ) {
    this.full = Math.round(stakes.all * SHARE[level]);
    this.purse = left ?? this.full;
    // When a day asks twice as much, everything costs twice as much.
    const times = 2 ** Math.max(0, Math.floor(Math.log2(stakes.each / FIRST_DAY)));
    this.chips = CHIPS[level].map((c) => c * times);
    this.pulls = PULLS[level].map((c) => c * times);
  }
  /** Nobody lost or won anything here that still counts. */
  get fresh(): boolean {
    return this.purse === this.full;
  }
  /** The most that somebody can put on something simple, such as red: a tenth of a full purse. */
  get most(): number {
    return Math.max(this.chips[3] ?? 0, Math.round(this.full / 10));
  }
  /** Somebody's bet goes into the purse. */
  gets(much: number) {
    this.purse += much;
  }
  /** Somebody wins this much. What they really get: never more than there is. */
  gives(much: number): number {
    const real = Math.min(this.purse, Math.round(much));
    this.purse -= real;
    return real;
  }
  /** `dt` seconds go by. */
  step(dt: number) {
    if (this.stakes.free && this.purse < this.full) {
      this.purse = Math.min(this.full, this.purse + (this.full / REFILL) * dt);
    }
  }
}
