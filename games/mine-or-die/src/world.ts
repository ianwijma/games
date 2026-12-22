/**
 * The world as rules and renderer read it: the generator's terrain plus the round's changes. The
 * terrain is never stored (d96); chunks are made on demand and kept in a small cache.
 */
import { type ChunkTerrain, GROUND, generateChunk, OVERLAY_TREE, pitCentre, WATER } from "./gen";
import { type ItemId, ORE_ITEMS } from "./items";
import { DIRS, KINDS, lanesOf, tilesOf } from "./kinds";
import { GROW_TICKS, TUNING, WORLD } from "./tuning";
import type { Building, ChunkDelta, WorldSettings } from "./types";

/** What a world is made from: any state (host or the page's copy) has these. */
export interface WorldView {
  seed: number;
  settings: WorldSettings;
  chunks: Record<string, ChunkDelta>;
  /**
   * A page's view of the world (2C): where a body cannot stand, read from the chunks the page has
   * installed (a tile in a chunk that has not arrived is smog and walkable). Absent on the host,
   * which reads the terrain, the changes and the buildings itself.
   */
  blockedAt?: (x: number, y: number) => boolean;
}

/** One tile as it is now. */
export interface WorldTile {
  /** `GROUND`, `WATER` or `MOUNTAIN`. */
  ground: number;
  /** The ore lying here with ore left in it, else null. */
  ore: ItemId | null;
  /** Ore left in the tile. */
  left: number;
  /** A full tree stands here (grown with the map, or planted and grown): it can be chopped. */
  tree: boolean;
  /** A young tree (3B): 0 none, 1 stage one (sprout), 2 stage two. It blocks like a tree and cannot be chopped. */
  young: 0 | 1 | 2;
}

/**
 * The stage of the young tree on tile `index` of a chunk: 0 none, 1 stage one, 2 stage two. The only
 * place that reads it. A page's copy holds 3 for stage two; the host's holds 2 with `grow`, and
 * stage two starts when half of the time or less is left.
 */
export function youngStage(delta: ChunkDelta | undefined, index: number): 0 | 1 | 2 {
  const v = delta?.trees?.[index];
  if (v === 3) return 2;
  if (v !== 2) return 0;
  const left = delta?.grow?.[index];
  return left !== undefined && left * 2 <= GROW_TICKS ? 2 : 1;
}

/** Keys of chunks seen lately: the tick asks for the same few thousands of times a second. */
const keys = new Map<number, string>();
const KEYS_MAX = 4096;

export const chunkKey = (cx: number, cy: number): string => {
  if (!(cx >= 0 && cy >= 0 && cx < 4096 && cy < 4096 && Number.isInteger(cx + cy))) {
    return `${cx},${cy}`;
  }
  const n = cy * 4096 + cx;
  let key = keys.get(n);
  if (key === undefined) {
    if (keys.size >= KEYS_MAX) keys.clear();
    key = `${cx},${cy}`;
    keys.set(n, key);
  }
  return key;
};

const CHUNK = WORLD.chunk;

/** The terrain made for one seed and settings: chunks by `cy * 2^22 + cx`. */
interface TerrainSet {
  seed: number;
  side: number;
  plenty: string;
  chunks: Map<number, ChunkTerrain>;
}
const TERRAIN_MAX = 1024;
const terrainSets: TerrainSet[] = [];
let terrainCount = 0;
let lastSet: TerrainSet | null = null;

/** The untouched terrain of a chunk, from a cache. */
export function terrainOf(world: WorldView, cx: number, cy: number): ChunkTerrain {
  const s = world.settings;
  let set = lastSet;
  if (!set || set.seed !== world.seed || set.side !== s.side || set.plenty !== s.orePlenty) {
    set =
      terrainSets.find(
        (t) => t.seed === world.seed && t.side === s.side && t.plenty === s.orePlenty,
      ) ?? null;
    if (!set) {
      set = { seed: world.seed, side: s.side, plenty: s.orePlenty, chunks: new Map() };
      terrainSets.push(set);
    }
    lastSet = set;
  }
  const key = cy * 4194304 + cx;
  let chunk = set.chunks.get(key);
  if (!chunk) {
    if (terrainCount >= TERRAIN_MAX) {
      // Everything goes at once, as it always did; the set in use starts again, empty.
      for (const t of terrainSets) t.chunks.clear();
      terrainSets.length = 0;
      terrainSets.push(set);
      terrainCount = 0;
    }
    chunk = generateChunk(world.seed, cx, cy, s);
    set.chunks.set(key, chunk);
    terrainCount++;
  }
  return chunk;
}

export const inMap = (world: WorldView, x: number, y: number): boolean => {
  const side = world.settings.side;
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < side && y < side;
};

/** The pit covers tiles `centre - 1` to `centre + 1` on both axes (d30). */
export function isPit(world: WorldView, x: number, y: number): boolean {
  const c = pitCentre(world.settings.side);
  return Math.abs(x - c) <= 1 && Math.abs(y - c) <= 1;
}

/** Tile (x, y) now. Outside the map: water with nothing on it. */
export function tileAt(world: WorldView, x: number, y: number): WorldTile {
  if (!inMap(world, x, y)) return { ground: WATER, ore: null, left: 0, tree: false, young: 0 };
  const cx = Math.floor(x / CHUNK);
  const cy = Math.floor(y / CHUNK);
  const chunk = terrainOf(world, cx, cy);
  const index = (y - cy * CHUNK) * CHUNK + (x - cx * CHUNK);
  const delta = world.chunks[chunkKey(cx, cy)];
  const overlay = chunk.overlay[index] as number;
  const ground = chunk.ground[index] as number;
  const changed = delta?.trees?.[index];
  const tree = changed === undefined ? overlay === OVERLAY_TREE : changed === 1;
  let ore: ItemId | null = null;
  let left = 0;
  if (overlay >= 1 && overlay <= 4) {
    left = (chunk.amount[index] as number) - (delta?.taken?.[index] ?? 0);
    if (left > 0) ore = ORE_ITEMS[overlay - 1] as ItemId;
    else left = 0;
  }
  return { ground, ore, left, tree, young: youngStage(delta, index) };
}

/** The building whose origin is exactly (x, y), if any. */
export function buildingOrigin(world: WorldView, x: number, y: number): Building | undefined {
  if (x < 0 || y < 0) return undefined;
  const cx = Math.floor(x / CHUNK);
  const cy = Math.floor(y / CHUNK);
  return world.chunks[chunkKey(cx, cy)]?.b?.[(y - cy * CHUNK) * CHUNK + (x - cx * CHUNK)];
}

/** A mine is 2 x 2 from its origin; this is the ore a mine covers (`KINDS` has every size). */
export const MINE_SIZE = 2;

/** The widest building (a crafter): its origin is at most this many tiles minus 1 before a tile it covers. */
const WIDEST = 3;

/**
 * The building that covers tile (x, y): one on it, a 2 x 2 or 3 x 3 (a mine, a smelter, a crafter)
 * whose corner reaches it, or a lane piece (a splitter) whose anchor is a neighbour and whose
 * second lane is this tile.
 */
export function buildingAt(world: WorldView, x: number, y: number): Building | undefined {
  const here = buildingOrigin(world, x, y);
  if (here) return here;
  for (let dy = 0; dy < WIDEST; dy++) {
    for (let dx = 0; dx < WIDEST; dx++) {
      if (dx === 0 && dy === 0) continue;
      const b = buildingOrigin(world, x - dx, y - dy);
      if (b && KINDS[b.kind].size > Math.max(dx, dy)) return b;
    }
  }
  for (const [dx, dy] of DIRS) {
    const b = buildingOrigin(world, x + dx, y + dy);
    if (!b || lanesOf(b.kind) < 2) continue;
    if (tilesOf(b.kind, b.x, b.y, b.rot).some((t) => t.x === x && t.y === y)) return b;
  }
  return undefined;
}

/**
 * The ore kinds under the 2 x 2 of a mine with its top corner at (x, y), each with how many of the
 * four tiles hold it (ore left in them), in `ORE_ITEMS` order. Kinds that are not there are left out.
 */
export function oresUnder(world: WorldView, x: number, y: number): { item: ItemId; n: number }[] {
  const counts = new Map<ItemId, number>();
  for (let dy = 0; dy < MINE_SIZE; dy++) {
    for (let dx = 0; dx < MINE_SIZE; dx++) {
      const ore = tileAt(world, x + dx, y + dy).ore;
      if (ore !== null) counts.set(ore, (counts.get(ore) ?? 0) + 1);
    }
  }
  return ORE_ITEMS.flatMap((item) => {
    const n = counts.get(item);
    return n ? [{ item, n }] : [];
  });
}

/** The kind a new mine takes unless told otherwise: under most of its tiles, the first of equals. */
export function defaultOre(world: WorldView, x: number, y: number): ItemId | null {
  let best: { item: ItemId; n: number } | null = null;
  for (const o of oresUnder(world, x, y)) if (!best || o.n > best.n) best = o;
  return best ? best.item : null;
}

/**
 * Whether a player can stand on a tile, from what is on it: ground, no tree, no building that
 * blocks (mine, arm), not the pit. Pure: the host's tick (`isBlocked`) and the chunk payload's
 * blocked tiles both use it, so a page predicts what the host does.
 */
export function walkable(tile: WorldTile, building: Building | undefined, pit: boolean): boolean {
  if (pit) return false;
  if (tile.ground !== GROUND || tile.tree || tile.young > 0) return false;
  return building === undefined || !KINDS[building.kind].blocks;
}

/** True where a player cannot stand: water, mountain, a tree, a building that blocks (mine, arm), the pit, or off the map. */
export function isBlocked(world: WorldView, x: number, y: number): boolean {
  if (!inMap(world, x, y)) return true;
  if (world.blockedAt) return world.blockedAt(x, y);
  return !walkable(tileAt(world, x, y), buildingAt(world, x, y), isPit(world, x, y));
}

/**
 * The open tiles around (sx, sy) when they make a closed pocket of fewer than `TUNING.shutInTiles`
 * tiles, else null (a way out, or a pocket big enough to live in). `shut` is one more tile counted
 * as blocked. (sx, sy) is open and is not `shut`. At most about 4 reads for each tile it visits.
 */
export function closedPocket(
  world: WorldView,
  sx: number,
  sy: number,
  shut?: { x: number; y: number },
): Set<number> | null {
  const side = world.settings.side;
  const limit = TUNING.shutInTiles;
  const seen = new Set<number>([sy * side + sx]);
  const queue: [number, number][] = [[sx, sy]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i] as [number, number];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inMap(world, nx, ny) || seen.has(ny * side + nx)) continue;
      if (shut && nx === shut.x && ny === shut.y) continue;
      if (isBlocked(world, nx, ny)) continue;
      seen.add(ny * side + nx);
      if (seen.size >= limit) return null;
      queue.push([nx, ny]);
    }
  }
  return seen;
}

/** The round's changes to a chunk, made when there are none yet. */
export function deltaOf(world: WorldView, key: string): ChunkDelta {
  let delta = world.chunks[key];
  if (!delta) {
    delta = {};
    world.chunks[key] = delta;
  }
  return delta;
}

/** The index of a tile inside its chunk, and the chunk's key. */
export function locate(x: number, y: number): { key: string; index: number } {
  const cx = Math.floor(x / CHUNK);
  const cy = Math.floor(y / CHUNK);
  return { key: chunkKey(cx, cy), index: (y - cy * CHUNK) * CHUNK + (x - cx * CHUNK) };
}
