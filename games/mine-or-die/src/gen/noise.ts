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

/** What the noise alone makes of a tile: water first, then mountain, else ground. */
export function noiseGround(seed: number, x: number, y: number): number {
  if (valueNoise(seed, CH_WATER, x, y, WORLD.waterCell) < WORLD.waterBelow) return WATER;
  if (valueNoise(seed, CH_MOUNTAIN, x, y, WORLD.mountainCell) > WORLD.mountainAbove) {
    return MOUNTAIN;
  }
  return GROUND;
}

/** True where the forest noise lets trees stand. */
export function inForest(seed: number, x: number, y: number): boolean {
  return valueNoise(seed, CH_FOREST, x, y, WORLD.forestCell) > WORLD.forestAbove;
}
