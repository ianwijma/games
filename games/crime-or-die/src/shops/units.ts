/**
 * Which shop is open in a building, and where in it. Works from the seed and the numbers of the building
 * alone, so nothing has to be stored and everybody finds the same shop behind the same door.
 */
import {
  type City,
  DESIGNS,
  type House,
  hash,
  hashText,
  heightAt,
  Rng,
  ZONES,
  type ZoneName,
} from "../map/index";
import { SHOP_KINDS, type ShopKind } from "./kinds";

/** One shop: a rectangle in a building with its front on the street. */
export interface Unit {
  /** The same on every device: island and building. */
  key: string;
  house: House;
  kind: ShopKind;
  /** The left end of the front, seen from the street. `ux, uy` runs along it, inwards is (-uy, ux). */
  x: number;
  y: number;
  ux: number;
  uy: number;
  wide: number;
  deep: number;
  seed: number;
}

/** How many of the buildings with shop windows have one that is open. */
const OPEN = 0.62;
/** From this wish on a kind and a building belong together, so it is always open. */
const MADE_FOR = 4;
/** The front may not climb more than this, or the floor would stick out of the hill. */
const LEVEL = 0.6;

/** The open shop of a building, if it has one. */
export function unitOf(city: City, house: House): Unit | null {
  const island = city.islands[house.island];
  if (!island) return null;
  const design = DESIGNS[island.buildingKind[house.index] as number];
  if (!design) return null;
  const zone = ZONES[island.buildingZone[house.index] as number] as ZoneName;
  const seed = hash(hashText(city.code), house.island, house.index, 301);
  const rng = new Rng(seed, 1);
  const fronts = design.parts.filter(
    (p) => p.shop && p.z0 === 0 && !p.low && (!p.from || house.height >= p.from),
  );
  if (fronts.length === 0) return null;
  const wished = SHOP_KINDS.some((k) => (k.fits?.[design.name] ?? 0) >= MADE_FOR);
  const open = rng.next() < OPEN || wished || design.name === "store";
  const part = fronts[rng.int(fronts.length)] as (typeof fronts)[number];
  if (!open) return null;

  const [room, depth] = [(part.x1 - part.x0) * house.width, (part.y1 - part.y0) * house.depth];
  const kind = pickKind(design.name, zone, room, depth, rng);
  if (!kind) return null;
  // What a kind does not need of a building stays dark: stairs, storage, the shop next door.
  const most = Math.min(room, kind.wide[1]);
  const least = Math.min(most, Math.max(kind.wide[0], kind.wide[0] * 0.6 + kind.wide[1] * 0.4));
  let wide = rng.range(least, most);
  if (room - wide < 3) wide = room;
  const deepest = rng.range(Math.max(kind.deep[0], kind.deep[1] * 0.75), kind.deep[1]);
  const left = part.x0 * house.width + (room - wide) * rng.next();
  // An entrance or a sign can stand a bit before the front. Then the door is in that, not behind it.
  const lead = design.parts
    .filter((p) => p.z0 === 0 && !p.low && p.y1 >= part.y0 && p.y0 > part.y0 - 0.12)
    .filter((p) => p.x0 * house.width < left + wide && p.x1 * house.width > left)
    .reduce((least, p) => Math.min(least, p.y0), part.y0);
  const deep = Math.min(depth + (part.y0 - lead) * house.depth, deepest);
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
  return { key: `${house.island}:${house.index}`, house, kind, x, y, ux, uy, wide, deep, seed };
}

function pickKind(
  design: string,
  zone: ZoneName,
  room: number,
  depth: number,
  rng: Rng,
): ShopKind | null {
  const weights = SHOP_KINDS.map((k) => {
    const wish = k.fits?.[design];
    if (k.only && !wish) return 0;
    if (room < k.wide[0] || depth < k.deep[0]) return 0;
    const own = k.zones[zone] ?? 0;
    // A building made for something has it in every zone.
    return (wish && wish >= MADE_FOR ? Math.max(own, 1) * 4 : own) * (wish ?? 1);
  });
  // A furniture store sells furniture, and nothing else moves in.
  const made = SHOP_KINDS.map((k) => (k.fits?.[design] ?? 0) >= MADE_FOR);
  if (weights.some((w, i) => made[i] && w > 0)) {
    for (let i = 0; i < weights.length; i++) if (!made[i]) weights[i] = 0;
  }
  let roll = rng.next() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i] as number;
    if (roll < 0) return SHOP_KINDS[i] as ShopKind;
  }
  return null;
}
