/**
 * What a world is made with (row 299): the mode, the map with its seed, and the rules of the quota. The owner picks it in
 * the lobby for a new world. Every save of that world has it, so the lobby can show it again.
 */
import { createRandom } from "@games/game";
import { mapPart, sameMap } from "../level/mapparts";
import { fromQuery, toQuery } from "../map/link";
import { PRESETS, type Preset } from "../map/presets";
import { defaults, type Settings } from "../map/settings";
import { CARRIES, type Carry } from "../people/arms";
import { STRENGTHS, type Strength } from "../play/law";
import { DIFFICULTIES, GROWTHS, LENGTHS, type Rules } from "../play/quota";
import { BREAKS, type Breaks } from "../shops/pieces";
import { clockFor } from "./run";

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
  /** The name of a preset of the map page, or `CUSTOM`. */
  map: string;
  /** With `CUSTOM`: every setting of the map that is not the usual one, as a link of the map page. Else empty. */
  custom: string;
  /** The same seed gives the same city. Empty until the page of the owner threw one. */
  seed: string;
  /** Another city every day of the quota, or at every Start for who roams free (row 300). `seed` is the next one. */
  random: boolean;
  /** How strong the police are, in both modes (row 323). */
  police: Strength;
  /** How many bullets everybody can carry, in both modes (row 336). */
  ammo: Carry;
  /** What of a building a car can go through, in both modes (row 375). */
  breaks: Breaks;
  /** Friendly fire: what players do to each other hurts. During the round the owner can still change it. */
  friendly: boolean;
  /** The saved game this lobby goes on with, such as "Quota, day 4". Empty: a new one. */
  goesOn: string;
  /** The release that saved game was made in, when that is another one: then its city can be another too. Else empty. */
  madeIn: string;
}
/** A map of your own, made in the map maker (row 294). */
export const CUSTOM = "Custom";
export const LONGEST_SEED = 24;
const [LONGEST_NAME, LONGEST_MAP, LONGEST_RELEASE] = [40, 12_000, 60];
/** Not everything that is fun to look at is a map to play on. */
const NOT_HERE = new Set(["A million hydrants"]);
export const MAPS: readonly Preset[] = PRESETS.filter((p) => !NOT_HERE.has(p.name));

/** Whatever came in as a config. Anything odd becomes the default. */
export function tidyConfig(raw: unknown): Config {
  const from = typeof raw === "object" && raw !== null ? (raw as Partial<Config>) : {};
  const words = (v: unknown, most: number) =>
    typeof v === "string" ? v.trim().slice(0, most) : "";
  const one = <T>(all: readonly T[], v: unknown, or: T): T => all.find((o) => o === v) ?? or;
  // A link is read setting by setting, and everything odd in it becomes the usual value.
  const own = typeof from.custom === "string" && from.custom.length <= LONGEST_MAP;
  const custom = from.map === CUSTOM && own ? (from.custom as string) : "";
  const map = MAPS.find((p) => p.name === from.map) ?? (MAPS[0] as Preset);
  return {
    mode: one(MODES, from.mode, "roam"),
    map: custom === "" ? map.name : CUSTOM,
    custom,
    seed: words(from.seed, LONGEST_SEED),
    random: from.random === true,
    police: one(STRENGTHS, from.police, "normal"),
    ammo: one(CARRIES, from.ammo, "normal"),
    breaks: one(BREAKS, from.breaks, "walls"),
    friendly: from.friendly !== false,
    difficulty: one(DIFFICULTIES, from.difficulty, "normal"),
    growth: one(GROWTHS, from.growth, "step"),
    minutes: one(LENGTHS, from.minutes, 15),
    goesOn: words(from.goesOn, LONGEST_NAME),
    madeIn: words(from.madeIn, LONGEST_RELEASE),
  };
}

/** The settings of a map before its seed: those of a preset, or of the map you made. */
const mapOf = ({ map, custom }: Pick<Config, "map" | "custom">): Settings =>
  map === CUSTOM
    ? fromQuery(custom).settings
    : { ...defaults(), ...MAPS.find((p) => p.name === map)?.settings };

/** All settings of the map. `random` gives a number when there is no seed yet. */
export function settingsOf(config: Config, random: () => number): Settings {
  const tidy = tidyConfig(config);
  return {
    ...mapOf(tidy),
    // A day of the quota goes from morning to evening in the city, whatever the preset says. The map stays the same.
    ...(tidy.mode === "quota" && { "day-length": clockFor(tidy.minutes) }),
    seed: tidy.seed || `city-${random()}`,
  };
}
/** Those of a new world, out of what the runtime gives for it. Without a seed of its own the number of the round gives one. */
export const newSettings = (config: unknown, seed: number): Settings =>
  settingsOf(tidyConfig(config), () => createRandom(seed).int(0x7fffffff));

/**
 * The map that a round with this config begins in, as its link: so a page can begin with it before the owner's device says which one it is.
 * That one is right when they differ: after a reload a world with Random can be in a later city. Null: only the owner's device knows it.
 */
export function mapAtStart(config: unknown): string | null {
  const tidy = tidyConfig(config);
  const { seed, goesOn, random, madeIn } = tidy;
  if (seed === "") return null;
  // Of a saved world with Random the lobby can show the city of tomorrow, and one of another release opens without what its map did not have.
  if (goesOn !== "" && (random || madeIn !== "")) return null;
  return toQuery(
    settingsOf(tidy, () => 0),
    { changedOnly: true },
  );
}

/** The other way round: which map and seed these settings are, for the lobby. */
export function chosenFor(settings: Settings): Pick<Config, "map" | "custom" | "seed"> {
  const seed = String(settings.seed ?? "").slice(0, LONGEST_SEED);
  const own = { ...settings, seed: "" };
  const preset = MAPS.find((p) =>
    sameMap({ ...mapOf({ map: p.name, custom: "" }), seed: "" }, own),
  );
  if (preset) return { map: preset.name, custom: "", seed };
  const custom = toQuery({ ...defaults(), ...mapPart(settings) }, { changedOnly: true });
  return { map: CUSTOM, custom, seed };
}
