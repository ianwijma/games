/** Which settings decide the map, for the host and for the presets in `designer/shelf.ts`. */
import { MAP_SETTINGS, type Settings } from "../map/settings";

/** Only what decides the map. How you look at it is not part of a preset. */
export const mapPart = (s: Settings): Settings =>
  Object.fromEntries(MAP_SETTINGS.map((m) => [m.name, s[m.name] ?? m.value]));

export const sameMap = (a: Settings, b: Settings): boolean =>
  MAP_SETTINGS.every((m) => a[m.name] === b[m.name]);
