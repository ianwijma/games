/**
 * Where a team begins its day, and where somebody who roams free comes in: the safehouses of the city (rows 43, 55 and
 * 306). Every device finds the same ones in the same order, so on the line they are only a number.
 */
import { ZONES } from "../map/settings";
import type { City } from "../map/types";

export interface Spot {
  x: number;
  y: number;
}

/** In the middle of downtown there is always something to see, and to steal. */
export function middleOf(city: City): Spot {
  const hub = city.islands[0] as City["islands"][0];
  const { x, y } = hub.districts.find((d) => ZONES[d.zone] === "downtown") ?? hub;
  return { x, y };
}

const known = new WeakMap<City, readonly Spot[]>();
/** Those of the biggest island first. Never none: a map without safehouses has its downtown. */
export function homesOf(city: City): readonly Spot[] {
  let own = known.get(city);
  if (!own) {
    const all = city.islands.flatMap((i) => i.places.filter((p) => p.kind === "safehouse"));
    own = all.length > 0 ? all.map(({ x, y }) => ({ x, y })) : [middleOf(city)];
    known.set(city, own);
  }
  return own;
}
