/**
 * Which shops are open in a building, and where in it. Works from the seed and the numbers of the building
 * alone, so nothing has to be stored and everybody finds the same shop behind the same door.
 */
import {
  type City,
  DESIGNS,
  type Design,
  type House,
  hash,
  hashText,
  heightAt,
  type Part,
  Rng,
  ZONES,
  type ZoneName,
} from "../map/index";
import { SHOP_KINDS, type ShopKind } from "./kinds";
import type { Mall } from "./mall";
import { type Title, titleFor } from "./names";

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
  /** One floor of a mall: a room with other shops in it. See `mall.ts`. */
  mall?: Mall & { level: number };
}

/** From a room to the map: `a` metres along its front, `b` metres inwards. */
export const onMapOf = (
  u: Pick<Unit, "x" | "y" | "ux" | "uy">,
  a: number,
  b: number,
): [number, number] => [u.x + a * u.ux - b * u.uy, u.y + a * u.uy + b * u.ux];

/** How many of the places for a shop have one that is open. */
const OPEN = 0.88;
/** How many buildings of the industrial area have a shop, and how much a kind has to belong there. */
const [WORKS_OPEN, WORKS_LEAST] = [0.5, 2.5];
/** Buildings next to each other take turns: each has another part of the list to choose from first. */
const [TURNS, NOT_MY_TURN] = [5, 0.04];
const turnOf = SHOP_KINDS.map((k) => hash(hashText(k.id), 5, 5, 5) % TURNS);
/** From this wish on a kind and a building belong together, and nothing else moves in. */
const MADE_FOR = 4;
/** The front may not climb more than this, or the floor would stick out of the hill. */
const LEVEL = 0.6;
/** Metres of front the smallest shop needs, and the most shops in one building. */
const [LEAST, MOST] = [6.5, 8];

const isMadeFor = (k: ShopKind, design: string) => (k.fits?.[design] ?? 0) >= MADE_FOR;

/** The open shops of a building, next to each other along its front. */
export function unitsOf(city: City, house: House): Unit[] {
  const island = city.islands[house.island];
  const design = DESIGNS[island?.buildingKind[house.index] ?? -1];
  if (!island || !design) return [];
  const fronts = design.parts.filter(
    (p) => p.shop && p.z0 === 0 && !p.low && (!p.from || house.height >= p.from),
  );
  if (fronts.length === 0) return [];
  const zone = ZONES[island.buildingZone[house.index] as number] as ZoneName;
  const seed = hash(hashText(city.code), house.island, house.index, 301);
  const rng = new Rng(seed, 1);
  const out: Unit[] = [];
  const add = (part: Part, left: number, wide: number, kind: ShopKind) => {
    const own = hash(seed, out.length, 7, 302);
    const u = place(city, house, design, part, left, wide, kind, own, out.length, rng);
    if (u) out.push(u);
  };

  // A furniture store sells furniture, and has the whole front for it.
  for (const part of fronts) {
    const [room, depth] = sizeOf(part, house);
    const kind = pickKind(design.name, zone, room, depth, [], rng, { made: true });
    if (!kind) continue;
    const wide = Math.min(room, kind.wide[1]);
    add(part, part.x0 * house.width + (room - wide) * rng.next(), wide, kind);
    return out;
  }
  const used: ShopKind[] = [];
  // Among the factories most doors are not those of a shop.
  const works = zone === "industry";
  if (works && rng.next() > WORKS_OPEN) return [];
  for (const part of fronts) {
    const [room, depth] = sizeOf(part, house);
    let at = 0;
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
  const deep = Math.min((part.y1 - lead) * house.depth, deepest);
  const u = left - house.width / 2;
  const v = (lead - 0.5) * house.depth;
  const { ux, uy } = house;
  const at = (a: number, b: number): [number, number] => [
    house.x + a * ux - b * uy,
    house.y + a * uy + b * ux,
  ];
  const [x, y] = at(u, v);
  const heights = (
    [
      [u, v],
      [u + wide, v],
      [u, v + deep],
      [u + wide, v + deep],
    ] as const
  ).map(([a, b]) => heightAt(city.terrain, ...at(a, b)));
  if (Math.max(...heights) - Math.min(...heights) > LEVEL) return null;
  const key = `${house.island}:${house.index}:${number}`;
  return { key, house, kind, title: titleFor(kind, seed), x, y, ux, uy, wide, deep, seed };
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
  }: { made?: boolean; only?: (k: ShopKind) => boolean; turn?: number } = {},
): ShopKind | null {
  const weights = SHOP_KINDS.map((k, i) => {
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
