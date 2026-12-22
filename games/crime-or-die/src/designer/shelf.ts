/** Your own presets: kept in this browser, and in and out as files. Built-in ones never change. */
import {
  defaults,
  GENERATOR_VERSION,
  MAP_SETTINGS,
  PRESETS,
  type Preset,
  tidy,
} from "../map/index";
import type { Settings } from "../map/index";

const KEY = "crime-or-die-presets";
const KIND = "crime-or-die-preset";
const LONGEST_NAME = 40;

/** Only what decides the map. How you look at it is not part of a preset. */
export const mapPart = (s: Settings): Settings =>
  Object.fromEntries(MAP_SETTINGS.map((m) => [m.name, s[m.name] ?? m.value]));

export const sameMap = (a: Settings, b: Settings): boolean =>
  MAP_SETTINGS.every((m) => a[m.name] === b[m.name]);

/** Every setting of a preset, with the defaults filled in. */
export const presetSettings = (p: Preset): Settings => ({ ...defaults(), ...p.settings });

export const tidyName = (name: string): string =>
  name.trim().replace(/\s+/g, " ").slice(0, LONGEST_NAME);

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const isBuiltIn = (name: string): boolean => PRESETS.some((p) => same(p.name, name));
export const isTaken = (name: string, mine: Preset[]): boolean =>
  isBuiltIn(name) || mine.some((p) => same(p.name, name));

/** This name, or the first of "name 2", "name 3" and so on that nobody has. */
export function freeName(name: string, mine: Preset[]): string {
  const wanted = tidyName(name) || "Preset";
  if (!isTaken(wanted, mine)) return wanted;
  for (let i = 2; ; i++) {
    const next = `${wanted.slice(0, LONGEST_NAME - 5)} ${i}`;
    if (!isTaken(next, mine)) return next;
  }
}

/** Whatever was stored or picked, as map settings. Unknown names are dropped, odd values corrected. */
function readSettings(raw: unknown): Settings | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const from = raw as Record<string, unknown>;
  return Object.fromEntries(
    MAP_SETTINGS.map((m) => [m.name, m.name in from ? tidy(m, from[m.name]) : m.value]),
  );
}

/** Storage can be full, blocked or edited by hand; then there are simply no own presets. */
export function readMine(): Preset[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(list)) return [];
    const out: Preset[] = [];
    for (const p of list) {
      const settings = readSettings(p?.settings);
      if (typeof p?.name === "string" && settings)
        out.push({ name: freeName(p.name, out), settings });
    }
    return out;
  } catch {
    return [];
  }
}

/** False when the browser did not keep it. */
export function writeMine(list: Preset[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function toFile(preset: Preset): { name: string; text: string } {
  const slug = preset.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return {
    name: `crime-or-die-${slug || "preset"}.json`,
    text: `${JSON.stringify(
      {
        kind: KIND,
        generator: GENERATOR_VERSION,
        name: preset.name,
        settings: mapPart(preset.settings),
      },
      null,
      2,
    )}\n`,
  };
}

/** A preset out of a file, or null when the file is something else. */
export function fromFile(text: string): (Preset & { generator: number }) | null {
  try {
    const raw = JSON.parse(text) as Record<string, unknown> | null;
    if (typeof raw !== "object" || raw === null || raw.kind !== KIND) return null;
    const settings = readSettings(raw.settings);
    if (!settings) return null;
    return {
      name: tidyName(typeof raw.name === "string" ? raw.name : "") || "Preset",
      settings,
      generator: typeof raw.generator === "number" ? raw.generator : 0,
    };
  } catch {
    return null;
  }
}
