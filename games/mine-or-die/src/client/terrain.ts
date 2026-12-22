/**
 * What the renderer reads of the world, fast. `tileAt` (world.ts) builds a string key for every
 * call, which is fine for a rule and too slow for the thousand tiles of a frame. The reader keeps
 * the chunks of the frame in a small number-keyed map and answers from the typed arrays.
 */
import { H } from "../art/draw";
import { ROCK_BASE, ROCK_JITTER } from "../art/terrain";
import { type ChunkTerrain, GROUND, MOUNTAIN, OVERLAY_TREE, pitCentre, WATER } from "../gen";
import { WORLD } from "../tuning";
import type { ChunkDelta } from "../types";
import { chunkKey, terrainOf, type WorldView, youngStage } from "../world";

const CHUNK = WORLD.chunk;

/** One tile as drawn. */
export interface TileView {
  /** `GROUND`, `WATER` or `MOUNTAIN`. */
  ground: number;
  /** 0 for no ore with ore left in it, else 1 to 4: iron, copper, coal, stone. */
  ore: number;
  /** A tree stands here. */
  tree: boolean;
  /** A tree was cut here: its stump is left (also a cut planted tree). */
  stump: boolean;
  /** A young tree (3B): 0 or absent none, 1 stage one, 2 stage two. The reader always sets it. */
  young?: 0 | 1 | 2;
}

interface Slot {
  terrain: ChunkTerrain;
  delta: ChunkDelta | undefined;
}

export interface TileReader {
  /** Starts a frame on this world: chunk changes (events) are read afresh. */
  begin(world: WorldView): void;
  ground(x: number, y: number): number;
  tile(x: number, y: number, out: TileView): TileView;
  /** How deep inside the mountain a mountain tile lies: 1 at the rim to 3 in the middle. */
  level(x: number, y: number): 1 | 2 | 3;
  /** The height of a tile's top in px: 0 ground, -8 water, a mountain's own height. */
  top(x: number, y: number): number;
  /** The pit's north corner tile. */
  pit: { x: number; y: number };
}

export function createTileReader(): TileReader {
  let world: WorldView | null = null;
  let worldKey = "";
  const slots = new Map<number, Slot | null>();
  const levels = new Map<number, 1 | 2 | 3>();
  let pit = { x: 0, y: 0 };

  const slotOf = (cx: number, cy: number): Slot | null => {
    const key = cy * 65536 + cx;
    const hit = slots.get(key);
    if (hit !== undefined) return hit;
    const w = world as WorldView;
    const side = w.settings.side / CHUNK;
    let slot: Slot | null = null;
    if (cx >= 0 && cy >= 0 && cx < side && cy < side) {
      slot = { terrain: terrainOf(w, cx, cy), delta: w.chunks[chunkKey(cx, cy)] };
    }
    slots.set(key, slot);
    return slot;
  };

  const groundAt = (x: number, y: number): number => {
    const slot = slotOf(Math.floor(x / CHUNK), Math.floor(y / CHUNK));
    if (!slot) return WATER;
    const i = (y - slot.terrain.cy * CHUNK) * CHUNK + (x - slot.terrain.cx * CHUNK);
    return slot.terrain.ground[i] as number;
  };

  const reader: TileReader = {
    begin(w) {
      const k = `${w.seed}|${w.settings.side}|${w.settings.orePlenty}`;
      if (k !== worldKey) {
        worldKey = k;
        levels.clear();
        const c = pitCentre(w.settings.side);
        pit = { x: c - 1, y: c - 1 };
        reader.pit = pit;
      }
      world = w;
      slots.clear();
      if (levels.size > 40000) levels.clear();
    },
    ground: groundAt,
    tile(x, y, out) {
      const cx = Math.floor(x / CHUNK);
      const cy = Math.floor(y / CHUNK);
      const slot = slotOf(cx, cy);
      if (!slot) {
        out.ground = WATER;
        out.ore = 0;
        out.tree = false;
        out.stump = false;
        out.young = 0;
        return out;
      }
      const i = (y - cy * CHUNK) * CHUNK + (x - cx * CHUNK);
      const t = slot.terrain;
      const overlay = t.overlay[i] as number;
      out.ground = t.ground[i] as number;
      out.ore = 0;
      if (overlay >= 1 && overlay <= 4) {
        const taken = slot.delta?.taken?.[i] ?? 0;
        if ((t.amount[i] as number) - taken > 0) out.ore = overlay;
      }
      const changed = slot.delta?.trees?.[i];
      out.tree = changed === undefined ? overlay === OVERLAY_TREE : changed === 1;
      out.stump = changed === 0;
      out.young = youngStage(slot.delta, i);
      return out;
    },
    level(x, y) {
      const key = y * 65536 + x;
      const hit = levels.get(key);
      if (hit !== undefined) return hit;
      let level: 1 | 2 | 3 = 3;
      search: for (let r = 1; r <= 2; r++) {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            if (groundAt(x + dx, y + dy) !== MOUNTAIN) {
              level = r as 1 | 2;
              break search;
            }
          }
        }
      }
      levels.set(key, level);
      return level;
    },
    top(x, y) {
      const g = groundAt(x, y);
      if (g === GROUND) return 0;
      if (g === WATER) return -8;
      const jitter = ROCK_JITTER[Math.floor(H(x, y, 41) * 3)] as number;
      return (ROCK_BASE[reader.level(x, y)] as number) + jitter;
    },
    pit,
  };
  return reader;
}
