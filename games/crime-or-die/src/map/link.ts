/** Settings to a link and back. Every setting is written by its full name. */
import { RELEASE } from "./release";
import { ALL_SETTINGS, defaults, type Settings, tidy, type Value } from "./settings";

/**
 * **Never goes up again.** Up to 18 the map maker had a number of its own. From 19 on the release says which one it was, so two changes to
 * the map do not clash on a number: see `Maker`. The number stays for a game from before that, which reads it as "newer than I am".
 */
export const GENERATOR_VERSION = 19;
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

/** Which map maker made a map. Links, level files and presets keep both, beside each other. */
export interface Maker {
  /** Its number: 1 to 18, and 19 for every one that has a release. */
  generator: number;
  /** The release it came with: `0.9.0`, or `0.8.0-pr-123` in a preview. Null up to 18, and when nobody can read it. */
  release: string | null;
}
/** The map maker of this game. */
export const MAKER: Maker = { generator: GENERATOR_VERSION, release: RELEASE };
/** What is read from outside: null when it cannot be the name of a release. */
export const readRelease = (raw: unknown): string | null =>
  typeof raw === "string" && /^[0-9a-z][0-9a-z.-]{0,59}$/i.test(raw) ? raw : null;
/** Whether that is the map maker of this game, so the same settings give the same map. */
export const isOurs = ({ generator, release }: Maker): boolean =>
  generator === GENERATOR_VERSION && release === RELEASE;

/** What a link remembers besides the settings. */
export interface LinkExtras {
  /** Leave out what has its default value, for a shorter link. */
  changedOnly?: boolean;
  /** The preset these settings started from. */
  preset?: string;
  /** The code of the map. Opening the link later shows whether the generator still makes it. */
  code?: string;
  /** What made the map, when that is not the map maker of this game. */
  maker?: Maker;
}

const write = (v: Value): string => (v === true ? "yes" : v === false ? "no" : String(v));

/** `?generator=19&release=0.9.0&seed=dusk-4821&island-count=3…` */
export function toQuery(settings: Settings, extras: LinkExtras = {}): string {
  const { generator, release } = extras.maker ?? MAKER;
  const q = new URLSearchParams({ generator: String(generator) });
  if (release !== null) q.set("release", release);
  if (extras.preset) q.set("preset", extras.preset);
  if (extras.code) q.set("map-code", extras.code);
  for (const s of ALL_SETTINGS) {
    const v = settings[s.name] ?? s.value;
    const [since, without] = LATER[s.name] ?? [0];
    if (generator < since) {
      // An older map does not have it, and nobody turned it off. Does it have it after all, then the link has to say so.
      if (v !== without) q.set(s.name, write(v));
    } else if (!extras.changedOnly || v !== s.value) q.set(s.name, write(v));
  }
  return `?${q}`;
}

export interface FromLink {
  settings: Settings;
  maker: Maker;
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
  // Somebody who types an address by hand does not say what made it.
  const typed = !q.has("generator");
  const generator = typed ? GENERATOR_VERSION : Number(q.get("generator"));
  const release = typed ? RELEASE : readRelease(q.get("release"));
  const unknown: string[] = [];
  for (const [name, [since, without]] of Object.entries(LATER)) {
    if (generator >= since || q.has(name)) continue;
    settings[name] = without;
    unknown.push(name);
  }
  const code = q.get("map-code");
  return {
    settings,
    maker: { generator: Number.isFinite(generator) ? generator : 0, release },
    preset: q.get("preset")?.slice(0, 60) ?? null,
    code: code && /^[A-Z2-9]{6}$/.test(code) ? code : null,
    unknown,
  };
}
