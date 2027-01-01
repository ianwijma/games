/**
 * The gardens behind the houses of the rich island: six ways to lay one out, and what a big plot has besides. The recipes are in parts 13
 * and 14 of docs/crime-or-die/research/57-mansions-and-their-plots.md. `mansions.ts` picks one that suits the house.
 */
import { blob, circle, type Point, smooth } from "./extras";
import type { GardenName, SmallName } from "./mansiondesigns";
import { SMALL } from "./mansiondesigns";
import { cos, type Rng, sin, TAU } from "./num";
import { PATH, SPORT, type SpotName } from "./types";
import type { Yard } from "./yards/yard";

/** The land behind a house, in the directions of its plot: `u` along the street, `v` away from it. */
export interface Garden {
  y: Yard;
  rng: Rng;
  /** The middle of the house, how wide it is, where it ends, and where the plot ends in line with that. */
  u: number;
  wide: number;
  from: number;
  to: number;
  build(name: SmallName, u: number, v: number): void;
}
type Area = [u0: number, u1: number, v0: number, v1: number];

/** Whether all of it lies on the plot, with nothing on it yet. */
function isFree({ y }: Garden, [u0, u1, v0, v1]: Area, edge = 1.5): boolean {
  const [n, m] = [Math.max(1, Math.ceil((u1 - u0) / 5)), Math.max(1, Math.ceil((v1 - v0) / 5))];
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      if (!y.free(u0 + ((u1 - u0) * i) / n, v0 + ((v1 - v0) * j) / m, edge)) return false;
    }
  }
  return true;
}
/** Nothing else comes here any more. */
function claim({ y }: Garden, [u0, u1, v0, v1]: Area) {
  const r = Math.max(1, Math.min(u1 - u0, v1 - v0, 9) / 2);
  const [n, m] = [Math.ceil((u1 - u0) / (r * 1.6)), Math.ceil((v1 - v0) / (r * 1.6))];
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      y.keep(u0 + ((u1 - u0) * i) / n, v0 + ((v1 - v0) * j) / m, r);
    }
  }
}
const around = (u: number, v: number, wide: number, deep: number): Area => [
  u - wide / 2,
  u + wide / 2,
  v - deep / 2,
  v + deep / 2,
];

/** A pool with paving round it and loungers along it. False when there is no room. */
function pool(g: Garden, u: number, v: number, wide: number, deep: number, loungers = 4): boolean {
  const { y } = g;
  const all = around(u, v, wide + 4, deep + 7);
  if (!isFree(g, all)) return false;
  y.ground(around(u, v, wide + 4, deep + 7), PATH.paved);
  y.ground(around(u, v, wide, deep), PATH.water);
  for (let k = 0; k < loungers; k++) {
    const at = u + ((k + 0.5) / loungers - 0.5) * wide;
    y.put("lounger", at, v + deep / 2 + 2, 1);
    if (k % 2 === 0) y.put("parasol", at + wide / loungers / 2, v + deep / 2 + 2.3);
  }
  claim(g, all);
  return true;
}
function terrace(g: Garden, deep: number) {
  const { y, u, wide, from } = g;
  const half = wide * 0.44;
  y.ground([u - half, u + half, from - 0.3, from + deep], PATH.paved);
  for (const s of [-1, 1]) {
    y.put("table", u + s * half * 0.6, from + deep * 0.5);
    y.put("planter", u + s * (half - 1), from + deep - 1);
  }
  y.keep(u, from, 1);
}
function small(g: Garden, name: SmallName, u: number, v: number): boolean {
  const [wide, deep] = SMALL[name];
  const own = around(u, v, wide + 3, deep + 3);
  if (!isFree(g, own)) return false;
  g.y.ground(own, PATH.paved);
  g.build(name, u, v);
  claim(g, own);
  return true;
}
/** Tries a few places beside the middle of the garden. */
function beside(
  g: Garden,
  wide: number,
  deep: number,
  lay: (u: number, v: number) => boolean,
): boolean {
  const { y, u, rng } = g;
  const { e } = y;
  const first = rng.next() < 0.5 ? -1 : 1;
  for (const s of [first, -first]) {
    const edge = s < 0 ? e.u0 : e.u1;
    for (const t of [0.12, 0.3, 0.5, 0.7]) {
      const at = edge - s * (wide / 2 + 5 + Math.abs(edge - u) * t * 0.7);
      for (const v of [0.18, 0.4, 0.62, 0.84]) {
        const deepAt = g.from + deep / 2 + 3 + (g.to - g.from - deep - 6) * v;
        if (deepAt > g.from - 20 && lay(at, deepAt)) return true;
      }
    }
  }
  return false;
}
const palms = (g: Garden, name: SpotName, v: number, half: number, step: number) => {
  for (let a = -half; a <= half + 0.01; a += step) {
    if (g.y.free(g.u + a, v, 1.4)) {
      g.y.put(name, g.u + a, v);
      g.y.keep(g.u + a, v, 1.6);
    }
  }
};

const GARDENS: Record<GardenName, (g: Garden) => void> = {
  /** A long pool along the house, an even lawn, and palms in one row at the end of it. */
  sun(g) {
    const { y, u, wide, from, to } = g;
    terrace(g, 7);
    const long = Math.min(25, wide * 0.48);
    pool(g, u, from + 14, long, 6, 8);
    y.put("hottub", u - long / 2 - 5, from + 11);
    y.keep(u - long / 2 - 5, from + 11, 2);
    small(g, "pool-house", u + long / 2 + 14, from + 13);
    const lawn: Area = [u - wide * 0.55, u + wide * 0.55, from + 22, Math.min(to - 7, from + 42)];
    if (lawn[3] - lawn[2] > 6 && isFree(g, lawn)) {
      y.ground(lawn, PATH.pitch);
      claim(g, lawn);
    }
    palms(g, "palm", to - 5, wide * 0.6, 8);
  },

  /** A round pool with an island in it, two half moons of flowers, a bar, and the owner as a statue. */
  palm(g) {
    const { y, u, wide, from, to } = g;
    terrace(g, 6);
    const r = 7.5;
    const v = from + 8 + r;
    if (isFree(g, around(u, v, r * 2 + 8, r * 2 + 6))) {
      y.out.path(circle(...y.at(u, v), r + 3.4, 28), PATH.paved);
      y.out.path(circle(...y.at(u, v), r, 28), PATH.water);
      y.out.path(circle(...y.at(u, v), 1.9, 14), PATH.sand);
      y.put("palm", u, v);
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * TAU;
        y.put("lounger", u + cos(a) * (r + 2), v + sin(a) * (r + 2), k % 4);
      }
      claim(g, around(u, v, r * 2 + 7, r * 2 + 7));
    } else pool(g, u, from + 12, Math.min(16, wide * 0.4), 7, 4);
    for (const s of [-1, 1]) {
      const at = u + s * 19;
      if (!isFree(g, around(at, v, 12, 12))) continue;
      y.out.path(circle(...y.at(at, v), 5.6, 18), PATH.flowers);
      y.out.path(circle(...y.at(at, v), 2, 12), PATH.paved);
      y.put(s < 0 ? "statue" : "fountain", at, v);
      claim(g, around(at, v, 11, 11));
    }
    if (isFree(g, around(u - wide * 0.3, v + r + 8, 7, 5))) {
      y.put("roofbar", u - wide * 0.3, v + r + 8, 1);
      claim(g, around(u - wide * 0.3, v + r + 8, 8, 6));
    }
    for (let k = 0; k < 16; k++) y.drop("palm", 2.6, [u - wide * 0.75, u + wide * 0.75, from, to]);
  },

  /** Beds of flowers in squares with paths between them, a pond at the end in line with the door, and a temple behind it. */
  straight(g) {
    const { y, u, from, to } = g;
    terrace(g, 6);
    const [bed, long, gap] = [11, 13, 3.2];
    const rows = Math.max(1, Math.min(3, Math.floor((to - from - 34) / (long + gap))));
    let v = from + 9;
    for (let row = 0; row < rows; row++, v += long + gap) {
      for (const a of [-1.5, -0.5, 0.5, 1.5]) {
        // A wider path in the middle, right before the door.
        const at = u + a * (bed + gap) + (a < 0 ? -1 : 1);
        const own = around(at, v + long / 2, bed, long);
        if (!isFree(g, own)) continue;
        y.ground(own, PATH.hedge);
        y.ground(around(at, v + long / 2, bed - 1.6, long - 1.6), PATH.flowers);
        y.ground(around(at, v + long / 2, 1.4, long - 1.6), PATH.paved);
        y.ground(around(at, v + long / 2, bed - 1.6, 1.4), PATH.paved);
        y.put(row === 0 ? "statue" : "planter", at, v + long / 2);
      }
    }
    const beds: Area = [u - 30, u + 30, from + 6, v];
    y.ground([u - 1.8, u + 1.8, from + 5, v], PATH.paved);
    claim(g, [u - 28, u + 28, beds[2], beds[3]]);
    const pond = around(u, v + 9, Math.min(36, g.wide * 0.6), 12);
    if (isFree(g, pond)) {
      y.ground([pond[0] - 1.4, pond[1] + 1.4, pond[2] - 1.4, pond[3] + 1.4], PATH.paved);
      y.ground(pond, PATH.water);
      claim(g, pond);
      y.put("fountain", u, v + 9);
    }
    small(g, "garden-temple", u, Math.min(to - 7, v + 26));
  },

  /** Three steps, each with one use: a lawn, herbs and vines, with a stair in the middle. */
  terraces(g) {
    const { y, u, wide, from, to } = g;
    terrace(g, 5);
    pool(g, u - wide * 0.22, from + 11, 15, 6, 3);
    const [half, deep] = [Math.min(wide * 0.52, 26), 9];
    const kinds = [PATH.pitch, PATH.crops, PATH.vines];
    let v = from + 20;
    kinds.forEach((kind) => {
      const own: Area = [u - half, u + half, v, v + deep];
      if (v + deep < to - 4 && isFree(g, own)) {
        y.ground([own[0] - 1, own[1] + 1, v - 1.2, v], PATH.wall);
        y.ground([own[0], u - 2.4, v, v + deep], kind);
        y.ground([u + 2.4, own[1], v, v + deep], kind);
        y.ground([u - 2, u + 2, v - 1.4, v + deep], PATH.paved);
        claim(g, own);
      }
      v += deep + 2.4;
    });
    if (y.free(u, v + 3, 3)) {
      y.out.path(circle(...y.at(u, v + 3), 3, 14), PATH.paved);
      y.put("fire", u, v + 3);
      y.keep(u, v + 3, 4);
    }
  },

  /** No straight line anywhere: a pond with a path round it, big trees in groups, and an orchard. */
  park(g) {
    const { y, rng, u, wide, from, to } = g;
    terrace(g, 5);
    const room = to - from;
    const at = u + rng.range(-0.2, 0.2) * wide;
    const r = Math.min(13, room * 0.2);
    const v = from + 8 + r * 1.6;
    if (isFree(g, around(at, v, r * 3, r * 2.4))) {
      const shore = blob(0, 0, r, rng).map(([a, b]): Point => y.at(at + a * 1.35, v + b * 0.85));
      const wide_ = blob(0, 0, r, rng).map(([a, b]): Point => y.at(at + a * 1.7, v + b * 1.25));
      y.out.path(smooth(wide_, true, 1), PATH.clearing);
      y.out.path(shore, PATH.water);
      y.put("bench", at, v + r * 1.35, 1);
      claim(g, around(at, v, r * 2.8, r * 2.2));
    } else pool(g, u, from + 11, Math.min(16, wide * 0.36), 6);
    beside(g, 26, 20, (a, b) => {
      const own = around(a, b, 24, 18);
      if (!isFree(g, own)) return false;
      y.ground(own, PATH.orchard);
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 4; j++) y.put("fruittree", a - 9.6 + i * 4.8, b - 6.6 + j * 4.4);
      }
      claim(g, own);
      return true;
    });
    for (let k = 0; k < 7; k++) {
      const [a, b] = [rng.range(y.e.u0 + 8, y.e.u1 - 8), rng.range(from + 12, to - 6)];
      const group = 3 + 2 * rng.int(2);
      for (let i = 0; i < group; i++) y.drop("tree", 3, [a - 9, a + 9, b - 7, b + 7]);
    }
  },

  /** A strip of water in line with the living room, gravel beside it, one hedge, three trees. Nothing else. */
  still(g) {
    const { y, u, wide, from, to } = g;
    terrace(g, 5);
    const long = Math.min(40, to - from - 16);
    const v = from + 8 + long / 2;
    const own = around(u, v, 18, long);
    if (long < 14 || !isFree(g, own)) {
      pool(g, u, from + 11, Math.min(18, wide * 0.36), 5, 2);
      return;
    }
    y.ground([u - 2.5, u + 2.5, v - long / 2, v + long / 2], PATH.water);
    y.ground([u + 3.4, u + 9, v - long / 2, v + long / 2], PATH.paved);
    y.ground([u - 4.6, u - 3.4, v - long / 2, v + long / 2], PATH.hedge);
    for (const t of [-0.3, 0, 0.3]) y.put("tree", u + 6.2, v + long * t);
    y.put("bench", u + 6.2, v + long / 2 - 2, 3);
    y.put("statue", u, v + long / 2 + 3, 1);
    claim(g, own);
    pool(g, u - wide * 0.34, from + 11, 14, 5, 3);
  },
};

export function layGarden(name: GardenName, g: Garden) {
  GARDENS[name](g);
}

/** What a big plot has besides, each only where there is room, the first of the list first. `points`: how much it may be together. */
export function layExtras(g: Garden, points: number, isFormal: boolean) {
  const { y, rng } = g;
  const court = (wide: number, deep: number, lay: (u: number, v: number) => void) => () =>
    beside(g, wide, deep, (u, v) => {
      const own = around(u, v, wide, deep);
      if (!isFree(g, own)) return false;
      lay(u, v);
      claim(g, own);
      return true;
    });
  const house = (name: SmallName) => () => {
    const [wide, deep] = SMALL[name];
    return beside(g, wide, deep, (u, v) => small(g, name, u, v));
  };
  const list: [cost: number, lay: () => boolean][] = [
    [2, house("guest-house")],
    [
      2,
      court(17, 33, (u, v) => {
        y.ground(around(u, v, 16, 32), PATH.court);
        y.out.field(...y.at(u, v), -y.uy, y.ux, 24, 11, SPORT.tennis);
      }),
    ],
    [
      1,
      // A putting green, for who does not want to walk to the golf course next door.
      court(18, 18, (u, v) => {
        y.out.path(
          blob(...y.at(u, v), 8.5, rng).map((p): Point => p),
          PATH.pitch,
        );
        y.out.path(circle(...y.at(u + 3, v - 2), 2, 10), PATH.sand);
      }),
    ],
    [
      3,
      court(19, 19, (u, v) => {
        y.out.path(circle(...y.at(u, v), 9.4, 24), PATH.lot);
        y.put("helipad", u, v);
        if (rng.next() < 0.6) y.put("heli", u, v, rng.int(4));
      }),
    ],
    // Not in every garden, or it is nothing special any more.
    [1, () => rng.next() < 0.3 && house("plant-house")()],
    [2, house(isFormal ? "stables" : "car-gallery")],
    [2, court(26, 26, (u, v) => maze(g, u, v, 25))],
  ];
  // A tenth of the garden or more for a stable, or the smallest things would never have a chance.
  for (let k = list.length - 1; k > 0; k--) {
    const j = rng.int(k + 1);
    [list[k], list[j]] = [list[j] as (typeof list)[0], list[k] as (typeof list)[0]];
  }
  let left = points;
  for (const [cost, lay] of list) if (cost <= left && lay()) left -= cost;
}

/** Hedges in rings, each with a gap somewhere else, and a statue in the middle to find. */
function maze({ y, rng }: Garden, u: number, v: number, wide: number) {
  y.ground(around(u, v, wide, wide), PATH.paved);
  for (let half = wide / 2 - 0.8, k = 0; half > 2.4; half -= 3, k++) {
    const gap = rng.range(-0.55, 0.55) * half;
    const open = k === 0 ? 2 : rng.int(4);
    for (let side = 0; side < 4; side++) {
      const at = (a: number): Point => {
        const out = side < 2 ? half : -half;
        return side % 2 === 0 ? y.at(u + a, v + out) : y.at(u + out, v + a);
      };
      const wall = (a: number, b: number) => {
        if (b - a > 0.8) y.out.stroke([at(a), at(b)], false, 0.6, PATH.hedge);
      };
      if (side !== open) wall(-half, half);
      else {
        wall(-half, gap - 1.2);
        wall(gap + 1.2, half);
      }
    }
  }
  y.put("statue", u, v);
}
