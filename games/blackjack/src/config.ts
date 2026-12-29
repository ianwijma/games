/** What the owner of a room chooses in the lobby, before the first card. Pure. */
import { RULES, type Rules } from "@games/cards";
import { GameError } from "@games/game";
import { DEALERS, LEVELS, type Level } from "./dealers";

export const CHIPS = [50, 100, 200, 500, 1000, 2000, 5000, 10000] as const;
/** Seconds that the others wait for the last one. 0: as long as it takes. */
export const WAITS = [0, 10, 20, 40] as const;
export const DECKS = [1, 2, 4, 6] as const;

export interface Config {
  /** What everybody begins with. */
  chips: (typeof CHIPS)[number];
  /** How many chips the dealers have. */
  level: Level;
  /** The dealer that the evening begins with: their place in `DEALERS`. */
  first: number;
  wait: (typeof WAITS)[number];
  decks: (typeof DECKS)[number];
  double: boolean;
  split: boolean;
  /** Six cards and not over 21 have won. */
  many: boolean;
  /** Who has chips may give some to who has none. */
  gifts: boolean;
}

export const DEFAULTS: Config = {
  ...{ chips: 200, level: "normal", first: 0, wait: 20, decks: 4 },
  ...{ double: true, split: true, many: true, gifts: true },
};

/** About what you have when you come to this dealer in an evening that began as always. */
export function chipsFor(level: Level, first: number): Config["chips"] {
  let have: number = DEFAULTS.chips;
  for (const { bank } of DEALERS.slice(0, first)) have += bank[level];
  const far = (chips: number) => Math.abs(Math.log(chips / have));
  return CHIPS.reduce<Config["chips"]>((a, b) => (far(b) < far(a) ? b : a), DEFAULTS.chips);
}

/** The chance that good players get past all dealers with these settings, from 0 to 1. Measured, not exact. */
export function chanceOfAll({ chips, level, first }: Config): number {
  let [have, chance] = [chips as number, 1];
  for (const { bank, odds } of DEALERS.slice(first)) {
    // In a fair game that is what you have against what is on the table in all.
    const good = have * odds;
    chance *= good / (good + bank[level]);
    have += bank[level];
  }
  return chance;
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
  const yes = [true, false] as const;
  return {
    ...{ chips: one("chips", CHIPS), level: one("level", LEVELS), wait: one("wait", WAITS) },
    first: one(
      "first",
      DEALERS.map((_, k) => k),
    ),
    decks: one("decks", DECKS),
    ...{ double: one("double", yes), split: one("split", yes) },
    ...{ many: one("many", yes), gifts: one("gifts", yes) },
  };
}

/** The rules at this table with this dealer. What a dealer says goes over what the table chose. */
export function rulesFor(config: Config, dealer: number, players: number): Rules {
  const { decks, double, split, many } = config;
  // With few decks and many friends the shoe may not run empty in the middle of a round.
  const least = Math.min(1, Math.max(RULES.least, (players * 6 + 6) / (decks * 52)));
  const house = { ...RULES, decks, least, double, split, many: many ? RULES.many : 0 };
  return { ...house, ...DEALERS[dealer]?.own };
}
