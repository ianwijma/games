/**
 * The last round over an island whose parts are laid one after the other: a tree that now stands in the wall of a guest house,
 * in a pool or on a road is taken away again. See `cli/inspect.ts`, which looks for the same things.
 */
import { DESIGNS } from "./designs";
import { holder, type Poly, type PolySet, polyAt } from "./poly";
import { BUILDING, BUILDING_STRIDE, PATH, SPOT, SPOT_STRIDE, type SpotName } from "./types";

/** What nobody misses when it is gone. */
const LOOSE: readonly SpotName[] = [
  ...(["tree", "palm", "pine", "fruittree", "bush", "planter"] as const),
  ...(["lamp", "bench", "statue", "fire"] as const),
];
/** Metres of a square, to find what is near. */
const CELL = 60;
/** Metres that something may stand in a wall, and up to where a roof is something to walk under. */
const [DEEP, HEAD] = [0.4, 2];

/** Shapes by where they lie. */
class Shapes<T> {
  private readonly cells = new Map<number, { isOn: (x: number, y: number) => boolean; own: T }[]>();
  add(p: Poly, own: T) {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.x.length; i++) {
      const [x, y] = [p.x[i] as number, p.y[i] as number];
      [x0, x1] = [Math.min(x0, x), Math.max(x1, x)];
      [y0, y1] = [Math.min(y0, y), Math.max(y1, y)];
    }
    const holds = holder(p);
    // Most of what lies in the same square is somewhere else in it.
    const isOn = (x: number, y: number) =>
      y >= y0 && y <= y1 && x > x0 - 0.01 && x < x1 + 0.01 && holds(x, y);
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
      for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
        const key = i * 100_003 + j;
        const list = this.cells.get(key);
        if (list) list.push({ isOn, own });
        else this.cells.set(key, [{ isOn, own }]);
      }
    }
  }
  /** The one that was laid last and lies there. */
  top(x: number, y: number): T | null {
    const list = this.cells.get(Math.floor(x / CELL) * 100_003 + Math.floor(y / CELL)) ?? [];
    for (let k = list.length - 1; k >= 0; k--) {
      const { isOn, own } = list[k] as (typeof list)[number];
      if (isOn(x, y)) return own;
    }
    return null;
  }
}

interface Laid {
  paths: PolySet;
  buildings: Float32Array;
  buildingKind: Uint8Array;
  spots: Float32Array;
  spotKind: Uint8Array;
}
/** All that stands on the island, without what stands where it can not. `blocks`: what no road runs over. `town`: the land inside the promenade. */
export function tidied(
  { paths, buildings, buildingKind, spots, spotKind }: Laid,
  blocks: readonly Poly[],
  town: Poly,
): { spots: Float32Array; spotKind: Uint8Array } {
  const [ground, land] = [new Shapes<number>(), new Shapes<true>()];
  for (let i = 0; i < paths.kind.length; i++) ground.add(polyAt(paths, i), paths.kind[i] as number);
  for (const b of blocks) land.add(b, true);
  const walls = new Shapes<true>();
  for (let b = 0; b < buildingKind.length; b++) {
    const at = (k: number) => buildings[b * BUILDING_STRIDE + k] as number;
    const [x, y, ux, uy] = [at(BUILDING.x), at(BUILDING.y), at(BUILDING.ux), at(BUILDING.uy)];
    const [w, d] = [at(BUILDING.width), at(BUILDING.depth)];
    for (const { x0, x1, y0, y1, low = 0 } of DESIGNS[buildingKind[b] as number]?.parts ?? []) {
      if (low >= HEAD) continue;
      const [a0, a1] = [(x0 - 0.5) * w + DEEP, (x1 - 0.5) * w - DEEP];
      const [b0, b1] = [(y0 - 0.5) * d + DEEP, (y1 - 0.5) * d - DEEP];
      if (a0 >= a1 || b0 >= b1) continue;
      const corners = [
        [a0, b0],
        [a1, b0],
        [a1, b1],
        [a0, b1],
      ] as const;
      const on = corners.map(([a, c]) => [x + a * ux - c * uy, y + a * uy + c * ux] as const);
      walls.add({ x: on.map(([px]) => px), y: on.map(([, py]) => py), tag: [0, 0, 0, 0] }, true);
    }
  }
  const loose = new Set<number>(LOOSE.map((name) => SPOT[name]));
  const inTown = holder(town);
  const kept: number[] = [];
  for (let s = 0; s < spotKind.length; s++) {
    const [x, y] = [spots[s * SPOT_STRIDE] as number, spots[s * SPOT_STRIDE + 1] as number];
    const isUp = (spots[s * SPOT_STRIDE + 4] as number) !== 0;
    if (loose.has(spotKind[s] as number) && !isUp) {
      const floor = ground.top(x, y);
      if (floor === PATH.water || walls.top(x, y)) continue;
      // Ground that somebody laid outside of a block is the bank of something, and no road.
      if (floor === null && !land.top(x, y) && inTown(x, y)) continue;
    }
    kept.push(s);
  }
  const left = new Float32Array(kept.length * SPOT_STRIDE);
  kept.forEach((s, k) => {
    left.set(spots.subarray(s * SPOT_STRIDE, (s + 1) * SPOT_STRIDE), k * SPOT_STRIDE);
  });
  return { spots: left, spotKind: Uint8Array.from(kept, (s) => spotKind[s] as number) };
}
