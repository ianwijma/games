/** What the owner of a room chooses in the lobby, before the first card. Pure. */
import { GameError } from "@games/game";

/**
 * - nines: everybody lays the same nine cards in their own square, and then the bank opens one hand.
 * - bank: no house. One of you is the bank, and the others bet against that pot.
 * - squeeze: baccarat as in a casino, but while a card is bent open your bet has a price.
 */
export const MODES = ["nines", "bank", "squeeze"] as const;
export type Mode = (typeof MODES)[number];

/** count: after so many rounds, or when everybody was the bank so often. never: when all of you want to stop. */
export const ENDS = ["count", "never"] as const;
export type End = (typeof ENDS)[number];
/** Squares of nine cards. */
export const SQUARES = [1, 3, 5] as const;
export const ROUNDS = [5, 8, 12, 20] as const;
/** So often everybody is the bank. */
export const TIMES = [1, 2, 3] as const;

/** Money to begin with. The smallest bet is a twentieth of it. */
export const PURSES = [100, 200, 500, 1000] as const;
/** What you see of a card before you lay it in your square: only its edges, or all of it. */
export const LOOKS = ["edge", "whole"] as const;
/** Computer players come until there are so many at the table. 0: none at all. */
export const FILLS = [0, 4, 6, 8, 12, 20] as const;
/** Seconds that the others wait for somebody. */
export const WAITS = [10, 20, 40, 60] as const;

export interface Config {
  mode: Mode;
  end: End;
  squares: (typeof SQUARES)[number];
  rounds: (typeof ROUNDS)[number];
  times: (typeof TIMES)[number];
  purse: (typeof PURSES)[number];
  look: (typeof LOOKS)[number];
  fill: (typeof FILLS)[number];
  wait: (typeof WAITS)[number];
}
export const DEFAULTS: Config = {
  ...{ mode: "nines", end: "count", squares: 3, rounds: 8, times: 2 },
  ...{ purse: 200, look: "edge", fill: 4, wait: 20 },
};
/** At most so many at one table. */
export const SEATS = 20;
/** The smallest bet. */
export const unitOf = ({ purse }: Pick<Config, "purse">): number => purse / 20;
/** So many computer players sit down beside these friends. In a bank somebody has to bet against you. */
export const guestsFor = ({ fill, mode }: Pick<Config, "fill" | "mode">, friends: number): number =>
  Math.max(mode === "bank" && friends === 1 ? 1 : 0, fill - friends);

/** Comes from another page, so it can be anything. What is left out is as always. */
export function readConfig(config: unknown): Config {
  if (typeof config !== "object" || config === null) throw new GameError("Invalid settings");
  const own = { ...DEFAULTS, ...config } as Record<keyof Config, unknown>;
  const one = <T>(name: keyof Config, all: readonly T[]): T => {
    const found = all.find((each) => each === own[name]);
    if (found === undefined) throw new GameError(`Choose one of the settings for ${name}`);
    return found;
  };
  return {
    ...{ mode: one("mode", MODES), end: one("end", ENDS), squares: one("squares", SQUARES) },
    ...{ rounds: one("rounds", ROUNDS), times: one("times", TIMES), purse: one("purse", PURSES) },
    ...{ look: one("look", LOOKS), fill: one("fill", FILLS), wait: one("wait", WAITS) },
  };
}
