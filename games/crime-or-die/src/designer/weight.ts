/** How big a map gets, worked out before it is made. A very big one can close the browser of a phone. */
import { numberOf, type Settings } from "../map/settings";

/** Square kilometres of land, roughly. */
export function landOf(settings: Settings): number {
  const at = (name: string) => numberOf(settings, name);
  const lo = at("island-size-min");
  const hi = Math.max(lo, at("island-size-max"));
  // An island is no square and no full circle either: about 0.62 of its longest side squared.
  const others = (lo * lo + lo * hi + hi * hi) / 3;
  const all =
    at("hub-size") ** 2 +
    Math.max(0, at("island-count") - 1) * others +
    at("islet-count") * at("islet-size") ** 2;
  return all * 0.62;
}

/** The land of the first preset, to compare with. */
const NORMAL = 40;
/**
 * More than this and the page asks first. On 2026-12-23 an iPhone sometimes gave up at 250 km² and
 * at 1000 the whole browser closed. A map takes about 40% less memory since then, but nobody has
 * tried it on a phone again, so this stays on the safe side.
 */
const PHONE = 200;
const COMPUTER = 1200;

/** What to say before making a map that may be too much for this device. Null: go ahead. */
export function warningFor(settings: Settings, phone: boolean): string | null {
  const land = landOf(settings);
  if (land <= (phone ? PHONE : COMPUTER)) return null;
  const times = Math.round(land / NORMAL);
  return `This map has about ${Math.round(land).toLocaleString("en")} km² of land, ${times} times as much as Dusk City. ${
    phone ? "A phone" : "This computer"
  } can run out of memory, and then the browser closes the page.`;
}
