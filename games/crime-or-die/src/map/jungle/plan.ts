/**
 * The plan of the jungle: its coast, its rivers, its hill, and what kind of forest lies where. All that is too big for one square. It takes
 * some tens of milliseconds and a few hundred KB, for all 15 km. What grows in a square is in `planting.ts`, and both together are the
 * maker in `jungle.ts`.
 *
 * All places count from the middle of the land. Nothing here uses the sine of the browser: see `map/num.ts`.
 */
import type { Land, LandPlan, Soil } from "../land";
import { clamp, hash, noise, unit } from "../num";
import type { Terrain } from "../types";
import { type Coast, coastOf, inlandAt } from "./coast";
import { CELLS, middleOf, soft } from "./net";
import { offRiver, type Rivers, riversOf } from "./rivers";

export interface JunglePlan extends LandPlan {
  readonly coast: Coast;
  readonly rivers: Rivers;
  /** The middle of the hill, and how far it reaches. */
  readonly hill: { readonly x: number; readonly y: number; readonly reach: number };
}

/** So many metres out it is shallow. */
export const SHALLOW = 90;
/** The widest beach. On some coasts there is none, and the forest stands in the water line. */
const BEACH = 27;
/** Wet ground beside the river, in metres, and how far the thick green walls go that stand along it. */
export const BANK = 2.6;
const WALLS = 15;
/** How big the patches of dense forest are, and from which height of that noise it is dense. */
const [PATCHES, DENSE] = [120, 0.14];
/** The same for forest that stands in dark water. */
const [POOLS, FLOODED] = [900, 0.42];

/** A number for a thing of this land, from 0 to 1. Each use has a channel of its own. */
export const dieOf = (seed: number, channel: number, i: number, j: number): number =>
  unit(hash(seed, channel, i, j));

export function beachAt(seed: number, x: number, y: number): number {
  return clamp(noise(seed, 11, x, y, 310) * 24 + 15, 0, BEACH);
}
/** Above zero it is flooded. */
export const poolAt = (seed: number, x: number, y: number): number =>
  soft(seed, 15, x, y, POOLS) +
  noise(seed, 16, x, y, 210) * 0.3 +
  noise(seed, 20, x, y, 47) * 0.12 -
  FLOODED;
/** Above zero it is dense, away from water. */
export const thickAt = (seed: number, x: number, y: number): number =>
  noise(seed, 12, x, y, PATCHES) + noise(seed, 13, x, y, 31) * 0.3 - DENSE;

/** Kinds of forest, so that 15 km do not look the same everywhere. High forest is twice in here, so there is most of it. */
const REGIONS = ["high", "palms", "high", "giants", "bamboo"] as const;
export type Region = (typeof REGIONS)[number];
/** Metres from one region to the next, about. */
const REGION = 2600;
/** Which kind of forest it is there: that of the closest of some loose spots. Their edges go in and out. */
export function regionAt(seed: number, x: number, y: number): Region {
  const px = x + noise(seed, 17, x, y, 420) * 260 + noise(seed, 18, x, y, 60) * 40;
  const py = y + noise(seed, 19, x, y, 420) * 260;
  const [i, j] = [Math.floor(px / REGION), Math.floor(py / REGION)];
  let [least, kind] = [Infinity, 0];
  for (let a = i - 1; a <= i + 1; a++) {
    for (let b = j - 1; b <= j + 1; b++) {
      const [dx, dy] = [
        (a + 0.15 + dieOf(seed, 90, a, b) * 0.7) * REGION - px,
        (b + 0.15 + dieOf(seed, 91, a, b) * 0.7) * REGION - py,
      ];
      const far = dx * dx + dy * dy;
      if (far < least) [least, kind] = [far, Math.floor(dieOf(seed, 92, a, b) * REGIONS.length)];
    }
  }
  return REGIONS[kind] as Region;
}

/** The hill: how far it reaches, how high it is, and metres between two heights. */
const HILL = { reach: 760, high: 64, cell: 20 };
/** It lies where no river is close, as far inland as that gets. */
function* hillOf(
  seed: number,
  coast: Coast,
  rivers: Rivers,
): Generator<void, Pick<JunglePlan, "hills" | "hill">> {
  let [best, x, y] = [-Infinity, 0, 0];
  for (let c = 0; c < CELLS * CELLS; c++) {
    if (c % (CELLS * 40) === 0) yield;
    if (
      coast.land[c] !== 1 ||
      (rivers.near.start[c + 1] as number) > (rivers.near.start[c] as number)
    )
      continue;
    const [mx, my] = middleOf(c);
    let room = 8;
    // How many cells to every side there is no river and no sea.
    for (let r = 1; r < room; r++) {
      for (const d of [
        r,
        -r,
        r * CELLS,
        -r * CELLS,
        r * CELLS + r,
        r * CELLS - r,
        -r * CELLS + r,
        -r * CELLS - r,
      ]) {
        const at = c + d;
        const isWet =
          coast.land[at] !== 1 ||
          (rivers.near.start[at + 1] as number) > (rivers.near.start[at] as number);
        if (isWet) room = r;
      }
    }
    const score = room - Math.sqrt(mx * mx + my * my) / 4000 + dieOf(seed, 93, c, 0) * 0.5;
    if (score > best) [best, x, y] = [score, mx, my];
  }
  const { reach, high, cell } = HILL;
  const wide = Math.ceil((2 * reach) / cell) + 3;
  const [x0, y0] = [x - reach - cell, y - reach - cell];
  const up = new Float32Array(wide * wide);
  for (let k = 0; k < up.length; k++) {
    if (k % (wide * 10) === 0) yield;
    const [px, py] = [x0 + (k % wide) * cell, y0 + Math.floor(k / wide) * cell];
    const [dx, dy] = [px - x, py - y];
    const far = Math.sqrt(dx * dx + dy * dy) / reach;
    const t = clamp(1 - far * (1 + noise(seed, 94, px, py, 300) * 0.3), 0, 1);
    const rise = t * t * (3 - 2 * t);
    // Flat where water is close, or a river would run over it, or it would stand in the sea.
    const river = clamp(offRiver(rivers, px, py) / 20 - 0.2, 0, 1);
    const sea = clamp(inlandAt(coast, px, py) / 100 - 0.25, 0, 1);
    up[k] = far >= 1 ? 0 : high * rise * river * sea * (1 + noise(seed, 95, px, py, 110) * 0.12);
  }
  const hills: Terrain = { x: x0, y: y0, cell, wide, high: wide, up };
  return { hills, hill: { x, y, reach } };
}

/** All of it in bites of a millisecond or so: see `bites` in `map/land.ts`. In one go it is `finish` of this. */
export function* planOf({ seed }: Land): Generator<void, JunglePlan> {
  const { coast, shores } = yield* coastOf(seed);
  const rivers = yield* riversOf(seed, coast);
  return { coast, rivers, shores, ...(yield* hillOf(seed, coast, rivers)) };
}

/** A spot of the land: what lies there, and metres to the river and from the beach to there. Below zero is on the other side. */
export interface Spot {
  soil: Soil | null;
  river: number;
  inland: number;
}
/** What lies there. Who walks, drives, sails or plants something asks this, and who draws it uses the same lines. */
export function liesAt({ seed }: Land, { coast, rivers }: JunglePlan, x: number, y: number): Spot {
  const dry = inlandAt(coast, x, y);
  if (dry < -SHALLOW) return { soil: null, river: Infinity, inland: dry };
  if (dry < 0) return { soil: "shallow", river: Infinity, inland: dry };
  const river = offRiver(rivers, x, y);
  const inland = dry === Infinity ? dry : dry - beachAt(seed, x, y);
  if (river < 0) return { soil: "river", river, inland };
  if (river < BANK) return { soil: "mud", river, inland };
  if (inland < 0) return { soil: "sand", river, inland };
  if (inland > 8 && poolAt(seed, x, y) > 0) return { soil: "flooded", river, inland };
  const wall = river < WALLS && noise(seed, 14, x, y, 24) > -0.35;
  return { soil: wall || thickAt(seed, x, y) > 0 ? "dense" : "jungle", river, inland };
}
