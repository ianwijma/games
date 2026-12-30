/** What the owner of a room chooses in the lobby, before the first spin. Pure. */
import { GameError } from "@games/game";
import { EACH, MODES, type Money, PURSES } from "./money";

export const SPINS = [5, 10, 15] as const;
/** Computer players come until there are so many at the table. 0: none at all. */
export const FILLS = [0, 4, 8, 12, 20] as const;
/** Seconds that the others wait for the last one. 0: as long as it takes. */
export const WAITS = [0, 10, 20, 40] as const;

export interface Config extends Money {
  spins: (typeof SPINS)[number];
  fill: (typeof FILLS)[number];
  wait: (typeof WAITS)[number];
  /** After a spin, some of you put their name on a pocket. */
  names: boolean;
}
export const DEFAULTS: Config = {
  ...{ mode: "new", each: 100, purse: 1000 },
  ...{ spins: 10, fill: 4, wait: 20, names: true },
};

/** At most so many at one table. */
export const SEATS = 20;
/** On so many places somebody can bet at once. */
export const PLACES = 20;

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
    ...{ mode: one("mode", MODES), each: one("each", EACH), purse: one("purse", PURSES) },
    ...{ spins: one("spins", SPINS), fill: one("fill", FILLS), wait: one("wait", WAITS) },
    names: one("names", [true, false] as const),
  };
}
