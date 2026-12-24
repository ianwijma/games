/** What the owner picks in the lobby: the mode, which kind of map, its seed, and the rules of the quota. */
import { defaults, PRESETS, type Preset, type Settings } from "../map/index";
import { clockFor, DIFFICULTIES, GROWTHS, LENGTHS, type Rules } from "./run";

/**
 * roam: the city, and nothing you have to do. quota: a run of days, each with an amount the team has to bring to
 * the bank. A saved game keeps its mode (rows 290 and 292).
 */
export const MODES = ["roam", "quota"] as const;
export type Mode = (typeof MODES)[number];
export const MODE_NAMES: Record<Mode, string> = { roam: "Free roam", quota: "Quota" };

/**
 * The rules of the quota are only for that mode. They and the mode are settings of the world: picked for a new one, and
 * locked after that (rows 154, 290 and 297).
 */
export interface Config extends Rules {
  mode: Mode;
  /** The name of a preset of the map page. */
  map: string;
  /** Empty: another city every time. */
  seed: string;
  /** Friendly fire: what players do to each other hurts. During the round the owner can still change it. */
  friendly: boolean;
  /** The saved game this lobby goes on with, such as "Quota, day 4". Empty: a new one. */
  goesOn: string;
}
const [LONGEST_SEED, LONGEST_NAME] = [24, 40];
/** Not everything that is fun to look at is a map to play on. */
const NOT_HERE = new Set(["A million hydrants"]);
export const MAPS: readonly Preset[] = PRESETS.filter((p) => !NOT_HERE.has(p.name));

/** Whatever came in as a config. Anything odd becomes the default. */
export function tidyConfig(raw: unknown): Config {
  const from = typeof raw === "object" && raw !== null ? (raw as Partial<Config>) : {};
  const map = MAPS.find((p) => p.name === from.map) ?? (MAPS[0] as Preset);
  const words = (v: unknown, most: number) =>
    typeof v === "string" ? v.trim().slice(0, most) : "";
  const one = <T>(all: readonly T[], v: unknown, or: T): T => all.find((o) => o === v) ?? or;
  return {
    mode: one(MODES, from.mode, "roam"),
    map: map.name,
    seed: words(from.seed, LONGEST_SEED),
    friendly: from.friendly !== false,
    difficulty: one(DIFFICULTIES, from.difficulty, "normal"),
    growth: one(GROWTHS, from.growth, "step"),
    minutes: one(LENGTHS, from.minutes, 15),
    goesOn: words(from.goesOn, LONGEST_NAME),
  };
}

/** All settings of the map. `random` gives a number when the owner left the seed empty. */
export function settingsOf(config: Config, random: () => number): Settings {
  const { map, seed, mode, minutes } = tidyConfig(config);
  const preset = MAPS.find((p) => p.name === map);
  return {
    ...defaults(),
    ...preset?.settings,
    // A day of the quota goes from morning to evening in the city, whatever the preset says. The map stays the same.
    ...(mode === "quota" && { "day-length": clockFor(minutes) }),
    seed: seed || `city-${random()}`,
  };
}
