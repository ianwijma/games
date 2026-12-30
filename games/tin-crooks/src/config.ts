/** What the owner of a room chooses in the lobby, before the first race. All of it is play money. Pure. */
import { GameError } from "@games/game";
import { type Length, MANY } from "@games/race";

/**
 * - jump: bet on one, and jump over to another one while they run, or take your money.
 * - key: one of them is yours. You wind it up, before the race and in it.
 * - tricks: bet in secret, and then throw bananas, or give yours an extra turn.
 */
export const MODES = ["jump", "key", "tricks"] as const;
export type Mode = (typeof MODES)[number];
/**
 * How an evening is won.
 * - races: who has the most after so many races.
 * - goal: who has so much first.
 * - together: all of you together need a sum before the last race is over.
 * - never: it goes on until the owner of the room stops.
 */
export const ENDS = ["races", "goal", "together", "never"] as const;
export type Ends = (typeof ENDS)[number];

export const LONG = ["short", "normal", "long"] as const satisfies readonly Length[];
export const RACES = [5, 10, 15] as const;
export const GOALS = [500, 1000, 2500, 5000, 10000] as const;
/** New money for every race. */
export const EACH = [50, 100, 250, 500, 1000] as const;
/** Computer players come until there are so many. 0: none at all. */
export const FILLS = [0, 4, 8, 12, 20] as const;
/** Seconds that the others wait for the last one. 0: as long as it takes. */
export const WAITS = [0, 10, 20, 40] as const;

export interface Config {
  mode: Mode;
  long: (typeof LONG)[number];
  ends: Ends;
  races: (typeof RACES)[number];
  goal: (typeof GOALS)[number];
  each: (typeof EACH)[number];
  fill: (typeof FILLS)[number];
  wait: (typeof WAITS)[number];
}
export const DEFAULTS: Config = {
  ...{ mode: "jump", long: "normal", ends: "races", races: 10, goal: 2500 },
  ...{ each: 100, fill: 4, wait: 20 },
};
/** At most so many in one room. */
export const SEATS = 20;
/** So many times more money there is in the last race, when it is known which one that is. */
export const LAST = 3;

/**
 * So many computer players come. In a race with keys there are only six crooks: who of them has no friend gets a computer
 * player, whatever was chosen.
 */
export const guestsFor = ({ fill, mode }: Pick<Config, "fill" | "mode">, friends: number) =>
  Math.max(0, (mode === "key" ? MANY : fill) - friends);

/** Whether there is a last race that everybody can see coming. */
export const hasLast = ({ ends }: Pick<Config, "ends">): boolean =>
  ends === "races" || ends === "together";
/** What everybody gets to bet in this race. In a race with keys the prizes are made of it. */
export const moneyIn = (config: Config, round: number): number =>
  config.each * (hasLast(config) && round >= config.races ? LAST : 1);
/** What the first three bring in a race with keys, for one of them. */
export const prizesIn = (config: Config, round: number): readonly number[] =>
  [3, 1.5, 0.5].map((times) => times * moneyIn(config, round));

/** In a race with keys the prizes are always the same sum, so there is nothing to reach together. */
export const canEnd = (mode: Mode, ends: Ends): boolean => mode !== "key" || ends !== "together";

/**
 * What so many friends need together. A fair race gives back what went in, on average, and about half of the evenings are
 * under that. Tricks help who you bet on, so then it is more.
 */
export function targetOf(config: Config, friends: number): number {
  const all = config.each * (config.races - 1 + LAST) * friends;
  return Math.ceil((all * (config.mode === "tricks" ? 1.1 : 0.9)) / 50) * 50;
}

/** Comes from another page, so it can be anything. What is left out is as always. */
export function readConfig(config: unknown): Config {
  if (typeof config !== "object" || config === null) throw new GameError("Invalid settings");
  const own = { ...DEFAULTS, ...config } as Record<keyof Config, unknown>;
  const one = <T>(name: keyof Config, all: readonly T[]): T => {
    const found = all.find((each) => each === own[name]);
    if (found === undefined) throw new GameError(`Choose one of the settings for ${name}`);
    return found;
  };
  const [mode, ends] = [one("mode", MODES), one("ends", ENDS)];
  return {
    ...{ mode, long: one("long", LONG), ends: canEnd(mode, ends) ? ends : DEFAULTS.ends },
    ...{ races: one("races", RACES), goal: one("goal", GOALS), each: one("each", EACH) },
    ...{ fill: one("fill", FILLS), wait: one("wait", WAITS) },
  };
}
