/**
 * The cached half of a frame (`render.ts` calls it below `CACHE_ZOOM`): which chunks the view
 * touches, then the sea beyond the map, every chunk's flat image, and every chunk's standing image
 * back to front. A chunk whose image is not ready yet is drawn tile by tile the way the per-tile path
 * does, so there is never a hole.
 *
 * Allocation free per frame: it keeps its own arrays and reuses them.
 */
import type { Sprite } from "../art/sprites";
import {
  CHUNK,
  type ChunkCache,
  type ChunkEntry,
  drawChunkImage,
  FLAT_Y0,
  IMG_W,
  IMG_X0,
  STAND_H,
  STAND_Y0,
} from "./chunkcache";
import { type Cull, REACH_DOWN, REACH_SIDE, REACH_UP } from "./cull";
import { HALF_H, HALF_W, type View } from "./geometry";
import { perfStats } from "./perfstats";
import { flatSpriteAt, type Standing, type TileEnv } from "./standing";
import type { TileReader, TileView } from "./terrain";

/** A box of tiles, inclusive. */
export interface TileBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type PutSprite = (
  c: CanvasRenderingContext2D,
  s: Sprite,
  sx: number,
  sy: number,
  zs: number,
) => void;

export interface ChunkFrame {
  /**
   * Decides whether this frame draws chunk images and, when it does, fills `box` with the tiles whose
   * buildings the frame must read (every visible chunk and one more around it, so what covers a
   * chunk's tiles does not depend on where the screen edge is). False: use the per-tile path.
   */
  plan(view: View, cull: Cull, side: number, dpr: number, box: TileBox): boolean;
  /** Draws the sea, the flat and the standing images. Call after `cache.cover` for every covered tile. */
  draw(
    c: CanvasRenderingContext2D,
    view: View,
    dpr: number,
    env: TileEnv,
    put: PutSprite,
    covered: ReadonlySet<number>,
    side: number,
    /** Chunks drawn as smog by the caller (`cy * 8192 + cx`): nothing of their own is drawn. */
    skip?: ReadonlySet<number>,
  ): void;
  /** The chunks whose standing image was drawn this frame (what a tap may land on). */
  readonly stands: readonly ChunkEntry[];
  /** Images blitted this frame. */
  readonly drawn: number;
}

/**
 * Fewer tiles than this on the screen and the frame is drawn tile by tile: a phone at the lowest
 * zoom draws about 1,200 in under 3 ms (measured), and its chunk images would be tens of MB.
 */
export const CACHE_MIN_TILES = 1500;

/** Does any part of the rectangle a chunk's images cover fall on the screen? */
function onScreen(view: View, cx: number, cy: number): boolean {
  const z = view.zoom;
  const dx = cx * CHUNK - view.x;
  const dy = cy * CHUNK - view.y;
  const left = view.w / 2 + (dx - dy) * HALF_W * z + IMG_X0 * z;
  const top = view.h / 2 + (dx + dy) * HALF_H * z + STAND_Y0 * z;
  return left + IMG_W * z > 0 && left < view.w && top + STAND_H * z > 0 && top < view.h;
}

export function createChunkFrame(reader: TileReader, cache: ChunkCache): ChunkFrame {
  const tile: TileView = { ground: 0, ore: 0, tree: false, stump: false, young: 0 };
  const vis: ChunkEntry[] = [];
  const stands: ChunkEntry[] = [];
  let level = 0;
  let ax0 = 0;
  let ax1 = -1;
  let ay0 = 0;
  let ay1 = -1;
  /** Chunks `-1` to `count` are the map and the ring of sea next to it, which has images of its own. */
  let count = 0;
  let drawn = 0;
  const byDepth = (a: ChunkEntry, b: ChunkEntry): number =>
    a.cx + a.cy - (b.cx + b.cy) || a.cx - b.cx;

  /** The standing things of a chunk with no image, in the order they are drawn. */
  const scratch: Standing[] = [];
  const bySort = (a: Standing, b: Standing): number => a.k - b.k || a.pri - b.pri || a.x - b.x;

  /** A chunk whose image is not ready: its ground tiles the screen can touch (the per-tile path's cull), drawn one by one. */
  const byTile = (
    c: CanvasRenderingContext2D,
    view: View,
    cx: number,
    cy: number,
    env: TileEnv,
    put: PutSprite,
  ): void => {
    const z = view.zoom;
    const x0 = cx * CHUNK;
    const y0 = cy * CHUNK;
    for (let y = y0; y < y0 + CHUNK; y++) {
      for (let x = x0; x < x0 + CHUNK; x++) {
        const dx = x - view.x;
        const dy = y - view.y;
        const ox = view.w / 2 + (dx - dy) * HALF_W * z;
        const oy = view.h / 2 + (dx + dy) * HALF_H * z;
        if (ox < -REACH_SIDE * z || ox > view.w + REACH_SIDE * z) continue;
        if (oy < -REACH_DOWN * z || oy > view.h + REACH_UP * z) continue;
        perfStats.tilesVisited++;
        reader.tile(x, y, tile);
        perfStats.tilesDrawn++;
        const s = flatSpriteAt(env, x, y, tile);
        if (s) put(c, s, ox, oy, z);
      }
    }
  };

  return {
    stands,
    get drawn() {
      return drawn;
    },
    plan(view, cull, side, dpr, box) {
      count = Math.ceil(side / CHUNK);
      ax0 = Math.floor(cull.fx0 / CHUNK);
      ax1 = Math.floor(cull.fx1 / CHUNK);
      ay0 = Math.floor(cull.fy0 / CHUNK);
      ay1 = Math.floor(cull.fy1 / CHUNK);
      const rx0 = Math.max(ax0, -1);
      const rx1 = Math.min(ax1, count);
      const ry0 = Math.max(ay0, -1);
      const ry1 = Math.min(ay1, count);
      // The chunks that have images of their own and are on the screen: what the budget must hold.
      let n = 0;
      for (let cy = ry0; cy <= ry1; cy++) {
        for (let cx = rx0; cx <= rx1; cx++) if (onScreen(view, cx, cy)) n++;
      }
      // A view this small draws in a few ms tile by tile, and chunk images would only cost memory.
      const tiles = ((cull.a1 - cull.a0) * (cull.b1 - cull.b0)) / 2;
      if (tiles < CACHE_MIN_TILES) {
        level = 0;
        return false;
      }
      // Most chunks the screen can touch, from its size (a chunk's images cover IMG_W x STAND_H px
      // round a diamond of 2 x 416 x 208 / 2 px): the level is decided from this, not from `n`.
      const z = view.zoom;
      const estimate = Math.ceil(
        (((view.w / z + IMG_W) * (view.h / z + STAND_H)) / (CHUNK * CHUNK * HALF_W * HALF_H * 2)) *
          1.05,
      );
      level = cache.levelFor(n, view.zoom * dpr, estimate);
      if (level === 0) return false;
      const wx0 = Math.max(rx0 - 1, -1);
      const wy0 = Math.max(ry0 - 1, -1);
      const wx1 = Math.min(rx1 + 1, count);
      const wy1 = Math.min(ry1 + 1, count);
      if (!cache.watch(wx0, wy0, wx1, wy1)) {
        level = 0;
        return false;
      }
      box.x0 = (rx0 - 1) * CHUNK;
      box.y0 = (ry0 - 1) * CHUNK;
      box.x1 = (rx1 + 2) * CHUNK - 1;
      box.y1 = (ry1 + 2) * CHUNK - 1;
      return true;
    },
    draw(c, view, dpr, env, put, covered, side, skip) {
      vis.length = 0;
      stands.length = 0;
      drawn = 0;
      cache.covered(covered, side);
      let sea: ReturnType<ChunkCache["sea"]> | undefined;
      for (let cy = ay0; cy <= ay1; cy++) {
        for (let cx = ax0; cx <= ax1; cx++) {
          if (!onScreen(view, cx, cy)) continue;
          if (cx >= -1 && cy >= -1 && cx <= count && cy <= count) {
            if (skip && cx >= 0 && cy >= 0 && skip.has(cy * 8192 + cx)) continue;
            vis.push(cache.entry(cx, cy));
            continue;
          }
          // Beyond the map and its ring: the sea, one picture for all of it.
          if (sea === undefined) sea = cache.sea(level);
          if (sea) {
            if (drawChunkImage(c, sea, view, cx, cy, FLAT_Y0, dpr)) drawn++;
          } else {
            byTile(c, view, cx, cy, env, put);
          }
        }
      }
      for (let i = 0; i < vis.length; i++) {
        const e = vis[i] as ChunkEntry;
        const img = cache.flat(e, level);
        if (img) {
          if (drawChunkImage(c, img, view, e.cx, e.cy, FLAT_Y0, dpr)) drawn++;
          continue;
        }
        byTile(c, view, e.cx, e.cy, env, put);
      }
      // Back to front: a chunk's tall things reach into the chunks in front of it, never behind.
      vis.sort(byDepth);
      for (let i = 0; i < vis.length; i++) {
        const e = vis[i] as ChunkEntry;
        if (!e.terrain) continue;
        const img = cache.stand(e, level);
        if (img) {
          if (drawChunkImage(c, img, view, e.cx, e.cy, STAND_Y0, dpr)) drawn++;
          stands.push(e);
          continue;
        }
        // Not ready: drawn from its list here, in its place among the chunks (so a tree at its
        // edge still goes under the trees of the chunk in front), and known to `near` and a tap.
        const live = cache.live(e);
        stands.push(e);
        scratch.length = 0;
        for (let j = 0; j < live.length; j++) scratch.push(live[j] as Standing);
        scratch.sort(bySort);
        const z = view.zoom;
        for (let j = 0; j < scratch.length; j++) {
          const d = scratch[j] as Standing;
          const dx = d.wx - view.x;
          const dy = d.wy - view.y;
          const sx = view.w / 2 + (dx - dy) * HALF_W * z;
          const sy = view.h / 2 + (dx + dy) * HALF_H * z - d.wz * z;
          if (sx < -REACH_SIDE * z || sx > view.w + REACH_SIDE * z) continue;
          if (sy < -REACH_DOWN * z || sy > view.h + REACH_UP * z) continue;
          put(c, d.sprite, sx, sy, z * d.zr);
        }
      }
      // The sprites after this are drawn smoothed, as in the per-tile path.
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = "high";
    },
  };
}
