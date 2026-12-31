/**
 * What tells you from above that people live and shop here: terraces and goods on the pavement in
 * front of the shops, and bars, pools, gardens and machines on the roofs.
 */
import type { Design, Part } from "./designparts";
import { DESIGNS } from "./designs";
import type { Extras, Point } from "./extras";
import type { Rng } from "./num";
import { ZONES, type ZoneName } from "./settings";
import { SPOT, type SpotName } from "./types";

/** One building, as in `Built.buildings`. */
export interface House {
  x: number;
  y: number;
  ux: number;
  uy: number;
  width: number;
  depth: number;
  height: number;
  /** Which sides are on a street too: 1 the left one, 2 the right one. */
  corner: number;
  zone: number;
  design: number;
}

/** Of how many buildings with shops the front has a cloth awning. Never in industry: nobody strolls there. */
const AWNINGS: Partial<Record<ZoneName, number>> = {
  downtown: 0.3,
  waterfront: 0.6,
  "rich-side": 0.6,
  "poor-side": 0.65,
  suburbs: 0.5,
  "leisure-coast": 0.75,
  parks: 1,
};
/** They have a front of their own: a canopy, a big sign, or just a wall with a door. */
const PLAIN = new Set([
  "casino",
  "gas-station",
  "drive-through",
  "supermarket",
  "big-box",
  "warehouse-club",
  "furniture-store",
  "strip-mall",
  "grand-hotel",
  "capsule-hotel",
  "landmark-tower",
  "department-store",
  "theatre",
  "cinema",
  "warehouse",
]);
export function hasAwning(design: string, zone: ZoneName, dice: number): boolean {
  return !PLAIN.has(design) && (dice * 41.7) % 1 < (AWNINGS[zone] ?? 0);
}

/** The width of one shop, in metres. The awnings use it too. */
export const SHOP = 9;

type Front = "cafe" | "fruit" | "clothes" | "ice" | "bar" | "plain";
/** Which shops you find where, compared with each other. */
const STREET: Partial<Record<ZoneName, Partial<Record<Front, number>>>> = {
  downtown: { cafe: 34, clothes: 14, bar: 22, plain: 30 },
  waterfront: { cafe: 38, fruit: 14, bar: 26, plain: 22 },
  "rich-side": { cafe: 44, clothes: 24, ice: 8, plain: 24 },
  "poor-side": { cafe: 12, fruit: 30, clothes: 12, bar: 18, plain: 28 },
  suburbs: { cafe: 24, fruit: 12, ice: 14, plain: 50 },
  "leisure-coast": { cafe: 46, ice: 16, bar: 22, clothes: 8, plain: 8 },
};

function pick<K extends string>(weights: Partial<Record<K, number>>, rng: Rng): K {
  const all = Object.entries(weights) as [K, number][];
  let roll = rng.next() * all.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of all) {
    roll -= w;
    if (roll < 0) return k;
  }
  return (all[all.length - 1] as [K, number])[0];
}

/** A spot in the building's own directions: metres from its middle, `v` away from the street. */
const place = (h: House, u: number, v: number): Point => [
  h.x + u * h.ux - v * h.uy,
  h.y + u * h.uy + v * h.ux,
];

/**
 * Puts things in front of the shops. `room` is how wide the pavement is, `busy` 0 to 1 or more.
 * `free` tells whether a spot is on the pavement and not in the house next door.
 */
export function dressShops(
  out: Extras,
  h: House,
  room: number,
  busy: number,
  free: (x: number, y: number) => boolean,
  rng: Rng,
) {
  const design = DESIGNS[h.design] as Design;
  const kinds = STREET[ZONES[h.zone] as ZoneName];
  if (!kinds || busy <= 0 || design.name === "casino") return;
  const deep = Math.min(4.4, room - 2.1);
  const sides: { from: Point; along: Point; out: Point; long: number }[] = [];
  const side = (
    u0: number,
    v0: number,
    du: number,
    dv: number,
    ou: number,
    ov: number,
    long: number,
  ) => sides.push({ from: [u0, v0], along: [du, dv], out: [ou, ov], long });
  for (const part of design.parts) {
    if (!part.shop) continue;
    const [left, right] = [(part.x0 - 0.5) * h.width, (part.x1 - 0.5) * h.width];
    const [front, rear] = [(part.y0 - 0.5) * h.depth, (part.y1 - 0.5) * h.depth];
    side(left, front, 1, 0, 0, -1, right - left);
    if (h.corner & 1 && part.x0 < 0.02) side(left, front, 0, 1, -1, 0, rear - front);
    if (h.corner & 2 && part.x1 > 0.98) side(right, front, 0, 1, 1, 0, rear - front);
  }
  for (const s of sides) {
    // The dice of a side are thrown per shop, also when nothing comes of it.
    for (let k = 0; k * SHOP + SHOP * 0.6 < s.long; k++) {
      const kind = pick(kinds, rng);
      const open = rng.next() < 0.55 * busy;
      const [t0, t1] = [k * SHOP + 0.9, Math.min(s.long, (k + 1) * SHOP) - 0.9];
      /** `t` along the front, `d` metres out from it. `way` 0 looks along the front, 1 at the street. */
      const put = (name: SpotName, t: number, d: number, way = 0) => {
        const u = s.from[0] + s.along[0] * t + s.out[0] * d;
        const v = s.from[1] + s.along[1] * t + s.out[1] * d;
        const [du, dv] = way === 0 ? s.along : s.out;
        const dx = du * h.ux - dv * h.uy;
        const dy = du * h.uy + dv * h.ux;
        const [x, y] = place(h, u, v);
        if (free(x, y)) out.spot(SPOT[name], x, y, dx, dy);
      };
      if (kind === "bar") put("sign", rng.range(t0, t1), 0, 1);
      if (!open || deep < 0.7) continue;
      if (kind === "cafe" || kind === "bar") {
        // Tables in one or two rows, planters at both ends, parasols over some of them.
        const rows = deep > 3.4 ? 2 : 1;
        const shade = rng.next() < 0.6;
        for (let r = 0; r < rows; r++) {
          for (let t = t0 + 1.1; t < t1 - 0.6; t += 2.5) {
            if (rng.next() < 0.14) continue;
            const d = 1.1 + r * 2.3;
            put("terrace", t, d);
            if (shade && rng.next() < 0.75) put("parasol", t, d);
          }
        }
        put("planter", t0 - 0.3, 1.1);
        put("planter", t1 + 0.3, 1.1);
      } else if (kind === "fruit") {
        for (let t = t0 + 0.8; t < t1 - 0.4; t += 2.3) if (rng.next() < 0.8) put("fruit", t, 0.75);
        if (rng.next() < 0.5) put("crate", t1, 0.9);
      } else if (kind === "clothes") {
        for (let t = t0 + 0.8; t < t1 - 0.4; t += 2.6) if (rng.next() < 0.6) put("rack", t, 0.8);
      } else if (kind === "ice") {
        put("icecream", (t0 + t1) / 2, 1.3);
        put("bench", t0 + 1, 0.6);
        put("bench", t1 - 1, 0.6);
      } else if (rng.next() < 0.35) put("planter", t0, 0.8);
    }
  }
}

type Roof = "bar" | "pool" | "garden" | "yard";
const ROOFS: Partial<Record<ZoneName, Partial<Record<Roof, number>>>> = {
  downtown: { bar: 48, pool: 12, garden: 26, yard: 14 },
  waterfront: { bar: 50, garden: 24, yard: 26 },
  "rich-side": { bar: 18, pool: 34, garden: 40, yard: 8 },
  "poor-side": { bar: 10, garden: 14, yard: 76 },
  "leisure-coast": { bar: 44, pool: 44, garden: 12 },
};

/** How high the top of a part of a building is. */
export const topOf = (part: Part, height: number): number =>
  Math.min(part.z1 * height, part.cap ?? Number.POSITIVE_INFINITY) + (part.up ?? 0);

/** `share`: how many roofs with room for it have a terrace, 0 to 1. `things`: machines on the rest. */
export function dressRoof(out: Extras, h: House, share: number, things: number, rng: Rng) {
  const design = DESIGNS[h.design] as Design;
  const zone = ZONES[h.zone] as ZoneName;
  const put = (name: SpotName, u: number, v: number, floor: number, turned = rng.next() < 0.5) => {
    const [dx, dy] = turned ? [-h.uy, h.ux] : [h.ux, h.uy];
    out.spot(SPOT[name], ...place(h, u, v), dx, dy, floor);
  };
  const deck = design.deck;
  const kinds = ROOFS[zone];
  let used = -1;
  if (deck && kinds && rng.next() < share) {
    const part = design.parts[deck.part] as Part;
    const [u0, u1] = [(deck.x0 - 0.5) * h.width + 1.4, (deck.x1 - 0.5) * h.width - 1.4];
    const [v0, v1] = [(deck.y0 - 0.5) * h.depth + 1.4, (deck.y1 - 0.5) * h.depth - 1.4];
    if (u1 - u0 > 5 && v1 - v0 > 2.6 && (!part.from || h.height >= part.from)) {
      used = deck.part;
      terrace(pick(kinds, rng), [u0, u1, v0, v1], topOf(part, h.height), put, rng);
    }
  }
  if (things <= 0) return;
  // Machines on the highest flat part.
  let best = -1;
  let top = 0;
  design.parts.forEach((p, i) => {
    if (p.ridge || p.skin || (p.from && h.height < p.from) || i === used) return;
    const z = topOf(p, h.height);
    if (z > top) {
      top = z;
      best = i;
    }
  });
  if (best < 0) return;
  const p = design.parts[best] as Part;
  const [u0, u1] = [(p.x0 - 0.5) * h.width + 2.4, (p.x1 - 0.5) * h.width - 2.4];
  const [v0, v1] = [(p.y0 - 0.5) * h.depth + 2.4, (p.y1 - 0.5) * h.depth - 2.4];
  if (u1 - u0 < 4 || v1 - v0 < 4) return;
  /** Not on what the design itself has on its roof. */
  const clear = (u: number, v: number, r: number) =>
    !design.parts.some((q, i) => {
      if (i === best || topOf(q, h.height) <= top + 0.1) return false;
      const [a0, a1] = [(q.x0 - 0.5) * h.width - r, (q.x1 - 0.5) * h.width + r];
      const [b0, b1] = [(q.y0 - 0.5) * h.depth - r, (q.y1 - 0.5) * h.depth + r];
      return u > a0 && u < a1 && v > b0 && v < b1;
    });
  const drop = (name: SpotName, r: number): boolean => {
    for (let k = 0; k < 4; k++) {
      const [u, v] = [rng.range(u0, u1), rng.range(v0, v1)];
      if (!clear(u, v, r)) continue;
      put(name, u, v, top);
      return true;
    }
    return false;
  };
  const big = Math.min(u1 - u0, v1 - v0);
  const chance = (odds: number) => rng.next() < odds * things;
  if (zone === "downtown" && top > 60 && big > 15 && chance(0.2) && clear(0, 0, 8)) {
    put("helipad", 0, 0, top);
    return;
  }
  if (zone === "industry" || zone === "suburbs") {
    if (chance(0.3)) for (let k = 0; k < big / 6; k++) drop("solar", 3);
  }
  if ((zone === "downtown" || zone === "poor-side" || zone === "waterfront") && chance(0.24)) {
    drop("watertower", 3);
  }
  if ((zone === "downtown" || zone === "leisure-coast" || zone === "poor-side") && chance(0.12)) {
    // Along the street side, so you can read it from below.
    out.spot(SPOT.billboard, ...place(h, (u0 + u1) / 2, v0 - 1), -h.ux, -h.uy, top);
  }
  for (let k = rng.int(4); k > 0; k--) if (chance(0.7)) drop("aircon", 2);
  if (chance(0.25)) drop("dish", 1.4);
}

type Put = (name: SpotName, u: number, v: number, floor: number, turned?: boolean) => void;

function terrace(
  kind: Roof,
  [u0, u1, v0, v1]: [number, number, number, number],
  floor: number,
  put: Put,
  rng: Rng,
) {
  const [wide, deep] = [u1 - u0, v1 - v0];
  const [mu, mv] = [(u0 + u1) / 2, (v0 + v1) / 2];
  /** Planters round the edge make it a place. */
  const edge = (every: number) => {
    for (let u = u0; u <= u1; u += every) put("planter", u, v0 - 0.4, floor);
    for (let v = v0 + every; v <= v1; v += every) {
      put("planter", u0 - 0.4, v, floor);
      put("planter", u1 + 0.4, v, floor);
    }
  };
  const tables = (from: number, to: number, shade: number) => {
    for (let u = from + 1.2; u < to - 0.8; u += 3.3) {
      for (let v = v0 + 1.2; v < v1 - 0.6; v += 3.3) {
        if (rng.next() < 0.22) continue;
        put("terrace", u, v, floor);
        if (rng.next() < shade) put("parasol", u, v, floor);
      }
    }
  };
  if (kind === "bar") {
    edge(3.6);
    const barAt = rng.next() < 0.5 ? u0 + 4 : u1 - 4;
    put("roofbar", barAt, deep > 6 ? mv : v0 + 1.6, floor, false);
    if (wide > 14) tables(barAt < mu ? u0 + 8 : u0, barAt < mu ? u1 : u1 - 8, 0.45);
  } else if (kind === "pool") {
    if (wide < 15 || deep < 7) return tables(u0, u1, 0.7);
    put("poolroof", mu, mv, floor, false);
    for (let u = u0 + 1; u < u1; u += 2.2) {
      for (const v of [v0 + 0.8, v1 - 0.8]) {
        if (rng.next() < 0.6) put("lounger", u, v, floor, true);
        if (rng.next() < 0.22) put("parasol", u + 1, v, floor);
      }
    }
    if (rng.next() < 0.5) put("hottub", u0 + 1.6, mv, floor);
    if (rng.next() < 0.5) put("roofbar", u1 - 3, mv, floor, true);
  } else if (kind === "garden") {
    edge(2.6);
    for (let k = 0; k < (wide * deep) / 22; k++) {
      const name = (["bush", "bush", "planter", "tree"] as const)[rng.int(4)] as SpotName;
      put(name, rng.range(u0 + 1, u1 - 1), rng.range(v0 + 1, v1 - 1), floor);
    }
    put("bench", mu, mv, floor);
    if (rng.next() < 0.5) put("table", mu + 3, mv, floor);
  } else {
    // A roof where the neighbours hang their washing and light the barbecue.
    put("clothesline", u0 + 2.4, mv, floor, false);
    if (rng.next() < 0.6) put("table", mu, mv, floor);
    if (rng.next() < 0.5) put("lounger", mu + 2.6, mv, floor);
    if (rng.next() < 0.4) put("crate", u1 - 1, v1 - 1, floor);
    if (rng.next() < 0.3) put("parasol", mu, mv, floor);
  }
}
