/**
 * The plan of the jungle: its coast, its river, and where the forest is so dense that you hardly get through. All that is too big for one
 * square. What grows in a square is in `planting.ts`, and both together are the maker in `jungle.ts`.
 *
 * All places count from the middle of the land. Nothing here uses the sine of the browser: see `map/num.ts`.
 */
import type { Land, LandPlan, Soil } from "../land";
import { atan2, clamp, cos, hash, noise, sin, TAU, unit } from "../num";

export interface JunglePlan extends LandPlan {
  /** Metres from the middle to the water line, all round in equal turns. */
  readonly edge: Float64Array;
  /** The river, from where it begins to the sea: x, y and half its width at every point. */
  readonly river: Float64Array;
}

/** Points of the water line, and metres between two points of the river. */
export const POINTS = 240;
const STEP = 8;
/** So many metres out it is shallow, and so many in from the water it is beach: the least and the most. */
export const SHALLOW = 90;
const BEACH = [11, 27] as const;
/** Wet ground beside the river, in metres, and how far the thick green walls go that stand along it. */
export const BANK = 2.6;
const WALLS = 15;
/** How big the patches of dense forest are, and from which height of that noise it is dense. */
const [PATCHES, DENSE] = [92, 0.14];

/** A number for a thing of this land, from 0 to 1. Each use has a channel of its own. */
export const dieOf = (seed: number, channel: number, i: number, j: number): number =>
  unit(hash(seed, channel, i, j));

/** The water line there, and how wide the beach is. `turn`: how far round, from 0 to 1. */
function edgeAt(edge: Float64Array, turn: number): number {
  const at = (((turn % 1) + 1) % 1) * POINTS;
  const k = Math.min(POINTS - 1, Math.floor(at));
  const [a, b] = [edge[k] as number, edge[(k + 1) % POINTS] as number];
  return a + (b - a) * (at - k);
}
export function beachAt(seed: number, turn: number): number {
  const a = turn * TAU;
  const wave = noise(seed, 11, cos(a) * 7, sin(a) * 7, 1) * 0.5 + 0.5;
  return BEACH[0] + (BEACH[1] - BEACH[0]) * wave;
}

export function planOf({ seed }: Land, size: number): JunglePlan {
  const die = (k: number) => dieOf(seed, 1, k, 0);
  const edge = new Float64Array(POINTS);
  const shore = new Float64Array(POINTS * 2);
  for (let k = 0; k < POINTS; k++) {
    const a = (k / POINTS) * TAU;
    const bend = (times: number, n: number) => sin(times * a + die(n) * TAU);
    const r = size * (1 + 0.11 * bend(2, 1) + 0.07 * bend(3, 2) + 0.03 * bend(7, 3));
    edge[k] = r + size * 0.012 * bend(17, 4);
    [shore[k * 2], shore[k * 2 + 1]] = [cos(a) * (edge[k] as number), sin(a) * (edge[k] as number)];
  }
  // From one side of the land to the other, in bends. It gets wider on its way.
  const from = die(5);
  const to = from + 0.5 + (die(6) - 0.5) * 0.14;
  const [ax, ay] = [cos(from * TAU) * size * 0.62, sin(from * TAU) * size * 0.62];
  const end = edgeAt(edge, to) + 24;
  const [bx, by] = [cos(to * TAU) * end, sin(to * TAU) * end];
  const [ex, ey] = [bx - ax, by - ay];
  const long = Math.sqrt(ex * ex + ey * ey);
  const many = Math.ceil(long / STEP);
  const river = new Float64Array((many + 1) * 3);
  for (let k = 0; k <= many; k++) {
    const t = k / many;
    // Straight where it begins and at the sea, or its mouth would lie askew on the beach.
    const calm = sin(Math.min(1, t * 1.1) * (TAU / 2));
    const off = calm * (size * 0.13 * sin(t * TAU * 1.55 + die(7) * TAU) + 9 * sin(t * TAU * 5.3));
    const spring = Math.max(0, 1 - t * 14);
    river.set(
      [
        ax + ex * t - (ey / long) * off,
        ay + ey * t + (ex / long) * off,
        4.5 + 8.5 * t + spring * 5,
      ],
      k * 3,
    );
  }
  const flat = { x: 0, y: 0, cell: 1, wide: 0, high: 0, up: new Float32Array(0) };
  return { edge, river, shores: [shore], hills: flat };
}

/** The pieces of the river that can be this close to a square, by where each begins in `river`. Who plants asks thousands of times. */
export type Reach = readonly number[];
export function riverBy(
  { river }: JunglePlan,
  [x0, y0, x1, y1]: readonly [number, number, number, number],
  more: number,
): Reach {
  const out: number[] = [];
  for (let k = 0; k + 3 < river.length; k += 3) {
    const at = (n: number) => river[k + n] as number;
    const room = more + Math.max(at(2), at(5));
    if (Math.max(at(0), at(3)) < x0 - room || Math.min(at(0), at(3)) > x1 + room) continue;
    if (Math.max(at(1), at(4)) < y0 - room || Math.min(at(1), at(4)) > y1 + room) continue;
    out.push(k);
  }
  return out;
}

/** Metres from the bank of the river: below zero is in the water. `near`: only these pieces, and when it is none of them it is far away. */
function offRiver({ river }: JunglePlan, x: number, y: number, near?: Reach): number {
  let least = Infinity;
  const many = near?.length ?? river.length / 3 - 1;
  for (let n = 0; n < many; n++) {
    const k = near ? (near[n] as number) : n * 3;
    const [ax, ay] = [river[k] as number, river[k + 1] as number];
    const [ex, ey] = [(river[k + 3] as number) - ax, (river[k + 4] as number) - ay];
    const [qx, qy] = [x - ax, y - ay];
    const t = clamp((qx * ex + qy * ey) / (ex * ex + ey * ey), 0, 1);
    const [dx, dy] = [qx - ex * t, qy - ey * t];
    const half = (river[k + 2] as number) * (1 - t) + (river[k + 5] as number) * t;
    const off = Math.sqrt(dx * dx + dy * dy) - half;
    if (off < least) least = off;
  }
  return least;
}

/** A spot of the land: what lies there, and metres to the river and from the beach to there. Below zero is on the other side. */
export interface Spot {
  soil: Soil | null;
  river: number;
  inland: number;
}
/** How far from the river it still makes a difference, in metres. */
export const BY_RIVER = BANK + WALLS;
/** What lies there. `near`: what `riverBy` gave for the square round it, with at least `BY_RIVER` more. Who plants something asks for all. */
export function liesAt({ seed }: Land, plan: JunglePlan, x: number, y: number, near?: Reach): Spot {
  const far = Math.sqrt(x * x + y * y);
  const turn = atan2(y, x) / TAU;
  const dry = edgeAt(plan.edge, turn) - far;
  const inland = dry - beachAt(seed, turn);
  if (dry < -SHALLOW) return { soil: null, river: Infinity, inland };
  if (dry < 0) return { soil: "shallow", river: Infinity, inland };
  const river = offRiver(plan, x, y, near);
  if (river < 0) return { soil: "river", river, inland };
  if (river < BANK) return { soil: "mud", river, inland };
  if (inland < 0) return { soil: "sand", river, inland };
  const thick = noise(seed, 12, x, y, PATCHES) + noise(seed, 13, x, y, 31) * 0.3;
  const wall = river < WALLS && noise(seed, 14, x, y, 24) > -0.35;
  return { soil: wall || thick > DENSE ? "dense" : "jungle", river, inland };
}
