/**
 * What one tile looks like, shared by the per-tile frame path (`render.ts`) and the chunk painter
 * (`chunkcache.ts`) so both draw the same thing: the flat picture (ground or water) and the things
 * that stand on it (ore pebbles, trees, stumps, rock faces and caps) with their sort keys.
 *
 * The standing things come out in world terms (`wx, wy, wz`: tile units and height in px), so the
 * caller puts them on whatever screen it has: the frame's, or a chunk image's.
 */
import { H } from "../art/draw";
import type { Sprite, Sprites, TreeKind } from "../art/sprites";
import { type GroundSpec, type RockCapSpec, shadeOf, type WaterSpec } from "../art/terrain";
import type { OreKind } from "../art/things";
import { GROUND, MOUNTAIN, WATER } from "../gen";
import type { PickKind } from "./pick";
import type { TileReader, TileView } from "./terrain";

const ORE_KINDS: readonly OreKind[] = ["i", "c", "k", "s"];
/** The hash buckets rock sprites are cached by: the mockup's smooth values, in three or two steps. */
const bucket3 = (h: number): number => (h < 1 / 3 ? 1 / 6 : h < 2 / 3 ? 0.5 : 5 / 6);
const bucket2 = (h: number): number => (h < 0.5 ? 0.25 : 0.75);

/** One thing standing on a tile, where it stands and how it sorts. */
export interface Standing {
  kind: PickKind;
  /** Depth: `x + y` of where the thing stands. */
  k: number;
  /** Ties: the mountain first, then what stands near it. */
  pri: number;
  /** The tile's `x`, the last tie-break. */
  x: number;
  sprite: Sprite;
  /** Where the sprite's anchor is: tile units, and height in px (up). */
  wx: number;
  wy: number;
  wz: number;
  /** The sprite's own size, times the zoom. */
  zr: number;
  tall: boolean;
  tx: number;
  ty: number;
}

/** Receives each standing thing of a tile, in the order they are drawn on the tile. */
export type StandingSink = (
  kind: PickKind,
  k: number,
  pri: number,
  x: number,
  sprite: Sprite,
  wx: number,
  wy: number,
  wz: number,
  zr: number,
  tall: boolean,
  tx: number,
  ty: number,
) => void;

/** The sprite lookups and the spec objects they read, reused for every tile of every frame. */
export interface TileEnv {
  reader: TileReader;
  sprites: Sprites;
  ground: GroundSpec;
  water: WaterSpec;
  cap: RockCapSpec;
}

export function createTileEnv(reader: TileReader, sprites: Sprites): TileEnv {
  return {
    reader,
    sprites,
    ground: { kind: "l", shade: 0, blot: false, bankS: false, bankE: false, speck: 0 },
    water: { shallow: false, variant: 0 },
    cap: { level: 1, peak: 0, ax: 0, ay: 0, shade: 0 },
  };
}

/** The ground or water picture of a tile; null for a mountain tile (it has none) or without a canvas. */
export function flatSpriteAt(env: TileEnv, x: number, y: number, tile: TileView): Sprite | null {
  const g = tile.ground;
  if (g === MOUNTAIN) return null;
  const reader = env.reader;
  const hh = H(x, y, 3);
  if (g === WATER) {
    const w = env.water;
    w.shallow =
      reader.ground(x - 1, y) === GROUND ||
      reader.ground(x + 1, y) === GROUND ||
      reader.ground(x, y - 1) === GROUND ||
      reader.ground(x, y + 1) === GROUND;
    w.variant = hh <= 0.5 ? 0 : hh < 0.6 ? 1 : 2;
    return env.sprites.water(w);
  }
  const s = env.ground;
  s.kind = tile.ore > 0 ? (ORE_KINDS[tile.ore - 1] as OreKind) : "l";
  s.shade = shadeOf(hh);
  s.blot = hh > 0.82;
  s.bankS = reader.ground(x, y + 1) === WATER;
  s.bankE = reader.ground(x + 1, y) === WATER;
  s.speck = Math.floor(H(x, y, 19) * 4);
  return env.sprites.ground(s);
}

/**
 * What stands on a tile. `covered` is a building over it: nothing grows through a building, so a
 * ground tile gives nothing then (a mountain tile always gives its rock). `tile` is what the reader
 * said about (x, y).
 */
export function standingAt(
  env: TileEnv,
  x: number,
  y: number,
  tile: TileView,
  covered: boolean,
  sink: StandingSink,
): void {
  const g = tile.ground;
  const reader = env.reader;
  const sprites = env.sprites;
  if (g === MOUNTAIN) {
    const top = reader.top(x, y);
    const level = reader.level(x, y);
    const shade = bucket3(H(x, y, 3));
    const faceS = top - reader.top(x, y + 1);
    const faceE = top - reader.top(x + 1, y);
    if (faceS > 0) {
      const s = sprites.rockFace("S", faceS, shade);
      if (s) sink("rock", x + y, 0, x, s, x, y, top - faceS, 1, true, x, y);
    }
    if (faceE > 0) {
      const s = sprites.rockFace("E", faceE, shade);
      if (s) sink("rock", x + y, 0, x, s, x, y, top - faceE, 1, true, x, y);
    }
    const cap = env.cap;
    cap.level = level;
    cap.peak = bucket3(H(x, y, 42));
    cap.ax = bucket2(H(x, y, 43));
    cap.ay = bucket2(H(x, y, 44));
    cap.shade = shade;
    const s = sprites.rockCap(cap);
    if (s) sink("rock", x + y, 0, x, s, x, y, top, 1, true, x, y);
    return;
  }
  if (g === WATER || covered) return;
  if (tile.ore > 0 && H(x, y, 11) < 0.5) {
    const jx = (H(x, y, 12) - 0.5) * 0.5;
    const jy = (H(x, y, 13) - 0.5) * 0.5;
    const s = sprites.ore(ORE_KINDS[tile.ore - 1] as OreKind);
    // Sits 4 px below the tile's middle.
    if (s) {
      sink("ore", x + y + 0.5 + jx + jy, 1, x, s, x + 0.5 + jx, y + 0.5 + jy, -4, 1, false, x, y);
    }
  } else if (tile.tree || tile.stump || tile.young > 0) {
    const jx = (H(x, y, 6) - 0.5) * 0.6;
    const jy = (H(x, y, 7) - 0.5) * 0.6;
    const k = x + y + 1 + jx + jy;
    const th = H(x, y, 10);
    if (tile.stump) {
      const s = sprites.stump();
      if (s) sink("stump", k, 1, x, s, x + 0.5 + jx, y + 0.5 + jy, 0, 1, false, x, y);
    } else if (tile.young > 0) {
      // A planted tree: its own kind from the same test as the full tree, so it grows into it, and
      // no size factor. Still a "tree" to pick (a tap says it is growing) and tall like one.
      const s = sprites.youngTree(th > 0.35 ? "pine" : "leaf", tile.young as 1 | 2);
      if (s) sink("tree", k, 1, x, s, x + 0.5 + jx, y + 0.5 + jy, 0, 1, true, x, y);
    } else {
      const leaf = `leaf${Math.min(3, Math.floor(th * 11))}` as TreeKind;
      const kindOf: TreeKind = th > 0.7 ? "pine" : th > 0.35 ? "pine-small" : leaf;
      const size = 0.85 + H(x, y, 9) * 0.35;
      const s = sprites.tree(kindOf);
      if (s) sink("tree", k, 1, x, s, x + 0.5 + jx, y + 0.5 + jy, 0, size, true, x, y);
    }
  }
}
