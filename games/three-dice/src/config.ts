/** What the owner of a room chooses in the lobby, before the first shake. Pure. */
import { GameError } from "@games/game";

/**
 * - open: money on a cloth. The dome goes up die by die, and after each of them you may move all you have.
 * - liar: one looks, shows one die, and says how much there is. The next one believes it, or opens it.
 * - streak: higher or lower than the last one? The sooner you dare, the more it counts.
 */
export const MODES = ["open", "liar", "streak"] as const;
export type Mode = (typeof MODES)[number];
/** Dull glass, in which you see something move, or a lid of metal: then you only hear it. */
export const DOMES = ["glass", "metal"] as const;

/** When the evening is over: after so many rounds, games or runs, or when all of you want to stop. */
export const ENDS = ["count", "never"] as const;
export const ROUNDS = [5, 10, 15, 20] as const;
export const GAMES = [1, 3, 5] as const;
export const RUNS = [1, 3, 5, 10] as const;

/** liar: how often you can be wrong. */
export const HEARTS = [2, 3, 5] as const;
/** open: new money for every round. */
export const EACH = [100, 200, 500, 1000] as const;
/** Computer players come until there are so many at the table. 0: none at all. */
export const FILLS = [0, 4, 6, 8, 12, 20] as const;
/** Seconds that the others wait for somebody. */
export const WAITS = [10, 20, 40, 60] as const;

export interface Config {
  mode: Mode;
  dome: (typeof DOMES)[number];
  end: (typeof ENDS)[number];
  rounds: (typeof ROUNDS)[number];
  games: (typeof GAMES)[number];
  runs: (typeof RUNS)[number];
  hearts: (typeof HEARTS)[number];
  each: (typeof EACH)[number];
  fill: (typeof FILLS)[number];
  wait: (typeof WAITS)[number];
}
export const DEFAULTS: Config = {
  ...{ mode: "open", dome: "glass", end: "count", rounds: 10, games: 1, runs: 3 },
  ...{ hearts: 3, each: 100, fill: 4, wait: 20 },
};
/** So many rounds, games or runs this evening has, or null: it has no end of its own. */
export const lengthOf = ({ mode, end, rounds, games, runs }: Config): number | null =>
  end === "never" ? null : { open: rounds, liar: games, streak: runs }[mode];

/** At most so many at one table. */
export const SEATS = 20;
/** So many computer players sit down beside these friends. */
export const guestsFor = ({ fill }: Pick<Config, "fill">, friends: number): number =>
  Math.max(0, fill - friends);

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
    ...{ mode: one("mode", MODES), dome: one("dome", DOMES), end: one("end", ENDS) },
    ...{ rounds: one("rounds", ROUNDS), games: one("games", GAMES), runs: one("runs", RUNS) },
    ...{ hearts: one("hearts", HEARTS), each: one("each", EACH) },
    ...{ fill: one("fill", FILLS), wait: one("wait", WAITS) },
  };
}
