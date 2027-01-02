/**
 * The hills of a wild land. They stand where nothing else wants to be: the further from the sea, the rivers and the towns, the higher. So a river
 * always runs through a flat valley, and the ground round a town is level.
 */
import { CELLS, middleOf } from "../landform/net";
import { clamp, noise } from "../num";
import type { Terrain } from "../types";
import { farFrom, LEVEL, OWN, type Site } from "./towns";
import type { WildPlan } from "./types";

/** Metres of the highest ground on the smallest land, how much more that is for every kilometre of width, and the most of it. */
const [HIGH, MORE, MOST] = [44, 0.9, 120];
/** So many cells from water and towns it begins to rise, and over so many more it gets to its full height. */
const [FLAT, RISES] = [1.5, 6];

export function hillsOf(
  seed: number,
  { coast, rivers }: Pick<WildPlan, "coast" | "rivers">,
  sites: readonly Site[],
): Terrain {
  const { net } = coast;
  const { start } = rivers.near;
  const far = farFrom((c) => {
    if (coast.land[c] !== 1 || (start[c + 1] as number) > (start[c] as number)) return true;
    const [x, y] = middleOf(net, c);
    return sites.some((s) => {
      // Between four middles of cells the ground is a slope, so a cell more has to be level.
      const own = s.wide * OWN + LEVEL + net.cell;
      return (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y) < own * own;
    });
  });
  const high = Math.min(MOST, HIGH + (net.half * 2 * MORE) / 1000);
  const up = new Float32Array(CELLS * CELLS);
  for (let c = 0; c < up.length; c++) {
    const t = clamp(((far[c] as number) - FLAT) / RISES, 0, 1);
    if (t === 0) continue;
    const [x, y] = middleOf(net, c);
    const rough =
      0.62 +
      noise(seed, 140, x, y, net.cell * 9) * 0.3 +
      noise(seed, 141, x, y, net.cell * 3) * 0.16;
    up[c] = high * t * t * (3 - 2 * t) * clamp(rough, 0.1, 1);
  }
  const first = net.cell / 2 - net.half;
  return { x: first, y: first, cell: net.cell, wide: CELLS, high: CELLS, up };
}
