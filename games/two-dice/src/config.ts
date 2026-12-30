/** What the owner of a room chooses in the lobby, before the first throw. Pure. */
import { GameError } from "@games/game";

/**
 * - number: a number is thrown, and then the question is what comes first: that number, or a 7.
 * - jump: your money grows with every throw, and a 7 takes it. Jump off in time.
 * - board: together you light the six boxes, before the dice went round five times.
 */
export const MODES = ["number", "jump", "board"] as const;
export type Mode = (typeof MODES)[number];

/**
 * When the evening is over.
 * - count: after so many sevens, or so many boards.
 * - each: when everybody has had the dice so often.
 * - never: when all of you want to stop.
 */
export const ENDS = ["count", "each", "never"] as const;
export type End = (typeof ENDS)[number];
export const SEVENS = [5, 10, 15, 20] as const;
export const BOARDS = [1, 3, 5] as const;
export const TIMES = [1, 2, 3] as const;

/** New money for every round. */
export const EACH = [100, 200, 500, 1000] as const;
/** Computer players come until there are so many at the table. 0: none at all. */
export const FILLS = [0, 4, 6, 8, 12, 20] as const;
/** Seconds that the others wait for somebody. */
export const WAITS = [10, 20, 40, 60] as const;

export interface Config {
  mode: Mode;
  end: End;
  sevens: (typeof SEVENS)[number];
  boards: (typeof BOARDS)[number];
  times: (typeof TIMES)[number];
  each: (typeof EACH)[number];
  fill: (typeof FILLS)[number];
  wait: (typeof WAITS)[number];
}
export const DEFAULTS: Config = {
  ...{ mode: "number", end: "count", sevens: 10, boards: 3, times: 2 },
  ...{ each: 100, fill: 4, wait: 20 },
};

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
    ...{ mode: one("mode", MODES), end: one("end", ENDS) },
    ...{ sevens: one("sevens", SEVENS), boards: one("boards", BOARDS), times: one("times", TIMES) },
    ...{ each: one("each", EACH), fill: one("fill", FILLS), wait: one("wait", WAITS) },
  };
}
