/**
 * Where the chop shops are: all over the city, against buildings that stand there anyway (feedback 148). The map knows
 * nothing about them. Each needs a wall without a door, and a free way straight back to the street. No screen.
 */
import {
  type City,
  DESIGNS,
  finderOf,
  type House,
  heightAt,
  ZONES,
  type ZoneName,
} from "../map/index";
import { entrancesOf, onWay } from "../shops/entrances";
import { unitsOf } from "../shops/units";
import { alleysOf } from "../traffic/alleys";
import { fencesOf } from "../traffic/fences";
import { wholeNetwork } from "../traffic/roads";
import type { Works } from "../traffic/works";
import { Streets } from "./streets";

/** Sheds sell parts, a garage at home is Dad's, and in the good parts of town they call it valet parking. The last one is yours. */
export type Front = "parts" | "dads" | "valet" | "den";
export interface Chop {
  front: Front;
  /** The middle of the mat, and the way into the building. */
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** Metres from the middle of the mat back to the street. */
  back: number;
}

/** Metres between two of them, at least. */
const APART = 600;
/** Metres from the wall to the middle of the mat. */
export const WALL = 4.4;
/** How far from there the street may be. Closer by the mat would lie on it, and traffic would drive into you. */
const [NEAR, FAR] = [4.5, 26];
/** Half as wide as what has to stay free, for a van with room beside it. */
const HALF = 2.4;
/** The most the ground may climb between the street and the wall, in metres. */
const CLIMB = 1.2;

const SHEDS =
  /^(chop-shop|respray|tyre-shop|warehouse|warehouse-row|distribution-hall|factory|saw-tooth-hall|market-hall|loft|brewery)$/;
const HOMES = /^(house-garage|corner-house|bungalow|twin-house|farmhouse|barn)$/;
/** You drive into these yourself, or other people do all day. */
const NEVER =
  /^(parking-garage|gas-station|drive-through|wash-block|bank|hospital|police|safehouse|church)/;

/** Which kind fits a building, and which buildings are asked first. */
function wish(design: string, zone: ZoneName): { front: Front; rank: number } | null {
  if (NEVER.test(design) || zone === "airport") return null;
  if (design === "chop-shop") return { front: "parts", rank: 0 };
  if (SHEDS.test(design)) return { front: "parts", rank: 1 };
  if (HOMES.test(design)) return { front: "dads", rank: 2 };
  if (zone === "suburbs" || zone === "countryside") return null;
  return { front: zone === "poor-side" || zone === "industry" ? "parts" : "valet", rank: 3 };
}

const known = new WeakMap<City, Chop[]>();
/** The same on every device: it only looks at the map. */
export function chopsOf(city: City, works: Works): readonly Chop[] {
  let own = known.get(city);
  if (!own) {
    const look = looker(city, works);
    const chops = find(city, look);
    own = [...chops, ...garages(city, look, chops)];
    known.set(city, own);
  }
  return own;
}

/** How far from a safehouse its garage door can be, in metres, and from a chop shop at least. */
const [AROUND, ELBOW] = [110, 14];
/** Every safehouse has a garage door too (row 398): in its own wall, or else in one close by. */
function garages(city: City, against: Look, chops: readonly Chop[]): Chop[] {
  const finder = finderOf(city);
  const out: Chop[] = [];
  for (const island of city.islands) {
    for (const p of island.places) {
      if (p.kind !== "safehouse") continue;
      const far = (o: { x: number; y: number }) => Math.hypot(o.x - p.x, o.y - p.y);
      const [x, y] = [p.x, p.y];
      const all = finder.housesIn(x - AROUND, y - AROUND, x + AROUND, y + AROUND);
      const houses = [...all]
        .filter((h) => {
          const { buildingKind = [] } = city.islands[h.island] ?? {};
          const design = DESIGNS[buildingKind[h.index] as number]?.name ?? "";
          return far(h) < AROUND && (design === "safehouse" || !NEVER.test(design));
        })
        .sort((a, b) => far(a) - far(b));
      for (const h of houses) {
        const own = against(h, "den");
        const near = (c: Chop) => own !== null && Math.hypot(c.x - own.x, c.y - own.y) < ELBOW;
        if (!own || chops.some(near) || out.some(near)) continue;
        out.push(own);
        break;
      }
    }
  }
  return out;
}

/** The spot for a mat against a building, or null when it has no wall for that. */
type Look = (h: House, front: Front) => Chop | null;
function looker(city: City, works: Works): Look {
  const finder = finderOf(city);
  const streets = new Streets(city);
  const { halves } = wholeNetwork(city);

  /** The middle of a spot lies on a street, not on the pavement beside it. */
  const onStreet = (x: number, y: number): boolean => {
    if (finder.blockAt(x, y)) return false;
    const door = streets.door(x, y);
    return door !== null && door.off < (halves[door.piece] ?? 0);
  };
  /** Metres back to the street, when nothing is in the way. */
  const backFrom = (x: number, y: number, dx: number, dy: number): number | null => {
    for (let b = 3.3; b <= FAR; b += 1.2) {
      const [px, py] = [x - dx * b, y - dy * b];
      if (onStreet(px, py)) return b < NEAR ? null : b;
      for (const side of [-1, 1]) {
        if (!works.isClear(px - dy * side, py + dx * side, HALF - 1)) return null;
      }
    }
    return null;
  };
  /** Doors, fences and what lies in an alley. The small things of the street are taken away: see `Stands`. */
  const inTheWay = (x: number, y: number, dx: number, dy: number, back: number): boolean => {
    const more = back + 6;
    const box = [x - more, y - more, x + more, y + more] as const;
    /** Whether a spot lies on the mat or on the way to it. */
    const on = (px: number, py: number, room = 0): boolean => {
      const a = (px - x) * dx + (py - y) * dy;
      const b = Math.abs((py - y) * dx - (px - x) * dy);
      return a > -back - 1 && a < WALL && b < HALF + room;
    };
    const steps = Math.ceil((back + WALL) / 0.8);
    const way = Array.from({ length: steps }, (_, k) => {
      const a = WALL - 0.4 - k * 0.8;
      return [x + dx * a, y + dy * a] as const;
    });
    // Three spots along the wall, for the windows of a shop.
    const wall = [-3, 0, 3].map((k) => [x + dx * WALL - dy * k, y + dy * WALL + dx * k] as const);
    for (const h of finder.housesIn(...box)) {
      for (const e of entrancesOf(city, h)) {
        if (on(e.x, e.y, e.half + 1) || way.some(([px, py]) => onWay(e, px, py))) return true;
      }
      for (const u of unitsOf(city, h)) {
        const before = wall.some(([px, py]) => {
          const [ex, ey] = [px - u.x, py - u.y];
          const a = ex * u.ux + ey * u.uy;
          return a > -1 && a < u.wide + 1 && Math.abs(ey * u.ux - ex * u.uy) < 2;
        });
        if (before) return true;
      }
    }
    for (const f of fencesOf(city).near(...box)) {
      for (let at = 0; at <= f.long; at += 0.8) {
        if (on(f.x + f.dx * at, f.y + f.dy * at, 0.4)) return true;
      }
    }
    return alleysOf(city)
      .near(...box)
      .items.some((i) => on(i.x, i.y, 1.2));
  };
  return (h, front) => {
    // Its front first, then both ends, and the back.
    for (const [f, s] of [
      [1, 0],
      [0, 1],
      [0, -1],
      [-1, 0],
    ] as const) {
      const [dx, dy] = f ? [-h.uy * f, h.ux * f] : [h.ux * s, h.uy * s];
      const [deep, wide] = f ? [h.depth, h.width] : [h.width, h.depth];
      if (wide < HALF * 2 + 1) continue;
      const [x, y] = [h.x - dx * (deep / 2 + WALL), h.y - dy * (deep / 2 + WALL)];
      if (!works.isClear(x, y, 3)) continue;
      // Along a slanting street a corner can still lie on it.
      const corner = (side: number) =>
        works.isClear(x - dx * NEAR - dy * side, y - dy * NEAR + dx * side, 0.3);
      if (!corner(-HALF) || !corner(HALF)) continue;
      const back = backFrom(x, y, dx, dy);
      if (back === null) continue;
      const up = (k: number) => heightAt(city.terrain, x + dx * k, y + dy * k);
      if (Math.abs(up(WALL) - up(-back)) > CLIMB || inTheWay(x, y, dx, dy, back)) continue;
      return { front, x, y, dx, dy, back };
    }
    return null;
  };
}

function find(city: City, against: Look): Chop[] {
  const finder = finderOf(city);
  const out: Chop[] = [];
  const ranks: { house: House; front: Front }[][] = [[], [], [], []];
  for (const house of finder.everyHouse()) {
    const island = city.islands[house.island];
    const design = DESIGNS[island?.buildingKind[house.index] as number]?.name ?? "";
    const zone = ZONES[island?.buildingZone[house.index] as number] as ZoneName;
    const own = wish(design, zone);
    if (own) ranks[own.rank]?.push({ house, front: own.front });
  }
  for (const { house: h, front } of ranks.flat()) {
    if (out.some((c) => Math.hypot(c.x - h.x, c.y - h.y) < APART)) continue;
    const chop = against(h, front);
    if (chop) out.push(chop);
  }
  return out;
}
