/** What the owner of a room chooses in the lobby, before the first card. Pure. */
import { GameError } from "@games/game";
import { CREWS } from "./crews";

/**
 * How an evening is won. hands: the most chips after so many hands. knockout: until one has everything.
 * chips: who first has so many times what they began with. endless: until you stop.
 */
export const WAYS = ["hands", "knockout", "chips", "endless"] as const;
export const HANDS = [6, 12, 20] as const;
/** So many times what everybody began with. */
export const GOALS = [2, 3, 5] as const;
export const CHIPS = [250, 500, 1000, 2500] as const;
/** Somebody has no chips left. lend: the bank gives some. friend: a friend can. out: they watch. */
export const EMPTIES = ["lend", "friend", "out"] as const;
/** Computer players come until there are so many at the table. 0: none at all. */
export const FILLS = [0, 3, 4, 5, 6, 7, 8] as const;
/** Seconds that the others wait for the last one. 0: as long as it takes. */
export const WAITS = [0, 10, 20, 40] as const;

export interface Config {
  win: (typeof WAYS)[number];
  hands: (typeof HANDS)[number];
  goal: (typeof GOALS)[number];
  chips: (typeof CHIPS)[number];
  empty: (typeof EMPTIES)[number];
  fill: (typeof FILLS)[number];
  /** The table of computer players: their place in `CREWS`. */
  crew: number;
  wait: (typeof WAITS)[number];
}
export const DEFAULTS: Config = {
  ...{ win: "hands", hands: 12, goal: 3, chips: 500, empty: "lend", fill: 4, crew: 0, wait: 20 },
};

/** What the first step of an evening is worth. */
export const STEP = 5;
/** So many times that it becomes when an evening goes on until somebody has won. */
const RISES = [1, 2, 3, 5, 8, 12, 20, 30, 50, 80, 120, 200, 300, 500] as const;

/** What one step costs in this hand. The first hand is 1. The last one of an evening counts the most. */
export function stepIn({ win, hands }: Pick<Config, "win" | "hands">, hand: number): number {
  if (win === "endless") return STEP;
  if (win === "hands") {
    return STEP * (hand >= hands ? 5 : 1 + Math.floor(((hand - 1) * 3) / hands));
  }
  const every = win === "knockout" ? 4 : 6;
  const k = Math.min(RISES.length - 1, Math.floor((hand - 1) / every));
  return STEP * (RISES[k] as number);
}

/** What happens to somebody without chips. In a knock-out they are out, whatever else was chosen. */
export const emptyIn = ({ win, empty }: Pick<Config, "win" | "empty">): Config["empty"] =>
  win === "knockout" ? "out" : empty;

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
    ...{ win: one("win", WAYS), hands: one("hands", HANDS), goal: one("goal", GOALS) },
    ...{ chips: one("chips", CHIPS), empty: one("empty", EMPTIES), fill: one("fill", FILLS) },
    crew: one(
      "crew",
      CREWS.map((_, k) => k),
    ),
    wait: one("wait", WAITS),
  };
}
