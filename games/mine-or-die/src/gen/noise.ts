/** Seeded value noise on whole tile coordinates. Plain `+ - * /` only. */
import { WORLD } from "../tuning";
import { hash, unit } from "./hash";

/** Noise channels: each gets its own corner values. */
export const CH_WATER = 1;
export const CH_MOUNTAIN = 2;
export const CH_FOREST = 3;

/** Smooth value noise in [0, 1) at tile (x, y), on a lattice with `cell` tiles between corners. */
export function valueNoise(seed: number, channel: number, x: number, y: number, cell: number) {
  const rx = x % cell;
  const ry = y % cell;
  const ix = (x - rx) / cell;
  const iy = (y - ry) / cell;
  const fx = rx / cell;
  const fy = ry / cell;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const v00 = unit(hash(seed, channel, ix, iy));
  const v10 = unit(hash(seed, channel, ix + 1, iy));
  const v01 = unit(hash(seed, channel, ix, iy + 1));
  const v11 = unit(hash(seed, channel, ix + 1, iy + 1));
  const top = v00 + (v10 - v00) * sx;
  const bottom = v01 + (v11 - v01) * sx;
  return top + (bottom - top) * sy;
}

export const GROUND = 0;
export const WATER = 1;
export const MOUNTAIN = 2;

const CLEAR_R2 = WORLD.startClearRadius * WORLD.startClearRadius;
const FADE_R = WORLD.startClearRadius + WORLD.startFadeWidth;
const FADE_R2 = FADE_R * FADE_R;

/**
 * How much of the noise cut-offs counts at tile (x, y): 0 within `startClearRadius` of the pit
 * centre (nothing passes), 1 past the fade band, a smooth step between. A point query: it reads the
 * tile and the centre only.
 */
export function openness(centre: number, x: number, y: number): number {
  const dx = x - centre;
  const dy = y - centre;
  const d2 = dx * dx + dy * dy;
  if (d2 <= CLEAR_R2) return 0;
  if (d2 >= FADE_R2) return 1;
  const t = (d2 - CLEAR_R2) / (FADE_R2 - CLEAR_R2);
  return t * t * (3 - 2 * t);
}

/**
 * What the noise alone makes of a tile: water first, then mountain, else ground. Near the pit
 * centre the water cut-off sinks to 0 and the mountain cut-off rises to 1, so neither can appear.
 */
export function noiseGround(seed: number, x: number, y: number, centre: number): number {
  const open = openness(centre, x, y);
  if (open === 0) return GROUND;
  if (valueNoise(seed, CH_WATER, x, y, WORLD.waterCell) < WORLD.waterBelow * open) return WATER;
  const mountainFrom = 1 - (1 - WORLD.mountainAbove) * open;
  if (valueNoise(seed, CH_MOUNTAIN, x, y, WORLD.mountainCell) > mountainFrom) return MOUNTAIN;
  return GROUND;
}

/** True where the forest noise lets trees stand. */
export function inForest(seed: number, x: number, y: number): boolean {
  return valueNoise(seed, CH_FOREST, x, y, WORLD.forestCell) > WORLD.forestAbove;
}
