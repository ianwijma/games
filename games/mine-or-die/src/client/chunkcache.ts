/**
 * The chunk cache: when the camera is far out, a frame draws a few big pictures instead of tens of
 * thousands of tile sprites. Each 16 x 16 tile chunk keeps two images,
 *
 *  - FLAT: its ground and water tiles (with a one tile bleed around it, so neighbours overlap and no
 *    seam shows),
 *  - STANDING: what stands on it (ore pebbles, trees, stumps, rock faces and caps) in the same
 *    back-to-front order and with the same sprites as the per-tile path (`standing.ts`),
 *
 * painted at exactly the screen's scale (zoom x pixel ratio), so a frame copies them pixel for pixel,
 * each in bands that skip the transparent corners. While the zoom is changing they are drawn scaled
 * and are painted again once it has been still (`levelFor`). Chunks beyond the map's edge share one
 * sea image.
 *
 * An image is painted again only when something that shows in it changed: a signature per chunk is
 * read each frame (ore emptied, trees cut, planted or grown a stage, the tiles buildings cover) and compared with
 * the one it was painted from. The signatures cost a few reads per chunk and allocate nothing. At
 * most `MAX_PAINTS` images (and about `PAINT_MS` ms) are painted per frame, so a pan or a zoom never
 * hitches; a chunk that is not ready is drawn tile by tile by the caller, or shows its older image.
 *
 * Nothing here needs a real canvas: it is given a `makeCanvas`, so tests count paints.
 */
import type { Sprite, Sprites } from "../art/sprites";
import type { ChunkTerrain } from "../gen";
import { WORLD } from "../tuning";
import { terrainOf, type WorldView } from "../world";
import { cullAB, newCull, rowSpan, type Span } from "./cull";
import { HALF_H, HALF_W, type View } from "./geometry";
import {
  createTileEnv,
  flatSpriteAt,
  type Standing,
  type StandingSink,
  standingAt,
  type TileEnv,
} from "./standing";
import type { TileReader, TileView } from "./terrain";

/** Below this zoom a frame draws chunk images. At 0.75 normal play's lowest zoom (0.7) is cached. */
export const CACHE_ZOOM = 0.75;

export const CHUNK = WORLD.chunk;
const TILES = CHUNK * CHUNK;

/**
 * An image's rectangle in px at zoom 1, relative to the chunk's north corner (the screen point of
 * tile (cx * 16, cy * 16)). Sideways it holds the tiles' bleed ring (26 px per tile) and a sprite's
 * half width; the flat one is short, the standing one reaches 120 px up for rock caps.
 */
export const IMG_X0 = -470;
export const IMG_W = 940;
export const FLAT_Y0 = -32;
export const FLAT_H = 488;
export const STAND_Y0 = -122;
export const STAND_H = 582;

/** Most images painted in a frame, and about how long (ms) the painting may take. */
export const MAX_PAINTS = 6;
export const PAINT_MS = 8;

/**
 * Bytes the images may hold (w * h * 4), measured with the renderer on a 1680 x 973 screen: at the
 * lowest play zoom (0.7, pixel ratio 1) about 38 chunks touch the screen and a chunk's two images
 * are 0.9 + 1.1 MB at the level 0.707 (77 MB in all), so 96 MB holds them with a little room to
 * pan; zoom 0.24 needs 19 MB.
 * Above a pixel ratio of 1.5 every image is 2 to 4 times as big, and 192 MB holds the same view one
 * level down (a little soft, see `levelFor`). Browsers keep canvases in GPU memory, which a phone has
 * less of than a laptop, but a phone's screen touches a third of the chunks; where the chunks do
 * not fit, the frame is drawn tile by tile as before.
 */
export const BUDGET_LOW = 96 * 1048576;
export const BUDGET_HIGH = 192 * 1048576;
/** Pixel ratios above this get the larger budget. */
const HIGH_DPR = 1.5;

const KIND_FLAT = 0;
const KIND_STAND = 1;

/** Bytes of an image of this kind at this level (device px per px at zoom 1). */
export const imageBytes = (kind: 0 | 1, level: number): number =>
  Math.ceil(IMG_W * level) * Math.ceil((kind === KIND_FLAT ? FLAT_H : STAND_H) * level) * 4;

/** Both images of a chunk. */
const perChunk = (level: number): number =>
  imageBytes(KIND_FLAT, level) + imageBytes(KIND_STAND, level);

/** An image is as good as new at the level asked for when it was painted at it. */
const usable = (have: number, want: number): boolean => Math.abs(have - want) <= want * 1e-3;

/**
 * Images are painted at exactly the scale of the screen (zoom x pixel ratio), so a frame copies
 * them pixel for pixel. A zoom that is changing (a pinch, the wheel) would need a new scale every
 * frame; the images are drawn scaled until the zoom has been still this long (ms).
 */
export const STEADY_MS = 150;
/** An image is drawn in bands this tall (its own px), each only as wide as what is painted in it. */
export const BAND_PX = 64;
/** While the zoom changes, the images' scale is taken up again when it is over budget and the zoom is this far (share) off it. */
const REBASE_STEP = 0.12;

export type MakeCanvas = (w: number, h: number) => HTMLCanvasElement | null;

const defaultCanvas: MakeCanvas = (w, h) => {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};

export interface ChunkImage {
  /** Null for a standing image with nothing on it. */
  canvas: HTMLCanvasElement | null;
  /** Device px per px at zoom 1. */
  level: number;
  bytes: number;
  /** Per band of `BAND_PX` rows: the first column and one past the last that has something painted. */
  bands?: Int16Array;
}

/** One chunk of the cache. Fields not about the world are read by `render.ts` and the tests. */
export interface ChunkEntry {
  cx: number;
  cy: number;
  key: string;
  /** The chunk's untouched terrain; null beyond the map's edge. */
  terrain: ChunkTerrain | null;
  /** Tile indices that hold ore. */
  ore: Uint8Array;
  flat: ChunkImage | null;
  stand: ChunkImage | null;
  /** The signatures the images were painted from. */
  flatSig: number;
  standOre: number;
  standTree: number;
  standCover: number;
  /** This frame's signatures, read once per frame, and the ore tiles that are empty now. */
  sigFrame: number;
  sigOre: number;
  sigTree: number;
  emptied: Uint8Array;
  nEmptied: number;
  /** What the standing image holds, by tile: `start[i]..start[i + 1]` index `list`. */
  list: Standing[];
  start: Uint16Array;
  /** 1 where a tile has something tall standing. */
  tall: Uint8Array;
  /** The same three, the next ones: built here while an image is painted, swapped in when it is. */
  nextList: Standing[];
  nextStart: Uint16Array;
  nextTall: Uint8Array;
  /** The frame a tile's statics were last put on the frame's list (see `near`). */
  stamp: Uint32Array;
  /** The frame the standing image was drawn in; `near` only reads chunks that were. */
  standFrame: number;
  /** The frame this chunk was last asked for, for the LRU. */
  used: number;
  /** How many times each image has been painted. */
  flatPaints: number;
  standPaints: number;
}

export interface ChunkCacheOptions {
  makeCanvas?: MakeCanvas;
  now?: () => number;
  budget?: number;
  maxPaints?: number;
}

export interface ChunkCache {
  /** Bytes in images, and how many images; read by the perf recorder. */
  readonly bytes: number;
  readonly images: number;
  /** Images painted this frame and in all. */
  readonly painted: number;
  readonly paintedTotal: number;
  /** Starts a frame: everything is dropped when the world or the sprites are not the ones painted from. */
  begin(world: WorldView, sprites: Sprites, dpr: number): void;
  /** The chunks (inclusive) that frame's cover is counted for; false when the range is too big. */
  watch(cx0: number, cy0: number, cx1: number, cy1: number): boolean;
  /** A building covers tile (x, y): nothing stands there. Call for every covered tile of the frame. */
  cover(x: number, y: number): void;
  /** Tells the painter which tiles are covered (`y * side + x`). */
  covered(set: ReadonlySet<number>, side: number): void;
  /** The entry of a chunk, made when missing. */
  entry(cx: number, cy: number): ChunkEntry;
  /**
   * The level (device px per px at zoom 1) to paint and draw at, or 0 when the chunks asked for do
   * not fit the budget. `want` is zoom x pixel ratio; `chunks` how many the frame draws and
   * `estimate` how many the screen can touch at most (the level is decided from that, so it does
   * not flip as the camera pans). It follows `want` once that has been still for `STEADY_MS`.
   */
  levelFor(chunks: number, want: number, estimate?: number): number;
  /** The flat image to draw: current, else an older one, else null (draw the tiles). */
  flat(e: ChunkEntry, level: number): ChunkImage | null;
  /** The standing image to draw, likewise. */
  stand(e: ChunkEntry, level: number): ChunkImage | null;
  /**
   * For a chunk with no standing image to draw: makes `e.list` what stands on it now, so the caller
   * can draw it itself in its place and `near` can still find it. Returns the list.
   */
  live(e: ChunkEntry): readonly Standing[];
  /** The shared sea image. */
  sea(level: number): ChunkImage | null;
  /**
   * Hands `emit` every standing thing that a sprite in this screen rectangle could be drawn under
   * or over: what the cache drew into the chunks near it, to be drawn again on top (sorted with the
   * moving things). `kd` is the depth of what is in the rectangle (`-Infinity` for things that lie
   * on the ground, under everything); `all` asks for pebbles and stumps too, not just tall things.
   */
  near(
    view: View,
    left: number,
    top: number,
    right: number,
    bottom: number,
    kd: number,
    all: boolean,
    emit: (d: Standing) => void,
  ): number;
  /**
   * Call after every `near` of the frame. A static drawn again covers what the images drew in front
   * of it where they overlap, so each static in front of one that is drawn again, and overlapping
   * it, is handed to `emit` too, until nothing more is (or `CLOSE_CAP`). Returns how many it added.
   */
  close(view: View, emit: (d: Standing) => void): number;
  /** Lets go of every image (nothing has been drawn from them for a while). */
  drop(): void;
  /** The frame number (the stamp `near` leaves). */
  readonly frame: number;
  /** Tiles `near` looked at this frame. */
  readonly looked: number;
}

/**
 * How far a standing sprite reaches around its tile's corner, px at zoom 1: sideways (with the
 * jitter of a tree), up (a rock cap) and down.
 */
const STATIC_SIDE = 50;
const STATIC_UP = 100;
const STATIC_DOWN = 38;
/**
 * Most statics `close` follows in a frame. A static drawn again on top of the images covers whatever
 * overlaps it from the images, so what is in front of it and overlaps it is drawn again too, and so
 * on; a forest is one connected thing, so this stops it (the rest stay as the images drew them).
 */
export const CLOSE_CAP = 2500;
/** Cover counts are kept for at most this many chunks of the frame's range. */
const MAX_GRID = 4096;

const entryId = (cx: number, cy: number): number => (cy + 2) * 8192 + (cx + 2);

export function createChunkCache(reader: TileReader, options: ChunkCacheOptions = {}): ChunkCache {
  const makeCanvas = options.makeCanvas ?? defaultCanvas;
  const now = options.now ?? (() => (typeof performance !== "undefined" ? performance.now() : 0));
  const maxPaints = options.maxPaints ?? MAX_PAINTS;
  let budget = options.budget ?? BUDGET_LOW;
  const entries = new Map<number, ChunkEntry>();
  let world: WorldView | null = null;
  let sprites: Sprites | null = null;
  let env: TileEnv | null = null;
  let seed = Number.NaN;
  let side = 0;
  let plenty = "";
  let frame = 0;
  let bytes = 0;
  let images = 0;
  let painted = 0;
  let paintedTotal = 0;
  let deadline = 0;
  // The level images are painted at, the zoom it was chosen for, and when the zoom last changed.
  let base = 0;
  let baseWant = 0;
  let lastWant = 0;
  let changedAt = Number.NEGATIVE_INFINITY;
  let sea: ChunkImage | null = null;
  let coveredSet: ReadonlySet<number> = new Set();
  let coveredSide = 0;
  const tile: TileView = { ground: 0, ore: 0, tree: false, stump: false, young: 0 };
  let looked = 0;
  // Cover counts per chunk of the frame's range.
  const grid = new Int32Array(MAX_GRID);
  let gx0 = 0;
  let gy0 = 0;
  let gw = 0;
  let gh = 0;
  const tmpCull = newCull();
  const span: Span = { x0: 0, x1: 0 };
  /** What `near` handed over this frame, for `close` to follow. */
  const queue: Standing[] = [];

  const release = (img: ChunkImage | null): void => {
    if (!img) return;
    bytes -= img.bytes;
    images--;
    // A canvas keeps its pixels until it is resized or collected: let go now.
    if (img.canvas) {
      img.canvas.width = 0;
      img.canvas.height = 0;
    }
  };

  const clear = (): void => {
    for (const e of entries.values()) {
      release(e.flat);
      release(e.stand);
    }
    entries.clear();
    release(sea);
    sea = null;
    base = 0;
  };

  const readSigs = (e: ChunkEntry): void => {
    if (e.sigFrame === frame) return;
    e.sigFrame = frame;
    let ore = 0;
    let tree = 0;
    let gone = 0;
    const delta = (world as WorldView).chunks[e.key];
    if (delta && e.terrain) {
      // Ore only shows once it is gone: the tint of the tile and its pebble.
      const taken = delta.taken;
      if (taken) {
        const amount = e.terrain.amount;
        const list = e.ore;
        for (let n = 0; n < list.length; n++) {
          const i = list[n] as number;
          const t = taken[i];
          if (t !== undefined && (amount[i] as number) - t <= 0) {
            ore = (ore + Math.imul(i + 1, 0x9e3779b1)) | 0;
            e.emptied[gone++] = i;
          }
        }
      }
      // Trees: cut (0), full (1) and young (2 and 3, the two stages). The signature depends on the
      // order, so two changes (one tree going 2 to 3, another 1 to 0) cannot cancel out.
      const trees = delta.trees;
      if (trees) {
        for (let i = 0; i < TILES; i++) {
          const v = trees[i];
          if (v !== undefined) tree = (Math.imul(tree, 31) + i * 4 + v + 1) | 0;
        }
      }
    }
    e.sigOre = ore;
    e.sigTree = tree;
    e.nEmptied = gone;
  };

  const coverOf = (e: ChunkEntry): number => {
    const gx = e.cx - gx0;
    const gy = e.cy - gy0;
    if (gx < 0 || gy < 0 || gx >= gw || gy >= gh) return 0;
    return grid[gy * gw + gx] as number;
  };

  /**
   * The flat image shows the ground tint of its tiles and of the one tile ring around it: its own
   * emptied ore, and that of the neighbours' tiles that lie in the ring (their edge row or column).
   */
  const flatSigOf = (e: ChunkEntry): number => {
    readSigs(e);
    let s = e.sigOre;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const n = entries.get(entryId(e.cx + dx, e.cy + dy));
        if (!n) continue;
        readSigs(n);
        for (let j = 0; j < n.nEmptied; j++) {
          const i = n.emptied[j] as number;
          const lx = i % CHUNK;
          const ly = (i - lx) / CHUNK;
          // The ring takes the neighbour's column or row that faces this chunk.
          if (dx === -1 && lx !== CHUNK - 1) continue;
          if (dx === 1 && lx !== 0) continue;
          if (dy === -1 && ly !== CHUNK - 1) continue;
          if (dy === 1 && ly !== 0) continue;
          s = (s + Math.imul(i + 1 + (dx + 1) * 256 + (dy + 1) * 1024, 0x27d4eb2f)) | 0;
        }
      }
    }
    return s;
  };

  /** Makes room for `need` more bytes by dropping the images least recently used and not used this frame. */
  const makeRoom = (need: number): boolean => {
    while (bytes + need > budget) {
      let victim: ChunkEntry | null = null;
      for (const e of entries.values()) {
        if (e.used === frame || (!e.flat && !e.stand)) continue;
        if (!victim || e.used < victim.used) victim = e;
      }
      if (!victim) return false;
      release(victim.flat);
      release(victim.stand);
      victim.flat = null;
      victim.stand = null;
    }
    return true;
  };

  const canPaint = (): boolean => {
    if (painted >= maxPaints) return false;
    if (painted > 0 && now() > deadline) return false;
    return true;
  };

  const startPaint = (): void => {
    if (painted === 0) deadline = now() + PAINT_MS;
    painted++;
    paintedTotal++;
  };

  /** Room for an image of this kind in place of `replacing`. */
  const reserve = (kind: 0 | 1, level: number, replacing: ChunkImage | null): boolean =>
    makeRoom(imageBytes(kind, level) - (replacing ? replacing.bytes : 0));

  /** An image being painted: its context, scale, where its corner is, and the bands that get filled. */
  interface Pen {
    img: ChunkImage;
    c: CanvasRenderingContext2D;
    level: number;
    ox: number;
    oy: number;
    w: number;
    h: number;
  }

  const surface = (kind: 0 | 1, level: number): Pen | null => {
    const w = Math.ceil(IMG_W * level);
    const h = Math.ceil((kind === KIND_FLAT ? FLAT_H : STAND_H) * level);
    const canvas = makeCanvas(w, h);
    const c = canvas?.getContext("2d");
    if (!canvas || !c) return null;
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    const bands = new Int16Array(Math.ceil(h / BAND_PX) * 2);
    for (let b = 0; b < bands.length; b += 2) {
      bands[b] = 32767;
      bands[b + 1] = -1;
    }
    const oy = kind === KIND_FLAT ? FLAT_Y0 : STAND_Y0;
    return { img: { canvas, level, bytes: w * h * 4, bands }, c, level, ox: IMG_X0, oy, w, h };
  };

  /**
   * Puts a sprite at (ux, uy) px at zoom 1 (relative to the chunk's corner) on its whole image px, and
   * notes which columns of which bands it touched.
   */
  const putAt = (p: Pen, s: Sprite, ux: number, uy: number, zs: number): void => {
    const px = (ux - s.ax * zs - p.ox) * p.level;
    const py = (uy - s.ay * zs - p.oy) * p.level;
    const x0 = Math.round(px);
    const y0 = Math.round(py);
    const x1 = Math.round(px + s.w * zs * p.level);
    const y1 = Math.round(py + s.h * zs * p.level);
    p.c.drawImage(s.canvas, x0, y0, x1 - x0, y1 - y0);
    const bands = p.img.bands as Int16Array;
    const left = Math.max(0, x0);
    const right = Math.min(p.w, x1);
    const top = Math.max(0, y0);
    const bottom = Math.min(p.h, y1);
    if (right <= left || bottom <= top) return;
    for (let b = Math.floor(top / BAND_PX); b <= Math.floor((bottom - 1) / BAND_PX); b++) {
      if (left < (bands[2 * b] as number)) bands[2 * b] = left;
      if (right > (bands[2 * b + 1] as number)) bands[2 * b + 1] = right;
    }
  };

  const paintFlat = (e: ChunkEntry, level: number, sig: number): ChunkImage | null => {
    if (!reserve(KIND_FLAT, level, e.flat)) return null;
    const made = surface(KIND_FLAT, level);
    if (!made) return null;
    startPaint();
    const img = made.img;
    const x0 = e.cx * CHUNK;
    const y0 = e.cy * CHUNK;
    const en = env as TileEnv;
    for (let ty = -1; ty <= CHUNK; ty++) {
      for (let tx = -1; tx <= CHUNK; tx++) {
        const x = x0 + tx;
        const y = y0 + ty;
        reader.tile(x, y, tile);
        const s = flatSpriteAt(en, x, y, tile);
        if (s) putAt(made, s, (tx - ty) * HALF_W, (tx + ty) * HALF_H, 1);
      }
    }
    release(e.flat);
    e.flat = img;
    e.flatSig = sig;
    e.flatPaints++;
    bytes += img.bytes;
    images++;
    return img;
  };

  /** What stands on each tile of a chunk now, into the three arrays (an entry's lists, or its next). */
  const buildList = (
    e: ChunkEntry,
    list: Standing[],
    start: Uint16Array,
    tall: Uint8Array,
  ): void => {
    const x0 = e.cx * CHUNK;
    const y0 = e.cy * CHUNK;
    const en = env as TileEnv;
    list.length = 0;
    tall.fill(0);
    const sink: StandingSink = (kind, k, pri, x, sprite, wx, wy, wz, zr, isTall, tx, ty) => {
      list.push({ kind, k, pri, x, sprite, wx, wy, wz, zr, tall: isTall, tx, ty });
      if (isTall) tall[(ty - y0) * CHUNK + (tx - x0)] = 1;
    };
    for (let ty = 0; ty < CHUNK; ty++) {
      for (let tx = 0; tx < CHUNK; tx++) {
        start[ty * CHUNK + tx] = list.length;
        const x = x0 + tx;
        const y = y0 + ty;
        reader.tile(x, y, tile);
        standingAt(en, x, y, tile, coveredSet.has(y * coveredSide + x), sink);
      }
    }
    start[TILES] = list.length;
  };

  const paintStand = (e: ChunkEntry, level: number): ChunkImage | null => {
    if (!reserve(KIND_STAND, level, e.stand)) return null;
    startPaint();
    const x0 = e.cx * CHUNK;
    const y0 = e.cy * CHUNK;
    // Built apart from the lists the drawn image goes with: they are swapped in only once the new
    // image exists, so what `near` finds is always what the image on the screen shows.
    const list = e.nextList;
    buildList(e, list, e.nextStart, e.nextTall);
    // Nothing stands here (water, bare ground, or all of it under buildings): no canvas to keep.
    let img: ChunkImage = { canvas: null, level, bytes: 0 };
    if (list.length > 0) {
      const made = surface(KIND_STAND, level);
      if (!made) return null;
      img = made.img;
      // Back to front, as the frame sorts them.
      const sorted = list.slice().sort((a, b) => a.k - b.k || a.pri - b.pri || a.x - b.x);
      for (const d of sorted) {
        const rx = d.wx - x0;
        const ry = d.wy - y0;
        putAt(made, d.sprite, (rx - ry) * HALF_W, (rx + ry) * HALF_H - d.wz, d.zr);
      }
    }
    [e.list, e.nextList] = [e.nextList, e.list];
    [e.start, e.nextStart] = [e.nextStart, e.start];
    [e.tall, e.nextTall] = [e.nextTall, e.tall];
    release(e.stand);
    e.stand = img;
    e.standOre = e.sigOre;
    e.standTree = e.sigTree;
    e.standCover = coverOf(e);
    e.standPaints++;
    bytes += img.bytes;
    images++;
    return img;
  };

  const cache: ChunkCache = {
    get bytes() {
      return bytes;
    },
    get images() {
      return images;
    },
    get painted() {
      return painted;
    },
    get paintedTotal() {
      return paintedTotal;
    },
    get frame() {
      return frame;
    },
    get looked() {
      return looked;
    },
    drop: clear,
    begin(w, s, dpr) {
      if (
        w.seed !== seed ||
        w.settings.side !== side ||
        w.settings.orePlenty !== plenty ||
        s !== sprites
      ) {
        clear();
        seed = w.seed;
        side = w.settings.side;
        plenty = w.settings.orePlenty;
        sprites = s;
        env = createTileEnv(reader, s);
      }
      world = w;
      budget = options.budget ?? (dpr > HIGH_DPR ? BUDGET_HIGH : BUDGET_LOW);
      frame++;
      painted = 0;
      looked = 0;
      queue.length = 0;
    },
    watch(cx0, cy0, cx1, cy1) {
      gx0 = cx0;
      gy0 = cy0;
      gw = cx1 - cx0 + 1;
      gh = cy1 - cy0 + 1;
      if (gw <= 0 || gh <= 0 || gw * gh > MAX_GRID) {
        gw = 0;
        gh = 0;
        return false;
      }
      grid.fill(0, 0, gw * gh);
      return true;
    },
    cover(x, y) {
      const cx = Math.floor(x / CHUNK);
      const cy = Math.floor(y / CHUNK);
      const gx = cx - gx0;
      const gy = cy - gy0;
      if (gx < 0 || gy < 0 || gx >= gw || gy >= gh) return;
      const i = (y - cy * CHUNK) * CHUNK + (x - cx * CHUNK);
      const at = gy * gw + gx;
      grid[at] = ((grid[at] as number) + Math.imul(i + 1, 0x9e3779b1)) | 0;
    },
    covered(set, s) {
      coveredSet = set;
      coveredSide = s;
    },
    entry(cx, cy) {
      const id = entryId(cx, cy);
      let e = entries.get(id);
      if (e) return e;
      if (entries.size > 4000) {
        for (const [k, v] of entries) {
          if (!v.flat && !v.stand && v.used < frame - 60) entries.delete(k);
        }
      }
      const w = world as WorldView;
      const inMap =
        cx >= 0 && cy >= 0 && cx < w.settings.side / CHUNK && cy < w.settings.side / CHUNK;
      const terrain = inMap ? terrainOf(w, cx, cy) : null;
      // The tiles that hold ore (overlay 1 to 4).
      const holds: number[] = [];
      if (terrain) {
        for (let i = 0; i < TILES; i++) {
          const o = terrain.overlay[i] as number;
          if (o >= 1 && o <= 4) holds.push(i);
        }
      }
      const ore = Uint8Array.from(holds);
      e = {
        cx,
        cy,
        key: `${cx},${cy}`,
        terrain,
        ore,
        flat: null,
        stand: null,
        flatSig: 0,
        standOre: 0,
        standTree: 0,
        standCover: 0,
        sigFrame: -1,
        sigOre: 0,
        sigTree: 0,
        emptied: new Uint8Array(TILES),
        nEmptied: 0,
        list: [],
        start: new Uint16Array(TILES + 1),
        tall: new Uint8Array(TILES),
        nextList: [],
        nextStart: new Uint16Array(TILES + 1),
        nextTall: new Uint8Array(TILES),
        stamp: new Uint32Array(TILES),
        standFrame: -1,
        used: frame,
        flatPaints: 0,
        standPaints: 0,
      };
      entries.set(id, e);
      return e;
    },
    levelFor(chunks, want, estimate = chunks) {
      const t = now();
      if (Math.abs(want - lastWant) > want * 1e-4) {
        lastWant = want;
        changedAt = t;
      }
      // The scale images are painted at follows the zoom once it has been still for a moment; while
      // it changes (a pinch, the wheel) the images there are drawn scaled and nothing is painted.
      // The exception is zooming out: at the old scale the chunks that come into view no longer fit
      // the budget (their number grows as the square of the zoom shrinks), and the frame would fall
      // back to tiles. Then the scale is taken up again once the zoom has moved a good way from it.
      const outgrown =
        base !== 0 &&
        chunks * perChunk(base) > budget * 0.9 &&
        Math.abs(want - baseWant) > want * REBASE_STEP;
      if (
        base === 0 ||
        outgrown ||
        (Math.abs(want - baseWant) > want * 1e-4 && t - changedAt >= STEADY_MS)
      ) {
        // Every visible chunk must fit, or each frame would paint what the last dropped: the
        // exact scale, else one step below it (drawn bigger, a little soft), else not at all.
        // Decided from how many chunks the screen can touch, so panning does not flip it.
        let pick = want;
        if (estimate * perChunk(pick) > budget * 0.9) pick = want / Math.SQRT2;
        if (estimate * perChunk(pick) > budget * 0.9) {
          base = 0;
          return 0;
        }
        base = pick;
        baseWant = want;
      }
      return chunks * perChunk(base) > budget * 0.9 ? 0 : base;
    },
    flat(e, level) {
      e.used = frame;
      const sig = flatSigOf(e);
      const have = e.flat;
      if (have && e.flatSig === sig && usable(have.level, level)) return have;
      if (!canPaint()) return have;
      return paintFlat(e, level, sig) ?? have;
    },
    stand(e, level) {
      e.used = frame;
      readSigs(e);
      const cov = coverOf(e);
      const have = e.stand;
      if (
        have &&
        e.standOre === e.sigOre &&
        e.standTree === e.sigTree &&
        e.standCover === cov &&
        usable(have.level, level)
      ) {
        e.standFrame = frame;
        return have;
      }
      if (!canPaint()) {
        if (have) e.standFrame = frame;
        return have;
      }
      const img = paintStand(e, level) ?? have;
      if (img) e.standFrame = frame;
      return img;
    },
    live(e) {
      // No image under it: the list is for what the caller draws itself, from the same data.
      buildList(e, e.list, e.start, e.tall);
      e.standFrame = frame;
      return e.list;
    },
    sea(level) {
      if (sea && usable(sea.level, level)) return sea;
      // The one image every sea chunk shares: not counted against the per-frame paints.
      if (!reserve(KIND_FLAT, level, sea)) return sea;
      const made = surface(KIND_FLAT, level);
      if (!made) return sea;
      const img = made.img;
      const en = env as TileEnv;
      const water = en.water;
      for (let ty = -1; ty <= CHUNK; ty++) {
        for (let tx = -1; tx <= CHUNK; tx++) {
          // Open water far from any shore: the tint from a tile hash, as the tiles beyond the edge have.
          const hh = hashOf(tx + 4096, ty + 4096);
          water.shallow = false;
          water.variant = hh <= 0.5 ? 0 : hh < 0.6 ? 1 : 2;
          const s = en.sprites.water(water);
          if (s) putAt(made, s, (tx - ty) * HALF_W, (tx + ty) * HALF_H, 1);
        }
      }
      release(sea);
      sea = img;
      bytes += img.bytes;
      images++;
      return img;
    },
    near(view, left, top, right, bottom, kd, all, emit) {
      return scan(view, left, top, right, bottom, kd, all, null, emit);
    },
    close(view, emit) {
      const z = view.zoom;
      let added = 0;
      // The queue grows as `scan` finds more: this walks it to its end.
      for (let i = 0; i < queue.length && i < CLOSE_CAP; i++) {
        const s = queue[i] as Standing;
        const zs = z * s.zr;
        const dx = s.wx - view.x;
        const dy = s.wy - view.y;
        const sx = view.w / 2 + (dx - dy) * HALF_W * z;
        const sy = view.h / 2 + (dx + dy) * HALF_H * z - s.wz * z;
        const left = sx - s.sprite.ax * zs;
        const top = sy - s.sprite.ay * zs;
        const right = left + s.sprite.w * zs;
        const bottom = top + s.sprite.h * zs;
        added += scan(view, left, top, right, bottom, s.k, true, s, emit);
      }
      return added;
    },
  };

  /**
   * The statics of drawn chunks that a screen rectangle can touch. With `after` it is the closing
   * step: only tiles with a static that is drawn after `after` and whose own box overlaps the
   * rectangle (exactly, not by the margins), and all of such a tile's statics. Everything handed over
   * is put on `queue` for `close`.
   */
  function scan(
    view: View,
    left: number,
    top: number,
    right: number,
    bottom: number,
    kd: number,
    all: boolean,
    after: Standing | null,
    emit: (d: Standing) => void,
  ): number {
    const z = view.zoom;
    const su = HALF_W * z;
    const sv = HALF_H * z;
    const a0 = (left - STATIC_SIDE * z - view.w / 2) / su;
    const a1 = (right + STATIC_SIDE * z - view.w / 2) / su;
    let b0 = (top - STATIC_DOWN * z - view.h / 2) / sv;
    const b1 = (bottom + STATIC_UP * z - view.h / 2) / sv;
    // What is drawn after the thing: its depth, less the most a standing thing's depth is above its tile's.
    if (kd > Number.NEGATIVE_INFINITY) b0 = Math.max(b0, kd - 2 - view.x - view.y);
    const c = cullAB(view, a0, a1, b0, b1, tmpCull);
    let emitted = 0;
    let lastId = -1;
    let last: ChunkEntry | undefined;
    for (let y = c.y0; y <= c.y1; y++) {
      if (!rowSpan(view, c, y, span)) continue;
      const cy = Math.floor(y / CHUNK);
      const ty = y - cy * CHUNK;
      for (let x = span.x0; x <= span.x1; x++) {
        looked++;
        const cx = Math.floor(x / CHUNK);
        const id = entryId(cx, cy);
        if (id !== lastId) {
          lastId = id;
          last = entries.get(id);
        }
        const e = last;
        if (!e || e.standFrame !== frame) continue;
        const i = ty * CHUNK + (x - cx * CHUNK);
        const from = e.start[i] as number;
        const to = e.start[i + 1] as number;
        if (to === from || (!all && e.tall[i] === 0) || e.stamp[i] === frame) continue;
        if (after) {
          let hit = false;
          for (let j = from; j < to && !hit; j++) {
            const d = e.list[j] as Standing;
            if ((d.k - after.k || d.pri - after.pri || d.x - after.x) <= 0) continue;
            const zs = z * d.zr;
            const dx = d.wx - view.x;
            const dy = d.wy - view.y;
            const sx = view.w / 2 + (dx - dy) * su;
            const sy = view.h / 2 + (dx + dy) * sv - d.wz * z;
            const l = sx - d.sprite.ax * zs;
            const t = sy - d.sprite.ay * zs;
            hit =
              l < right && l + d.sprite.w * zs > left && t < bottom && t + d.sprite.h * zs > top;
          }
          if (!hit) continue;
        }
        e.stamp[i] = frame;
        for (let j = from; j < to; j++) {
          const d = e.list[j] as Standing;
          if (all || d.tall) {
            queue.push(d);
            emit(d);
            emitted++;
          }
        }
      }
    }
    return emitted;
  }
  return cache;
}

/** A hash like the art's `H`, for tiles of the shared sea image. */
function hashOf(x: number, y: number): number {
  let h = Math.imul(x + 101, 374761393) ^ Math.imul(y + 211, 668265263) ^ Math.imul(10, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Where an image goes on the screen: whole device pixels, so neighbours do not shimmer against each
 * other as the camera moves. `y0` and `h` are the image's top and height at zoom 1 (`FLAT_Y0` or
 * `STAND_Y0`). Returns false when none of it is on the screen.
 */
export function drawChunkImage(
  c: CanvasRenderingContext2D,
  img: ChunkImage,
  view: View,
  cx: number,
  cy: number,
  y0: number,
  dpr: number,
): boolean {
  const canvas = img.canvas;
  if (!canvas) return false;
  const z = view.zoom;
  const dx = cx * CHUNK - view.x;
  const dy = cy * CHUNK - view.y;
  const left = (view.w / 2 + (dx - dy) * HALF_W * z + IMG_X0 * z) * dpr;
  const top = (view.h / 2 + (dx + dy) * HALF_H * z + y0 * z) * dpr;
  // Device px per image px: 1 when the image was painted for this zoom (a plain copy, no filter).
  const k = (z * dpr) / img.level;
  const exact = Math.abs(k - 1) < 1e-3;
  const kk = exact ? 1 : k;
  const L0 = exact ? Math.round(left) : left;
  const T0 = exact ? Math.round(top) : top;
  const devW = view.w * dpr;
  const devH = view.h * dpr;
  if (L0 + canvas.width * kk <= 0 || T0 + canvas.height * kk <= 0 || L0 >= devW || T0 >= devH) {
    return false;
  }
  c.imageSmoothingEnabled = !exact;
  if (!exact) c.imageSmoothingQuality = "low";
  const bands = img.bands;
  const w = canvas.width;
  const h = canvas.height;
  if (!bands) {
    const x0 = Math.round(L0);
    const y0d = Math.round(T0);
    c.drawImage(
      canvas,
      x0 / dpr,
      y0d / dpr,
      (Math.round(L0 + w * kk) - x0) / dpr,
      (Math.round(T0 + h * kk) - y0d) / dpr,
    );
    return true;
  }
  // Only the bands that hold something, and in each only the columns that do: an image is a
  // rectangle round a diamond, and its transparent corners cost as much to blend as its pixels.
  for (let b = 0; b < bands.length / 2; b++) {
    const bx0 = bands[2 * b] as number;
    const bx1 = bands[2 * b + 1] as number;
    if (bx1 <= bx0) continue;
    const sy = b * BAND_PX;
    const sh = Math.min(BAND_PX, h - sy);
    const dy0 = Math.round(T0 + sy * kk);
    const dy1 = Math.round(T0 + (sy + sh) * kk);
    if (dy1 <= 0 || dy0 >= devH) continue;
    const dx0 = Math.round(L0 + bx0 * kk);
    const dx1 = Math.round(L0 + bx1 * kk);
    if (dx1 <= 0 || dx0 >= devW) continue;
    c.drawImage(
      canvas,
      bx0,
      sy,
      bx1 - bx0,
      sh,
      dx0 / dpr,
      dy0 / dpr,
      (dx1 - dx0) / dpr,
      (dy1 - dy0) / dpr,
    );
  }
  return true;
}
