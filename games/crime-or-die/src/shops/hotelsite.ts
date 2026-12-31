/**
 * Where in a building its hotel lies. Along the front ordinary shops go on, with a small way in between
 * them, and behind those and on every floor above it is all hotel.
 */
import { DESIGNS } from "../map/designs";
import type { House } from "../map/finder";
import { heightAt } from "../map/terrain";
import type { City } from "../map/types";
import { onHouse } from "./sides";

export type HotelStyle = "motel" | "budget" | "resort" | "grand" | "pods";
export interface Site {
  style: HotelStyle;
  /** The left end of its front on the map, and how wide and deep it is. */
  x: number;
  y: number;
  wide: number;
  deep: number;
  /** Where its floor begins, in shares of the building. */
  x0: number;
  y0: number;
  /** How deep the shops at the front are, or 0 without any, and half the width of the way in. */
  shops: number;
  way: number;
}

/** The part of a design with the rooms: from and to, in shares of its width and depth. */
const PARTS: Record<string, readonly [HotelStyle, number, number, number, number, boolean]> = {
  motel: ["motel", 0, 1, 0.68, 1, false],
  hotel: ["budget", 0, 1, 0, 1, true],
  "hotel-court": ["resort", 0, 1, 0.5, 1, false],
  "grand-hotel": ["grand", 0, 1, 0, 1, true],
  "capsule-hotel": ["pods", 0.08, 0.92, 0.08, 0.92, true],
};
/** Metres: the least a hotel needs, and how much its floor may climb before it sticks out of the hill. */
const [LEAST_WIDE, LEAST_DEEP, LEVEL] = [30, 9.4, 0.8];
/** From this depth on there is room for shops along the front. */
const WITH_SHOPS = 19;

export function siteOf(city: City, house: House): Site | null {
  const design = DESIGNS[city.islands[house.island]?.buildingKind[house.index] ?? -1]?.name ?? "";
  const part = PARTS[design];
  if (!part) return null;
  const [style, x0, x1, y0, y1, street] = part;
  const [wide, deep] = [(x1 - x0) * house.width, (y1 - y0) * house.depth];
  if (wide < LEAST_WIDE || deep < LEAST_DEEP) return null;
  const at = (a: number, b: number) =>
    onHouse(house, (x0 - 0.5) * house.width + a, (y0 - 0.5) * house.depth + b);
  const heights = [at(0, 0), at(wide, 0), at(0, deep), at(wide, deep)].map(([x, y]) =>
    heightAt(city.terrain, x, y),
  );
  if (Math.max(...heights) - Math.min(...heights) > LEVEL) return null;
  const [x, y] = at(0, 0);
  const shops = street && deep >= WITH_SHOPS ? Math.min(11, Math.max(6.6, deep * 0.32)) : 0;
  return { style, x, y, wide, deep, x0, y0, shops, way: style === "grand" ? 4 : 2.6 };
}

export interface Hotel {
  site: Site;
}
