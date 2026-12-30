/** Settings to a link and back. Every setting is written by its full name. */
import { ALL_SETTINGS, defaults, type Settings, tidy, type Value } from "./settings";

/**
 * Goes up when the same settings start to give another map. A link stores it, so the page can say
 * that an old link was made by an older generator.
 */
export const GENERATOR_VERSION = 18;
/**
 * What an older link knows nothing of: the first version that makes it, and the value that means "without". With that it still
 * makes the maps of before.
 */
const LATER: Readonly<Record<string, readonly [since: number, without: Value]>> = {
  railway: [13, false],
  "grand-casino": [14, false],
  "nature-island": [16, false],
  "boat-islands": [17, "none"],
  "prison-island": [18, false],
};

/** What a link remembers besides the settings. */
export interface LinkExtras {
  /** Leave out what has its default value, for a shorter link. */
  changedOnly?: boolean;
  /** The preset these settings started from. */
  preset?: string;
  /** The code of the map. Opening the link later shows whether the generator still makes it. */
  code?: string;
  /** The version of the generator that made the map, when that is not this one. */
  generator?: number;
}

const write = (v: Value): string => (v === true ? "yes" : v === false ? "no" : String(v));

/** `?generator=1&seed=dusk-4821&island-count=3…` */
export function toQuery(settings: Settings, extras: LinkExtras = {}): string {
  const { generator = GENERATOR_VERSION } = extras;
  const q = new URLSearchParams({ generator: String(generator) });
  if (extras.preset) q.set("preset", extras.preset);
  if (extras.code) q.set("map-code", extras.code);
  for (const s of ALL_SETTINGS) {
    const v = settings[s.name] ?? s.value;
    // An older map does not have it, and nobody turned it off.
    const [since, without] = LATER[s.name] ?? [0];
    if (generator < since && v === without) continue;
    if (!extras.changedOnly || v !== s.value) q.set(s.name, write(v));
  }
  return `?${q}`;
}

export interface FromLink {
  settings: Settings;
  generator: number;
  preset: string | null;
  code: string | null;
  /** Settings that are off only because the link is older than they are. A new city can have them. */
  unknown: string[];
}

/** The settings of a link for a new city: with all that the map maker did not know yet when the link was made. */
export const renewed = ({ settings, unknown }: FromLink): Settings => {
  const all = defaults();
  return { ...settings, ...Object.fromEntries(unknown.map((n) => [n, all[n] as Value])) };
};

/** Anything missing or unreadable gets its default, so any link gives a map. */
export function fromQuery(query: string): FromLink {
  const q = new URLSearchParams(query);
  const settings = defaults();
  for (const s of ALL_SETTINGS) {
    const raw = q.get(s.name);
    if (raw !== null) settings[s.name] = tidy(s, raw);
  }
  const generator = Number(q.get("generator") ?? GENERATOR_VERSION);
  const unknown: string[] = [];
  for (const [name, [since, without]] of Object.entries(LATER)) {
    if (generator >= since || q.has(name)) continue;
    settings[name] = without;
    unknown.push(name);
  }
  const code = q.get("map-code");
  return {
    settings,
    generator: Number.isFinite(generator) ? generator : 0,
    preset: q.get("preset")?.slice(0, 60) ?? null,
    code: code && /^[A-Z2-9]{6}$/.test(code) ? code : null,
    unknown,
  };
}
