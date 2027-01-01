/**
 * Shopping malls: a building that takes a whole block, or the middle of a big one. Downtown they are big
 * and high, outside it mostly one floor with a car park, or the bottom of a block of flats. What is inside
 * is in `shops/mall.ts`.
 */
import type { Raise } from "./airport";
import type { Extras } from "./extras";
import { Plot } from "./landmarks/plot";
import type { Rng } from "./num";
import type { Poly } from "./poly";
import type { ZoneName } from "./settings";
import { PARKING, PATH } from "./types";

export type MallStyle = "mall-grand" | "mall-low" | "mall-flats";
/** Metres from one floor of a mall to the next. */
export const MALL_FLOOR = 5;
/** The floors with shops under the flats. The design has this height too. */
export const FLATS_LEVELS = 3;

/** Something that takes a whole block: a mall, a school, a hospital. */
export interface Wish<S> {
  zone: ZoneName;
  style: S;
  /** On the main island, and on every other one. */
  count: readonly [number, number];
  levels: readonly [number, number];
}
const WISHES: Wish<MallStyle>[] = [
  { zone: "downtown", style: "mall-grand", count: [2, 1], levels: [4, 6] },
  { zone: "rich-side", style: "mall-grand", count: [1, 1], levels: [2, 3] },
  { zone: "leisure-coast", style: "mall-grand", count: [1, 0], levels: [2, 3] },
  { zone: "suburbs", style: "mall-low", count: [2, 1], levels: [1, 1] },
  { zone: "poor-side", style: "mall-low", count: [1, 1], levels: [1, 1] },
  { zone: "poor-side", style: "mall-flats", count: [1, 1], levels: [3, 3] },
  { zone: "suburbs", style: "mall-flats", count: [1, 0], levels: [3, 3] },
];
/** Metres wide and deep: at least, and at most. */
const SIZE: Record<MallStyle, readonly [number, number, number, number]> = {
  "mall-grand": [66, 44, 140, 78],
  "mall-low": [58, 38, 150, 84],
  "mall-flats": [54, 38, 78, 50],
};

/** The most cars in front of a mall. */
const MOST_CARS = 120;

export interface MallPlan {
  style: MallStyle;
  levels: number;
}

type Block = { block: number; zone: ZoneName; x: number; y: number };
/** Which blocks become a mall. */
export const chooseMalls = (
  blocks: readonly Block[],
  main: boolean,
  share: number,
  rng: Rng,
  fits: (block: number, style: MallStyle) => boolean,
): Map<number, MallPlan> => choosePlots(WISHES, blocks, main, share, rng, fits);

/** Shares out what takes a whole block. `fits`: whether there is room for this style on it. */
export function choosePlots<S>(
  wishes: readonly Wish<S>[],
  blocks: readonly Block[],
  main: boolean,
  share: number,
  rng: Rng,
  fits: (block: number, style: S) => boolean,
): Map<number, { style: S; levels: number }> {
  const out = new Map<number, { style: S; levels: number }>();
  const chosen: { x: number; y: number }[] = [];
  for (const wish of wishes) {
    const want = wish.count[main ? 0 : 1] * share;
    let left = Math.floor(want) + (rng.next() < want % 1 ? 1 : 0);
    const list = blocks.filter((b) => b.zone === wish.zone);
    for (let tries = 0; tries < 40 && left > 0 && list.length > 0; tries++) {
      const [b] = list.splice(rng.int(list.length), 1);
      if (!b || out.has(b.block)) continue;
      // Not two of them round the corner from each other.
      const near = (c: { x: number; y: number }) => {
        const [dx, dy] = [c.x - b.x, c.y - b.y];
        return dx * dx + dy * dy < 420 * 420;
      };
      if (chosen.some(near)) continue;
      if (!fits(b.block, wish.style)) continue;
      const levels = wish.levels[0] + rng.int(wish.levels[1] - wish.levels[0] + 1);
      out.set(b.block, { style: wish.style, levels });
      chosen.push(b);
      left--;
    }
  }
  return out;
}

/** How big it becomes here, and where its middle lies on the plot. Null when there is no room. */
function sizeOn(p: Plot, style: MallStyle): { w: number; d: number; b: number } | null {
  const [w0, d0, w1, d1] = SIZE[style];
  // Somebody has to be able to walk round it.
  const [long, deep] = [p.half * 2 - 12, p.side * 2 - 12];
  if (long < w0 || deep < d0) return null;
  const w = Math.min(long, w1);
  if (style !== "mall-low") return { w, d: Math.min(deep, d1), b: 0 };
  // With the cars in front, when there is room for them.
  const front = deep - d0 > 18 ? Math.min(34, deep - d0) : 0;
  const d = Math.min(deep - front, d1);
  return { w, d, b: p.side - 6 - d / 2 };
}

/** Where the building would come: its middle, the way its front runs, and how wide and deep it is. */
export function mallSize(
  land: Poly,
  rng: Rng,
  style: MallStyle,
): [x: number, y: number, ux: number, uy: number, wide: number, deep: number] | null {
  // Only measured: nothing is put down.
  const p = new Plot(null as unknown as Extras, land, () => {}, rng);
  const size = sizeOn(p, style);
  if (!size) return null;
  return [...p.at(0, size.b), p.box.ux, p.box.uy, size.w, size.d];
}

export function layMall(out: Extras, land: Poly, raise: Raise, rng: Rng, plan: MallPlan) {
  const p = new Plot(out, land, raise, rng);
  const size = sizeOn(p, plan.style);
  if (!size) return;
  const { w, d, b } = size;
  p.floor(PATH.paved);
  const flats = plan.style === "mall-flats" ? 4 + rng.int(9) : 0;
  p.build(plan.style, 0, b, w, d, plan.levels * MALL_FLOOR + flats * 3.5);
  const front = b - d / 2;
  /** Free ways to the doors, where nothing stands. */
  for (const a of w > 85 ? [-0.2 * w, 0.2 * w] : [0]) p.keep(a, front - 6, 8, 12);
  p.keep(0, b + d / 2 + 4, 8, 8);
  for (const s of [-1, 1]) p.keep(s * (w / 2 + 4), b, 8, 8);
  /** Grass with trees, where there would be more cars than the mall needs. */
  const lawn = (a0: number, a1: number, b0: number, b1: number) => {
    if (a1 - a0 < 8 || b1 - b0 < 8) return;
    p.rect(a0, a1, b0, b1, PATH.clearing, 3);
    for (let a = a0 + 5; a < a1 - 3; a += 9) {
      for (let c = b0 + 5; c < b1 - 3; c += 9) {
        const [x, y] = [a + rng.range(-2, 2), c + rng.range(-2, 2)];
        p.put(rng.next() < 0.75 ? "tree" : "bush", x, y);
      }
    }
  };
  if (plan.style === "mall-low" && front + p.side > 30) {
    // Two places for every 100 square metres, and never a field without an end.
    const places = Math.min(MOST_CARS, Math.max(16, (w * d) / 50));
    const [b0, b1] = [-p.side + 5, front - 7];
    const rows = Math.max(1, Math.floor((b1 - b0) / PARKING.row)) * 2;
    const reach = Math.min(p.half - 7, ((places / rows) * PARKING.wide) / 2 + 1);
    p.cars(-reach, reach, b0, b1, 0.6);
    for (const s of [-1, 1]) {
      const [a0, a1] = [reach + 5, p.half - 6];
      lawn(s > 0 ? a0 : -a1, s > 0 ? a1 : -a0, b0, b1);
    }
  } else if (front + p.side > 16) {
    const mid = (front - p.side) / 2;
    p.put("fountain", 0, mid, 0, 0, 4);
    for (const s of [-1, 1]) {
      for (const k of [0.16, 0.36, 0.44]) p.put(k > 0.4 ? "tree" : "bench", s * k * w, mid);
    }
  }
  // At the ends of a long block: a strip of cars at one of them, and a small park at the other.
  for (const s of [-1, 1]) {
    const [a0, a1] = [w / 2 + 10, p.half - 5];
    if (a1 - a0 < 14) continue;
    const cars = plan.style !== "mall-low" && s > 0 ? Math.min(a1 - a0, 24) : 0;
    if (cars > 0) p.cars(a0, a0 + cars, b - d / 2, b + d / 2, 0.5);
    const from = cars > 0 ? a0 + cars + 4 : a0;
    lawn(s > 0 ? from : -a1, s > 0 ? a1 : -from, b - d / 2, b + d / 2);
  }
  p.edge(0.6);
}
