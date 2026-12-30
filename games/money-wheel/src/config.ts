/** What the owner of a room chooses in the lobby. All of it is play money. Pure. */
import { GameError } from "@games/game";

/**
 * - stay: all of you are on one wheel. What it stops on is shared, and turns red. Stay on, or take your money?
 * - build: you decide what is on your wheel. Everybody has one of their own.
 * - hand: nothing is drawn. Everybody swings a wheel of their own, and has to hit the gold.
 * - words: your own words are on it. No money, no end.
 */
export const MODES = ["stay", "build", "hand", "words"] as const;
export type Mode = (typeof MODES)[number];

export const ROUNDS = [3, 5, 7] as const;
/** So many swings in "By hand". */
export const THROWS = [5, 8, 12] as const;
/** So many wedges are red when a round begins. */
export const REDS = [1, 2, 4] as const;
/** Computer players come until there are so many. 0: none at all. */
export const FILLS = [0, 4, 8, 12, 20] as const;
/** Seconds that the others wait for the last one. 0: as long as it takes. */
export const WAITS = [0, 10, 20, 40] as const;
/** Your own words: how many, and how long each. */
export const WORDS = { least: 2, most: 24, long: 24 } as const;

export interface Config {
  mode: Mode;
  rounds: (typeof ROUNDS)[number];
  throws: (typeof THROWS)[number];
  reds: (typeof REDS)[number];
  fill: (typeof FILLS)[number];
  wait: (typeof WAITS)[number];
  words: string[];
}
export const DEFAULTS: Config = {
  ...{ mode: "stay", rounds: 5, throws: 8, reds: 2, fill: 4, wait: 20 },
  words: ["You", "Somebody else", "Everybody", "Nobody", "The oldest", "The youngest"],
};
/** At most so many in one room. */
export const SEATS = 20;

/** Only where you play against each other. */
export const hasGuests = (mode: Mode): boolean => mode === "stay" || mode === "hand";
export const guestsFor = ({ fill, mode }: Pick<Config, "fill" | "mode">, friends: number) =>
  hasGuests(mode) ? Math.max(0, fill - friends) : 0;

/** The words of a list with one on every line. */
export const readWords = (text: string): string[] =>
  text
    .split("\n")
    .map((word) => word.trim().slice(0, WORDS.long).trim())
    .filter((word) => word.length > 0)
    .slice(0, WORDS.most);

/** Comes from another page, so it can be anything. What is left out is as always. */
export function readConfig(config: unknown): Config {
  if (typeof config !== "object" || config === null) throw new GameError("Invalid settings");
  const own = { ...DEFAULTS, ...config } as Record<keyof Config, unknown>;
  const one = <T>(name: keyof Config, all: readonly T[]): T => {
    const found = all.find((each) => each === own[name]);
    if (found === undefined) throw new GameError(`Choose one of the settings for ${name}`);
    return found;
  };
  const mode = one("mode", MODES);
  const { words } = own;
  if (!Array.isArray(words) || !words.every((word) => typeof word === "string")) {
    throw new GameError("Write some words for on the wheel");
  }
  const list = readWords(words.join("\n"));
  if (mode === "words" && list.length < WORDS.least) {
    throw new GameError(`Write at least ${WORDS.least} words for on the wheel`);
  }
  return {
    ...{ mode, rounds: one("rounds", ROUNDS), throws: one("throws", THROWS) },
    ...{ reds: one("reds", REDS), fill: one("fill", FILLS), wait: one("wait", WAITS) },
    words: list,
  };
}
