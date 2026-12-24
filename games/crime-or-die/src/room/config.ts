/** What the owner picks in the lobby: which kind of map, and its seed. */
import { defaults, PRESETS, type Preset, type Settings } from "../map/index";

export interface Config {
  /** The name of a preset of the map page. */
  map: string;
  /** Empty: another city every time. */
  seed: string;
  /** Friendly fire: what players do to each other hurts. During the round the owner can still change it. */
  friendly: boolean;
}
const LONGEST_SEED = 24;
/** Not everything that is fun to look at is a map to play on. */
const NOT_HERE = new Set(["A million hydrants"]);
export const MAPS: readonly Preset[] = PRESETS.filter((p) => !NOT_HERE.has(p.name));

/** Whatever came in as a config. Anything odd becomes the default. */
export function tidyConfig(raw: unknown): Config {
  const from = typeof raw === "object" && raw !== null ? (raw as Partial<Config>) : {};
  const map = MAPS.find((p) => p.name === from.map) ?? (MAPS[0] as Preset);
  const seed = typeof from.seed === "string" ? from.seed.trim().slice(0, LONGEST_SEED) : "";
  return { map: map.name, seed, friendly: from.friendly !== false };
}

/** All settings of the map. `random` gives a number when the owner left the seed empty. */
export function settingsOf(config: Config, random: () => number): Settings {
  const { map, seed } = tidyConfig(config);
  const preset = MAPS.find((p) => p.name === map);
  return {
    ...defaults(),
    ...preset?.settings,
    seed: seed || `city-${random()}`,
  };
}
