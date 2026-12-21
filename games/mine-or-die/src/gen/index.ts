/**
 * The map generator (spec 1A, "World"). Pure and random access: a tile depends on the seed, the
 * settings, the noise at that tile, its region's ore patches and the start patches, never on a
 * neighbour chunk or on the rest of the map. `generateTile` is the point query; `generateChunk`
 * gives exactly the same tiles for a 16 x 16 block. It works for every side up to 65,536 tiles.
 *
 * Any change to the output bumps `GENERATOR_VERSION` (and moves the golden hash in the test).
 */
import { TUNING, WORLD } from "../tuning";
import { hash, unit } from "./hash";
import { GROUND, inForest, noiseGround } from "./noise";
import {
  inDisc,
  type PatchSettings,
  pitCentre,
  type RegionPatch,
  regionSurvivors,
  type StartPatches,
  startPatches,
} from "./patches";

/**
 * 2: no water or mountain near the pit centre; ore patches only on open land with a clear margin.
 * 3: the start clear radius is 30 tiles, down from 50.
 */
export const GENERATOR_VERSION = 3;

export type OrePlenty = "scarce" | "normal" | "rich";

/** What the generator needs of the world's settings. 1B adds more to the same object. */
export interface WorldSettings {
  /** Tiles per side, 64 to 65,536. */
  side: number;
  orePlenty: OrePlenty;
}

/** Ground kinds. */
export { GROUND, MOUNTAIN, noiseGround, WATER } from "./noise";
export type { Lookup, OreKind, PatchFate, RegionPatch, StartPatches } from "./patches";
export {
  discReachesPit,
  inDisc,
  ORE_KINDS,
  observeLookups,
  pitCentre,
  regionPatches,
  startPatches,
} from "./patches";

/** Overlay values: 0 none, 1 to 4 an ore (index into `ORE_KINDS` plus one), 5 a tree. */
export const OVERLAY_NONE = 0;
export const OVERLAY_TREE = 5;

export interface Tile {
  /** `GROUND`, `WATER` or `MOUNTAIN`. */
  ground: number;
  overlay: number;
  /** Ore in the tile when untouched; 0 without ore. */
  amount: number;
}

export interface ChunkTerrain {
  cx: number;
  cy: number;
  /** Tile index `ty * 16 + tx`. */
  ground: Uint8Array;
  overlay: Uint8Array;
  amount: Uint16Array;
}

const SALT_TREE = 31;

export const orePerTile = (plenty: OrePlenty): number =>
  plenty === "scarce" ? TUNING.oreScarce : plenty === "rich" ? TUNING.oreRich : TUNING.oreNormal;

interface Ctx {
  seed: number;
  centre: number;
  ore: number;
  start: StartPatches;
  survivors: RegionPatch[];
}

const CLEAR2 = WORLD.startClear * WORLD.startClear;

function tileIn(c: Ctx, x: number, y: number): Tile {
  const dx = x - c.centre;
  const dy = y - c.centre;
  if (dx * dx + dy * dy <= CLEAR2) return { ground: GROUND, overlay: OVERLAY_NONE, amount: 0 };
  const noise = noiseGround(c.seed, x, y, c.centre);
  for (const p of c.start.ore) {
    if (inDisc(p, x, y)) return { ground: GROUND, overlay: p.kind + 1, amount: c.ore };
  }
  if (noise === GROUND) {
    for (const p of c.survivors) {
      if (inDisc(p, x, y)) return { ground: GROUND, overlay: p.kind + 1, amount: c.ore };
    }
  }
  const forced = inDisc(c.start.forest, x, y);
  if (!forced && noise !== GROUND) return { ground: noise, overlay: OVERLAY_NONE, amount: 0 };
  const roll = unit(hash(c.seed, SALT_TREE, x, y));
  const tree =
    (forced && roll < WORLD.startForestTreeShare) ||
    (inForest(c.seed, x, y) && roll < WORLD.forestTreeShare);
  return { ground: GROUND, overlay: tree ? OVERLAY_TREE : OVERLAY_NONE, amount: 0 };
}

function contextFor(seed: number, rx: number, ry: number, settings: WorldSettings): Ctx {
  const patchSettings: PatchSettings = { side: settings.side };
  return {
    seed,
    centre: pitCentre(settings.side),
    ore: orePerTile(settings.orePlenty),
    start: startPatches(seed, patchSettings),
    survivors: regionSurvivors(seed, rx, ry, patchSettings),
  };
}

const regionOf = (tile: number): number => (tile - (tile % WORLD.region)) / WORLD.region;

/** One tile, exactly as `generateChunk` makes it, without making the chunk. */
export function generateTile(seed: number, x: number, y: number, settings: WorldSettings): Tile {
  return tileIn(contextFor(seed, regionOf(x), regionOf(y), settings), x, y);
}

/** The 16 x 16 tiles of chunk (cx, cy). Reads its own region's patches and the start patches only. */
export function generateChunk(
  seed: number,
  cx: number,
  cy: number,
  settings: WorldSettings,
): ChunkTerrain {
  const size = WORLD.chunk;
  const x0 = cx * size;
  const y0 = cy * size;
  const c = contextFor(seed, regionOf(x0), regionOf(y0), settings);
  const ground = new Uint8Array(size * size);
  const overlay = new Uint8Array(size * size);
  const amount = new Uint16Array(size * size);
  for (let ty = 0; ty < size; ty++) {
    for (let tx = 0; tx < size; tx++) {
      const tile = tileIn(c, x0 + tx, y0 + ty);
      const i = ty * size + tx;
      ground[i] = tile.ground;
      overlay[i] = tile.overlay;
      amount[i] = tile.amount;
    }
  }
  return { cx, cy, ground, overlay, amount };
}
