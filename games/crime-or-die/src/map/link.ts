/** Settings to a link and back. Every setting is written by its full name. */
import { ALL_SETTINGS, defaults, type Settings, type Value } from "./settings";
import { tidy } from "./settings";

/**
 * Goes up when the same settings start to give another map. A link stores it, so the page can say
 * that an old link was made by an older generator.
 */
export const GENERATOR_VERSION = 1;

const write = (v: Value): string => (v === true ? "yes" : v === false ? "no" : String(v));

/** `?generator=1&seed=dusk-4821&island-count=3…`. With `changedOnly`, defaults are left out. */
export function toQuery(settings: Settings, changedOnly = false): string {
  const q = new URLSearchParams({ generator: String(GENERATOR_VERSION) });
  for (const s of ALL_SETTINGS) {
    const v = settings[s.name] ?? s.value;
    if (!changedOnly || v !== s.value) q.set(s.name, write(v));
  }
  return `?${q}`;
}

/** Anything missing or unreadable gets its default, so any link gives a map. */
export function fromQuery(query: string): { settings: Settings; generator: number } {
  const q = new URLSearchParams(query);
  const settings = defaults();
  for (const s of ALL_SETTINGS) {
    const raw = q.get(s.name);
    if (raw !== null) settings[s.name] = tidy(s, raw);
  }
  const generator = Number(q.get("generator") ?? GENERATOR_VERSION);
  return { settings, generator: Number.isFinite(generator) ? generator : 0 };
}
