/**
 * Which shops are open in a building, and where in it. Works from the seed and the numbers of the building
 * alone, so nothing has to be stored and everybody finds the same shop behind the same door.
 */
import { diceOf } from "../map/code";
import type { Design, Part } from "../map/designparts";
import { DESIGNS } from "../map/designs";
import { finderOf, type House } from "../map/finder";
import { hash, hashText, Rng } from "../map/num";
import { ZONES, type ZoneName } from "../map/settings";
import { heightAt } from "../map/terrain";
import type { City } from "../map/types";
import { backWish } from "./back";
import { siteOf } from "./hotelsite";
import type { ShopKind } from "./kind";
import { SHOP_KINDS } from "./kinds";
import { doorOf } from "./layout";
import type { Mall } from "./mall";
import { type Title, titleFor } from "./names";
import {
  around,
  cornerOf,
  type Face,
  faceOf,
  onFace,
  onHouse,
  roomBehind,
  type Taken,
} from "./sides";
import { sortOf } from "./sorts";

/** One shop: a rectangle in a building with its front on the street. */
export interface Unit {
  /** The same on every device: island, building and which shop in it. */
  key: string;
  house: House;
  kind: ShopKind;
  /** What this one is called, and the word on its front. */
  title: Title;
  /** The left end of the front, seen from the street. `ux, uy` runs along it, inwards is (-uy, ux). */
  x: number;
  y: number;
  ux: number;
  uy: number;
  wide: number;
  deep: number;
  seed: number;
  /** On which wall: the front, a side along another street, or one along an alley. */
  face: "front" | "side" | "alley";
  /** Which of its own side walls are on a street too, and have windows. */
  corner?: { left: boolean; right: boolean };
  /** One floor of a mall: a room with other shops in it. See `mall.ts`. */
  mall?: Mall & { level: number };
}

/** From a room to the map: `a` metres along its front, `b` metres inwards. */
export const onMapOf = (
  u: Pick<Unit, "x" | "y" | "ux" | "uy">,
  a: number,
  b: number,
): [number, number] => [u.x + a * u.ux - b * u.uy, u.y + a * u.uy + b * u.ux];
/** And back again. */
export const inUnit = (u: Pick<Unit, "x" | "y" | "ux" | "uy">, x: number, y: number) => {
  const [dx, dy] = [x - u.x, y - u.y];
  return { a: dx * u.ux + dy * u.uy, b: dy * u.ux - dx * u.uy };
};

/** How many of the places for a shop have one that is open. */
const OPEN = 0.88;
/** How many buildings of the industrial area have a shop, and how much a kind has to belong there. */
const [WORKS_OPEN, WORKS_LEAST] = [0.25, 2.5];
/** Buildings next to each other take turns: each has another part of the list to choose from first. */
const [TURNS, NOT_MY_TURN] = [5, 0.04];
const turnOf = SHOP_KINDS.map((k) => hash(hashText(k.id), 5, 5, 5) % TURNS);
/** From this wish on a kind and a building belong together, and nothing else moves in. */
const MADE_FOR = 4;
/** The front may not climb more than this, or the floor would stick out of the hill. */
const LEVEL = 0.6;
/** Metres of front the smallest shop needs, and the most shops in one building. */
const [LEAST, MOST] = [6.5, 8];
/** The same for a back door, how deep any shop is at least, and the most shops all round a building. */
const [LEAST_BACK, LEAST_DEEP, MOST_ROUND] = [5.5, 6.5, 12];
/** How many walls along an alley have a back door, and the most of them in one building. */
const [BACK_DOORS, MOST_BACKS] = [0.6, 2];

const isMadeFor = (k: ShopKind, design: string) => (k.fits?.[design] ?? 0) >= MADE_FOR;

const known = new WeakMap<City, Map<string, Unit[]>>();
/** The open shops of a building: next to each other along its front, round the corner, and at the back. */
export function unitsOf(city: City, house: House): Unit[] {
  let own = known.get(city);
  if (!own) {
    own = new Map();
    known.set(city, own);
  }
  const key = keyOf(house);
  let units = own.get(key);
  if (!units) {
    units = grandOf(city) === key ? grandIn(city, house) : findUnits(city, house);
    own.set(key, units);
  }
  return units;
}
const keyOf = (h: House) => `${h.island}:${h.index}`;

const CASINO = DESIGNS.findIndex((d) => d.name === "casino");
const isGrand = (k: ShopKind) => sortOf({ kind: k }) === "Grand casino";
const grandIn = (city: City, house: House) => findUnits(city, house, isGrand);
const grands = new WeakMap<City, string | null>();
/**
 * The building that always has a grand casino in it, so there is one in every city: the biggest that has room, on the main
 * island when it can be. What is in the other ones is up to the dice.
 */
function grandOf(city: City): string | null {
  let own = grands.get(city);
  if (own === undefined) {
    const found = [...finderOf(city).everyHouse()]
      .filter((h) => city.islands[h.island]?.buildingKind[h.index] === CASINO)
      .sort((p, q) => p.island - q.island || q.width * q.depth - p.width * p.depth)
      .find((h) => grandIn(city, h).length > 0);
    own = found ? keyOf(found) : null;
    grands.set(city, own);
  }
  return own;
}

/** `always`: what moves in there, instead of what the dice say. */
function findUnits(city: City, house: House, always?: (k: ShopKind) => boolean): Unit[] {
  const island = city.islands[house.island];
  const design = DESIGNS[island?.buildingKind[house.index] ?? -1];
  if (!island || !design) return [];
  const fronts = design.parts.filter(
    (p) => p.shop && p.z0 === 0 && !p.low && (!p.from || house.height >= p.from),
  );
  if (fronts.length === 0) return [];
  const zone = ZONES[island.buildingZone[house.index] as number] as ZoneName;
  const seed = hash(diceOf(city), house.island, house.index, 301);
  const rng = new Rng(seed, 1);
  const out: Unit[] = [];
  // The shops before a hotel are shallow, and leave its way in free.
  const site = siteOf(city, house);
  if (site?.shops === 0) return [];
  const add = (part: Part, left: number, wide: number, kind: ShopKind) => {
    const own = hash(seed, out.length, 7, 302);
    const most = site?.shops ?? Number.POSITIVE_INFINITY;
    const u = place(city, house, design, part, left, wide, most, kind, own, out.length, rng);
    if (u && !isWalled(city, u)) out.push(u);
  };

  // In the middle of a deep block of factories nobody comes by.
  if (zone === "industry" && !around(city).onStreet(house)) return [];
  // A furniture store sells furniture, and has the whole front for it.
  for (const part of site ? [] : fronts) {
    const [room, depth] = sizeOf(part, house);
    const wish = always ? { only: always } : { made: true };
    const kind = pickKind(design.name, zone, room, depth, [], rng, wish);
    if (!kind) continue;
    const wide = Math.min(room, kind.wide[1]);
    add(part, part.x0 * house.width + (room - wide) * rng.next(), wide, kind);
    return out;
  }
  const used: ShopKind[] = [];
  // Among the factories most doors are not those of a shop.
  const works = zone === "industry";
  if (works && rng.next() > WORKS_OPEN) return [];
  const spans = fronts.flatMap(
    (part): { part: Part; at: number; room: number; depth: number }[] => {
      const [room, depth] = sizeOf(part, house);
      if (!site) return [{ part, at: 0, room, depth }];
      const [left, right] = [room / 2 - site.way, room / 2 + site.way];
      return [
        { part, at: 0, room: left, depth: site.shops },
        { part, at: right, room, depth: site.shops },
      ];
    },
  );
  for (const { part, at: from, room, depth } of spans) {
    let at = from;
    while (room - at >= LEAST && out.length < (works ? 2 : MOST)) {
      const rest = room - at;
      const kind = pickKind(design.name, zone, rest, depth, used, rng, { turn: house.index });
      if (!kind) break;
      // Rather one shop more than one that is far too wide.
      const least = kind.wide[0];
      const most = Math.min(rest, kind.wide[1], least + Math.max(3, (kind.wide[1] - least) * 0.45));
      let wide = rng.range(least, most);
      if (rest - wide < LEAST) wide = Math.min(rest, kind.wide[1]);
      if (rng.next() < OPEN) {
        used.push(kind);
        add(part, part.x0 * house.width + at, wide, kind);
      }
      at += wide;
    }
  }
  if (!works) {
    // A shop at the corner looks out on both streets.
    const corner = cornerOf(city, house);
    for (const u of out) {
      const { u0, u1 } = floorOf(u);
      const left = (corner & 1) > 0 && u0 + house.width / 2 < 0.3;
      const right = (corner & 2) > 0 && house.width / 2 - u1 < 0.3;
      if (left || right) u.corner = { left, right };
    }
    if (!site) addSides(city, house, design.name, zone, fronts, out, used, seed);
  }
  return out;
}

const sizeOf = (p: Part, h: House): [number, number] => [
  (p.x1 - p.x0) * h.width,
  (p.y1 - p.y0) * h.depth,
];

function place(
  city: City,
  house: House,
  design: Design,
  part: Part,
  left: number,
  wide: number,
  most: number,
  kind: ShopKind,
  seed: number,
  number: number,
  rng: Rng,
): Unit | null {
  const deepest = rng.range(Math.max(kind.deep[0], kind.deep[1] * 0.75), kind.deep[1]);
  // An entrance or a sign can stand a bit before the front. Then the door is in that, not behind it.
  const lead = design.parts
    .filter((p) => p.z0 === 0 && !p.low && p.y1 >= part.y0 && p.y0 > part.y0 - 0.12)
    .filter((p) => p.x0 * house.width < left + wide && p.x1 * house.width > left)
    .reduce((least, p) => Math.min(least, p.y0), part.y0);
  const deep = Math.min((part.y1 - lead) * house.depth, deepest, most);
  const u = left - house.width / 2;
  const v = (lead - 0.5) * house.depth;
  const { ux, uy } = house;
  const at = (a: number, b: number): [number, number] => [
    house.x + a * ux - b * uy,
    house.y + a * uy + b * ux,
  ];
  const [x, y] = at(u, v);
  if (!isLevel(city, { x, y, ux, uy }, wide, deep)) return null;
  const key = `${house.island}:${house.index}:${number}`;
  const title = titleFor(kind, seed);
  return { key, house, kind, title, x, y, ux, uy, wide, deep, seed, face: "front" };
}

/** Whether its door would open against a wall: that of the building next to it, on a plot that is not at a street. */
function isWalled(city: City, u: Unit): boolean {
  const { door } = doorOf(u.kind, u.wide, u.seed);
  return [0.8, 2].some((out) => around(city).built(...onMapOf(u, door, -out)));
}

function isLevel(city: City, u: Pick<Unit, "x" | "y" | "ux" | "uy">, wide: number, deep: number) {
  const heights = (
    [
      [0, 0],
      [wide, 0],
      [0, deep],
      [wide, deep],
    ] as const
  ).map(([a, b]) => heightAt(city.terrain, ...onMapOf(u, a, b)));
  return Math.max(...heights) - Math.min(...heights) <= LEVEL;
}

/** The floor a shop takes, in the measures of its building. */
export function floorOf(u: Unit): Taken {
  const { house } = u;
  const [p, q] = [onMapOf(u, 0, 0), onMapOf(u, u.wide, u.deep)].map(([x, y]) => {
    const [dx, dy] = [x - house.x, y - house.y];
    return [dx * house.ux + dy * house.uy, dy * house.ux - dx * house.uy] as const;
  }) as [readonly [number, number], readonly [number, number]];
  return {
    u0: Math.min(p[0], q[0]),
    u1: Math.max(p[0], q[0]),
    v0: Math.min(p[1], q[1]),
    v1: Math.max(p[1], q[1]),
  };
}

/** The shops round the corner, and the back doors, on what the ones at the front leave free. */
function addSides(
  city: City,
  house: House,
  design: string,
  zone: ZoneName,
  fronts: readonly Part[],
  out: Unit[],
  used: ShopKind[],
  seed: number,
) {
  const corner = cornerOf(city, house);
  const rng = new Rng(seed, 9);
  const taken = out.map(floorOf);
  let backs = 0;
  for (const part of fronts) {
    for (const side of ["left", "right", "back"] as const) {
      const street =
        (side === "left" && (corner & 1) > 0 && part.x0 < 0.02) ||
        (side === "right" && (corner & 2) > 0 && part.x1 > 0.98);
      if (!street && (backs >= MOST_BACKS || zone === "industry")) continue;
      // Always the same dice, whatever comes of it.
      const luck = rng.next();
      if (!street && luck > BACK_DOORS) continue;
      const face = faceOf(side, part, house);
      const least = street ? LEAST : LEAST_BACK;
      // On both sides a street: each gets half of the floor.
      const most = street && corner === 3 ? face.deep / 2 : face.deep;
      let a = 0.2;
      while (face.long - a >= least && out.length < MOST_ROUND) {
        const deep = Math.min(most, roomBehind(face, a, a + least, taken));
        if (deep < LEAST_DEEP) {
          a += 1;
          continue;
        }
        // As far along the wall as it is about as deep.
        let room = least;
        while (
          a + room + 1 <= face.long &&
          roomBehind(face, a, a + room + 1, taken) >= Math.min(deep, 9)
        ) {
          room++;
        }
        const depth = Math.min(most, roomBehind(face, a, a + room, taken));
        const kind = pickKind(design, zone, room, depth, used, rng, {
          turn: street ? house.index : undefined,
          back: !street,
        });
        if (!kind) {
          a += 2;
          continue;
        }
        const wide = Math.min(room, rng.range(kind.wide[0], widest(kind)));
        const inside = Math.min(depth, rng.range(kind.deep[0], kind.deep[1]));
        const own = hash(seed, out.length, 7, 302);
        const unit = onSide(city, house, street, face, a, wide, inside, kind, own, out.length);
        if (!unit || (street && rng.next() > OPEN)) {
          a += street ? wide : 2;
          continue;
        }
        out.push(unit);
        used.push(kind);
        taken.push(floorOf(unit));
        a += wide;
        if (!street) {
          backs++;
          break;
        }
      }
    }
  }
}

const widest = (k: ShopKind) => k.wide[0] + Math.max(3, (k.wide[1] - k.wide[0]) * 0.45);

function onSide(
  city: City,
  house: House,
  street: boolean,
  face: Face,
  a: number,
  wide: number,
  deep: number,
  kind: ShopKind,
  seed: number,
  number: number,
): Unit | null {
  const [x, y] = onHouse(house, ...onFace(face, a, 0));
  const [au, av] = face.along;
  const [ux, uy] = [au * house.ux - av * house.uy, au * house.uy + av * house.ux];
  if (!isLevel(city, { x, y, ux, uy }, wide, deep)) return null;
  // There has to be a way to its door: nothing built, and for a back door an alley.
  const { door, half } = doorOf(kind, wide, seed);
  const town = around(city);
  for (const off of [door - half, door, door + half]) {
    for (const out of [0.8, 2]) {
      if (town.built(...onMapOf({ x, y, ux, uy }, off, -out))) return null;
    }
  }
  if (!street && !town.inAlley(...onMapOf({ x, y, ux, uy }, door, -1.6))) return null;
  const key = `${house.island}:${house.index}:${number}`;
  const title = titleFor(kind, seed);
  const where = street ? ("side" as const) : ("alley" as const);
  return { key, house, kind, title, x, y, ux, uy, wide, deep, seed, face: where };
}

/** A kind that fits. `made`: only one that belongs in this design. Never one the building has already. */
export function pickKind(
  design: string,
  zone: ZoneName,
  room: number,
  depth: number,
  used: ShopKind[],
  rng: Rng,
  {
    made = false,
    only,
    turn,
    back = false,
  }: {
    made?: boolean;
    only?: (k: ShopKind) => boolean;
    turn?: number | undefined;
    back?: boolean;
  } = {},
): ShopKind | null {
  const weights = SHOP_KINDS.map((k, i) => {
    if (back) {
      const fits = !used.includes(k) && room >= k.wide[0] && depth >= k.deep[0];
      return fits ? backWish(k) : 0;
    }
    if (only) {
      if (used.includes(k) || !only(k) || room < k.wide[0] || depth < k.deep[0]) return 0;
      return k.only ? 1 : (k.zones[zone] ?? 0) * (k.fits?.[design] ?? 1);
    }
    const wish = k.fits?.[design];
    if (used.includes(k) || (made && !isMadeFor(k, design)) || (k.only && !wish)) return 0;
    if (room < k.wide[0] || depth < k.deep[0]) return 0;
    const own = k.zones[zone] ?? 0;
    if (!made && zone === "industry" && own < WORKS_LEAST) return 0;
    const mine = turn === undefined || turnOf[i] === turn % TURNS ? 1 : NOT_MY_TURN;
    return (made ? 1 : own * mine) * (wish ?? 1);
  });
  let roll = rng.next() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i] as number;
    if (roll < 0) return SHOP_KINDS[i] as ShopKind;
  }
  return null;
}
