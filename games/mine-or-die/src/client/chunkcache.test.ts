/**
 * The chunk cache without a canvas: images are fake canvases and every paint is counted, so the
 * tests can say which chunks were painted again after a change and which were left alone.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { H } from "../art/draw";
import type { Sprite, Sprites } from "../art/sprites";
import { OVERLAY_TREE } from "../gen";
import { terrainOf, type WorldView } from "../world";
import {
  BAND_PX,
  CHUNK,
  type ChunkCache,
  type ChunkCacheOptions,
  type ChunkEntry,
  CLOSE_CAP,
  createChunkCache,
  drawChunkImage,
  imageBytes,
  MAX_PAINTS,
  STAND_Y0,
  STEADY_MS,
} from "./chunkcache";
import { createChunkFrame, type TileBox } from "./chunkframe";
import { cullOf, newCull } from "./cull";
import type { View } from "./geometry";
import { perfStats } from "./perfstats";
import { createTileEnv, type Standing } from "./standing";
import { createTileReader, type TileReader } from "./terrain";

const SIDE = 128;
const world = (): WorldView => ({
  seed: 1,
  settings: { side: SIDE, orePlenty: "normal" },
  chunks: {},
});

/** Sprites that are 10 x 10 boxes (or `size`): every getter answers one, the same for the same arguments. */
function fakeSprites(size: readonly [number, number, number, number] = [10, 10, 5, 8]): Sprites {
  const made = new Map<string, Sprite>();
  const sprite = (name: string, args: unknown[]): Sprite => {
    // Called for every tile of every frame: no `JSON.stringify` for the numbers.
    let key = name;
    for (const a of args) key += `:${typeof a === "number" ? a : JSON.stringify(a)}`;
    let s = made.get(key);
    if (!s) {
      const canvas = {} as HTMLCanvasElement;
      const [w, h, ax, ay] = size;
      s = { canvas, w, h, ax, ay, scale: 1, solid: () => true };
      made.set(key, s);
    }
    return s;
  };
  const getters = new Map<string, (...args: unknown[]) => Sprite>();
  return new Proxy({} as Sprites, {
    get: (_t, name) => {
      const n = String(name);
      let fn = getters.get(n);
      if (!fn) {
        fn = (...args: unknown[]) => sprite(n, args);
        getters.set(n, fn);
      }
      return fn;
    },
  });
}

/** A context that counts the pictures put on it. */
function fakeContext(count: { draws: number }): CanvasRenderingContext2D {
  return new Proxy(
    {},
    {
      get: (_t, name) => (name === "drawImage" ? () => count.draws++ : () => undefined),
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
}

interface Rig {
  cache: ChunkCache;
  reader: TileReader;
  sprites: Sprites;
  /** Pictures put on chunk images. */
  painted: { draws: number };
  canvases: number;
}

function rig(options: ChunkCacheOptions = {}): Rig {
  const reader = createTileReader();
  const painted = { draws: 0 };
  const r: Rig = {
    cache: null as unknown as ChunkCache,
    reader,
    sprites: fakeSprites(),
    painted,
    canvases: 0,
  };
  r.cache = createChunkCache(reader, {
    makeCanvas: (w, h) => {
      r.canvases++;
      const c = { width: w, height: h, getContext: () => fakeContext(painted) };
      return c as unknown as HTMLCanvasElement;
    },
    maxPaints: 1000,
    // The clock stands still: painting is paced by the count here, never by how fast the machine is.
    now: () => 0,
    ...options,
  });
  return r;
}

/** One frame over the chunks, as `render.ts` does: begin, count the cover, then ask for the images. */
function frame(
  r: Rig,
  w: WorldView,
  chunks: readonly (readonly [number, number])[],
  covers: readonly (readonly [number, number])[] = [],
  level = 1,
): void {
  r.reader.begin(w);
  r.cache.begin(w, r.sprites, 1);
  const xs = chunks.map(([cx]) => cx);
  const ys = chunks.map(([, cy]) => cy);
  r.cache.watch(Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1);
  for (const [x, y] of covers) r.cache.cover(x, y);
  r.cache.covered(new Set(covers.map(([x, y]) => y * SIDE + x)), SIDE);
  for (const [cx, cy] of chunks) {
    const e = r.cache.entry(cx, cy);
    r.cache.flat(e, level);
    r.cache.stand(e, level);
  }
}

/** How often each chunk's flat and standing images have been painted: "cx,cy" -> [flat, stand]. */
function paints(r: Rig, chunks: readonly (readonly [number, number])[]): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const [cx, cy] of chunks) {
    const e = r.cache.entry(cx, cy);
    out[`${cx},${cy}`] = [e.flatPaints, e.standPaints];
  }
  return out;
}

const BLOCK: (readonly [number, number])[] = [];
for (let cy = 3; cy <= 5; cy++) for (let cx = 3; cx <= 5; cx++) BLOCK.push([cx, cy]);
const MIDDLE = "4,4";

/** The first tile of chunk (4, 4) where `pick` holds, not on the chunk's edge. */
function inMiddle(w: WorldView, pick: (overlay: number, amount: number) => boolean) {
  const t = terrainOf(w, 4, 4);
  for (let i = 0; i < CHUNK * CHUNK; i++) {
    const lx = i % CHUNK;
    const ly = (i - lx) / CHUNK;
    if (lx < 2 || lx > CHUNK - 3 || ly < 2 || ly > CHUNK - 3) continue;
    if (pick(t.overlay[i] as number, t.amount[i] as number)) {
      return { i, x: 4 * CHUNK + lx, y: 4 * CHUNK + ly, amount: t.amount[i] as number };
    }
  }
  throw new Error("no such tile in chunk 4,4 of this seed");
}

afterEach(() => vi.unstubAllGlobals());

describe("the scale images are painted at", () => {
  it("is exactly the screen's scale, and stays put while the zoom is changing", () => {
    let t = 0;
    const r = rig({ now: () => t });
    expect(r.cache.levelFor(10, 0.7)).toBeCloseTo(0.7, 9);
    // A pinch: the zoom moves every frame; the images stay as painted and are drawn scaled.
    for (const want of [0.68, 0.64, 0.6, 0.55, 0.5]) {
      t += 16;
      expect(r.cache.levelFor(10, want)).toBeCloseTo(0.7, 9);
    }
    // Still, but not for long enough.
    t += STEADY_MS - 20;
    expect(r.cache.levelFor(10, 0.5)).toBeCloseTo(0.7, 9);
    // Still for STEADY_MS: the images follow.
    t += 20;
    expect(r.cache.levelFor(10, 0.5)).toBeCloseTo(0.5, 9);
    // And do not move again for a zoom that is the same.
    t += 1000;
    expect(r.cache.levelFor(10, 0.5)).toBeCloseTo(0.5, 9);
  });

  it("is one step below the screen's when the exact scale would not fit the budget", () => {
    const r = rig({ budget: 12 * 1048576 });
    // Four chunks of both images at 1 are 16 MB: too many; at 0.707 they are 8 MB.
    expect(r.cache.levelFor(4, 1)).toBeCloseTo(Math.SQRT1_2);
  });
});

describe("the chunk cache: what is painted again", () => {
  it("paints each chunk's two images once, and nothing again while nothing changes", () => {
    const r = rig();
    const w = world();
    frame(r, w, BLOCK);
    for (const p of Object.values(paints(r, BLOCK))) expect(p).toEqual([1, 1]);
    const before = r.painted.draws;
    frame(r, w, BLOCK);
    frame(r, w, BLOCK);
    expect(r.cache.painted).toBe(0);
    expect(r.painted.draws).toBe(before);
  });

  it("an ore tile emptied repaints that chunk only", () => {
    const r = rig();
    const w = world();
    frame(r, w, BLOCK);
    const ore = inMiddle(w, (o, amount) => o >= 1 && o <= 4 && amount > 0);
    // Mined but not empty: nothing shows.
    w.chunks[MIDDLE] = { taken: { [ore.i]: ore.amount - 1 } };
    frame(r, w, BLOCK);
    expect(r.cache.painted).toBe(0);
    // Empty: the tile loses its tint and its pebble.
    w.chunks[MIDDLE] = { taken: { [ore.i]: ore.amount } };
    frame(r, w, BLOCK);
    const after = paints(r, BLOCK);
    expect(after[MIDDLE]).toEqual([2, 2]);
    for (const [key, p] of Object.entries(after)) if (key !== MIDDLE) expect(p).toEqual([1, 1]);
    // And it stays painted.
    frame(r, w, BLOCK);
    expect(r.cache.painted).toBe(0);
  });

  it("a refill (the ore comes back) repaints it again", () => {
    const r = rig();
    const w = world();
    const ore = inMiddle(w, (o, amount) => o >= 1 && o <= 4 && amount > 0);
    w.chunks[MIDDLE] = { taken: { [ore.i]: ore.amount } };
    frame(r, w, BLOCK);
    delete w.chunks[MIDDLE];
    frame(r, w, BLOCK);
    expect(paints(r, BLOCK)[MIDDLE]).toEqual([2, 2]);
  });

  it("a tree cut repaints that chunk's standing image only, not its ground", () => {
    const r = rig();
    const w = world();
    frame(r, w, BLOCK);
    const tree = inMiddle(w, (o) => o === OVERLAY_TREE);
    w.chunks[MIDDLE] = { trees: { [tree.i]: 0 } };
    frame(r, w, BLOCK);
    const after = paints(r, BLOCK);
    expect(after[MIDDLE]).toEqual([1, 2]);
    for (const [key, p] of Object.entries(after)) if (key !== MIDDLE) expect(p).toEqual([1, 1]);
    // Regrown.
    w.chunks[MIDDLE] = { trees: { [tree.i]: 1 } };
    frame(r, w, BLOCK);
    expect(paints(r, BLOCK)[MIDDLE]).toEqual([1, 3]);
  });

  it("a young tree repaints the standing image at each stage, and what is drawn over players follows", () => {
    const r = rig();
    const w = world();
    frame(r, w, BLOCK);
    const at = inMiddle(w, (o) => o === OVERLAY_TREE);
    const kind = H(at.x, at.y, 10) > 0.35 ? "pine" : "leaf";
    /** What the chunk's list (what `near` hands over) holds on the tile. */
    const listed = () =>
      r.cache
        .entry(4, 4)
        .list.filter((d) => d.tx === at.x && d.ty === at.y)
        .map((d) => d.sprite);
    // The tree is felled and a sapling planted on its stump (stage one), grows (two), and is full.
    w.chunks[MIDDLE] = { trees: { [at.i]: 0 } };
    frame(r, w, BLOCK);
    expect(paints(r, BLOCK)[MIDDLE]).toEqual([1, 2]);
    expect(listed()).toEqual([r.sprites.stump()]);
    let count = 2;
    for (const [value, sprite] of [
      [2, r.sprites.youngTree(kind, 1)],
      [3, r.sprites.youngTree(kind, 2)],
      [1, null],
    ] as const) {
      w.chunks[MIDDLE] = { trees: { [at.i]: value } };
      frame(r, w, BLOCK);
      expect(paints(r, BLOCK)[MIDDLE]).toEqual([1, ++count]);
      if (sprite) expect(listed()).toEqual([sprite]);
      else expect(listed()).toHaveLength(1);
    }
    expect(listed()[0]).not.toBe(r.sprites.youngTree(kind, 2));
    // Nothing changes: nothing is painted.
    frame(r, w, BLOCK);
    expect(r.cache.painted).toBe(0);
  });

  it("two changes in one chunk that would cancel in a sum still repaint it", () => {
    const r = rig();
    const w = world();
    const a = inMiddle(w, () => true);
    // One tree goes from stage one to stage two while another is cut.
    w.chunks[MIDDLE] = { trees: { [a.i]: 2, [a.i + 1]: 1 } };
    frame(r, w, BLOCK);
    expect(paints(r, BLOCK)[MIDDLE]).toEqual([1, 1]);
    w.chunks[MIDDLE] = { trees: { [a.i]: 3, [a.i + 1]: 0 } };
    frame(r, w, BLOCK);
    expect(paints(r, BLOCK)[MIDDLE]).toEqual([1, 2]);
  });

  it("a building placed over a tile and taken away repaints that chunk's standing image each time", () => {
    const r = rig();
    const w = world();
    frame(r, w, BLOCK);
    const at = inMiddle(w, () => true);
    frame(r, w, BLOCK, [[at.x, at.y]]);
    expect(paints(r, BLOCK)[MIDDLE]).toEqual([1, 2]);
    // Still there: nothing to do.
    frame(r, w, BLOCK, [[at.x, at.y]]);
    expect(r.cache.painted).toBe(0);
    // Destroyed.
    frame(r, w, BLOCK);
    const after = paints(r, BLOCK);
    expect(after[MIDDLE]).toEqual([1, 3]);
    for (const [key, p] of Object.entries(after)) if (key !== MIDDLE) expect(p).toEqual([1, 1]);
  });

  it("a mine over the corner of four chunks repaints those four and no other", () => {
    const r = rig();
    const w = world();
    frame(r, w, BLOCK);
    const x = 5 * CHUNK - 1;
    const y = 5 * CHUNK - 1;
    const mine: [number, number][] = [
      [x, y],
      [x + 1, y],
      [x, y + 1],
      [x + 1, y + 1],
    ];
    frame(r, w, BLOCK, mine);
    const after = paints(r, BLOCK);
    for (const key of ["4,4", "5,4", "4,5", "5,5"]) expect(after[key]).toEqual([1, 2]);
    for (const key of ["3,3", "4,3", "5,3", "3,4", "3,5"]) expect(after[key]).toEqual([1, 1]);
  });

  it("a building off the chunks asked for repaints nothing", () => {
    const r = rig();
    const w = world();
    frame(r, w, BLOCK);
    frame(r, w, BLOCK, [[0, 0]]);
    expect(r.cache.painted).toBe(0);
  });

  it("a new world, or other sprites, drop every image", () => {
    const r = rig();
    const w = world();
    frame(r, w, BLOCK);
    expect(r.cache.images).toBe(18);
    r.sprites = fakeSprites();
    frame(r, w, BLOCK);
    expect(r.cache.painted).toBe(18);
    const other = world();
    other.seed = 2;
    frame(r, other, BLOCK);
    expect(r.cache.painted).toBe(18);
  });

  it("repaints when the level changes, and not for float noise", () => {
    const r = rig({ budget: 400 * 1048576 });
    const w = world();
    frame(r, w, BLOCK, [], 1);
    frame(r, w, BLOCK, [], 1 + 1e-5);
    expect(r.cache.painted).toBe(0);
    frame(r, w, BLOCK, [], 0.9);
    expect(r.cache.painted).toBe(18);
    // The old images are gone, not kept next to the new.
    expect(r.cache.images).toBe(18);
  });
});

describe("painting is paced", () => {
  it("paints at most a few images a frame, and never leaves a chunk without an answer", () => {
    const r = rig({ maxPaints: MAX_PAINTS });
    const w = world();
    let frames = 0;
    const seen: (ChunkEntry | null)[] = [];
    for (; frames < 40; frames++) {
      frame(r, w, BLOCK);
      expect(r.cache.painted).toBeLessThanOrEqual(MAX_PAINTS);
      if (r.cache.painted === 0) break;
    }
    // 9 chunks x 2 images, MAX_PAINTS a frame.
    expect(frames).toBe(Math.ceil(18 / MAX_PAINTS));
    expect(r.cache.paintedTotal).toBe(18);
    // While they were not ready, `flat` answered null (draw the tiles) and then the image.
    const fresh = rig({ maxPaints: 1 });
    fresh.reader.begin(w);
    fresh.cache.begin(w, fresh.sprites, 1);
    const a = fresh.cache.entry(3, 3);
    const b = fresh.cache.entry(4, 3);
    expect(fresh.cache.flat(a, 1)).not.toBeNull();
    expect(fresh.cache.flat(b, 1)).toBeNull();
    seen.push(a, b);
    expect(seen.length).toBe(2);
  });
});

describe("the byte budget", () => {
  it("keeps the images in budget, dropping the least recently used first", () => {
    const one = imageBytes(0, 1);
    const r = rig({ budget: one * 3 + 10 });
    const w = world();
    const flatOnly = (chunks: readonly (readonly [number, number])[]) => {
      r.reader.begin(w);
      r.cache.begin(w, r.sprites, 1);
      for (const [cx, cy] of chunks) r.cache.flat(r.cache.entry(cx, cy), 1);
    };
    flatOnly([
      [1, 1],
      [2, 1],
      [3, 1],
    ]);
    expect(r.cache.images).toBe(3);
    // A fourth: the oldest goes (they were all used last frame, so the first of them).
    flatOnly([
      [3, 1],
      [4, 1],
    ]);
    expect(r.cache.bytes).toBeLessThanOrEqual(one * 3 + 10);
    expect(r.cache.entry(3, 1).flat).not.toBeNull();
    expect(r.cache.entry(4, 1).flat).not.toBeNull();
    expect(r.cache.entry(1, 1).flat).toBeNull();
  });

  it("never drops what the frame is using: the picture asked for is none rather than a hole", () => {
    const one = imageBytes(0, 1);
    const r = rig({ budget: one + 10 });
    const w = world();
    r.reader.begin(w);
    r.cache.begin(w, r.sprites, 1);
    expect(r.cache.flat(r.cache.entry(1, 1), 1)).not.toBeNull();
    // A second chunk in the same frame does not fit; the first stays.
    expect(r.cache.flat(r.cache.entry(2, 1), 1)).toBeNull();
    expect(r.cache.entry(1, 1).flat).not.toBeNull();
  });

  it("steps a level down, and then gives up, when the visible chunks cannot fit", () => {
    const r = rig({ budget: 6 * 1048576 });
    r.reader.begin(world());
    r.cache.begin(world(), r.sprites, 1);
    // Four chunks of both images at level 1 are 16 MB: too many; one step down is 8 MB: still too many.
    expect(r.cache.levelFor(1, 1)).toBe(1);
    expect(r.cache.levelFor(4, 1)).toBe(0);
    const mid = rig({ budget: 12 * 1048576 });
    mid.reader.begin(world());
    mid.cache.begin(world(), mid.sprites, 1);
    expect(mid.cache.levelFor(4, 1)).toBeCloseTo(Math.SQRT1_2);
  });

  it("holds the whole map at zoom 0.24 in a few MB", () => {
    const r = rig();
    r.reader.begin(world());
    r.cache.begin(world(), r.sprites, 1);
    const level = r.cache.levelFor(100, 0.24);
    expect(level).toBeCloseTo(0.24);
    expect((100 * (imageBytes(0, level) + imageBytes(1, level))) / 1048576).toBeLessThan(25);
  });
});

describe("the sea", () => {
  it("is one image, painted once for every chunk beyond the map", () => {
    const r = rig();
    r.reader.begin(world());
    r.cache.begin(world(), r.sprites, 1);
    const a = r.cache.sea(0.5);
    const made = r.canvases;
    const b = r.cache.sea(0.5);
    expect(a).not.toBeNull();
    expect(b).toBe(a);
    expect(r.canvases).toBe(made);
    // Another level is another image.
    expect(r.cache.sea(2)).not.toBe(a);
  });
});

describe("what is drawn again on top of the moving things", () => {
  const view = (x: number, y: number): View => ({ x, y, zoom: 0.5, w: 800, h: 600 });

  it("hands over the tall things around a screen rectangle, once, and only from drawn chunks", () => {
    const r = rig();
    const w = world();
    frame(r, w, BLOCK);
    const tree = inMiddle(w, (o) => o === OVERLAY_TREE);
    const v = view(tree.x + 0.5, tree.y + 0.5);
    const got: Standing[] = [];
    const emit = (d: Standing) => got.push(d);
    // A box where the tree stands (the screen's middle).
    const n = r.cache.near(v, 390, 290, 410, 310, Number.NEGATIVE_INFINITY, false, emit);
    expect(n).toBe(got.length);
    expect(got.some((d) => d.kind === "tree" && d.tx === tree.x && d.ty === tree.y)).toBe(true);
    // The same frame, the same place: each is handed over once.
    expect(r.cache.near(v, 390, 290, 410, 310, Number.NEGATIVE_INFINITY, false, emit)).toBe(0);
    // Everything handed over is a tall thing; with `all` the small ones come too.
    expect(got.every((d) => d.tall)).toBe(true);
  });

  it("is cheap in the number of tiles looked at, whatever the map holds", () => {
    const r = rig();
    const w = world();
    frame(r, w, BLOCK);
    const v = view(4 * CHUNK + 8, 4 * CHUNK + 8);
    r.cache.near(v, 380, 280, 420, 320, 0, true, () => undefined);
    expect(r.cache.looked).toBeLessThan(400);
  });

  it("does not look into a chunk whose image was not drawn this frame", () => {
    const r = rig();
    const w = world();
    frame(r, w, BLOCK);
    // A new frame that asks for none of them: their lists are no longer what is on the screen.
    r.reader.begin(w);
    r.cache.begin(w, r.sprites, 1);
    const tree = inMiddle(w, (o) => o === OVERLAY_TREE);
    const v = view(tree.x + 0.5, tree.y + 0.5);
    const none = Number.NEGATIVE_INFINITY;
    expect(r.cache.near(v, 390, 290, 410, 310, none, true, () => undefined)).toBe(0);
  });
});

describe("the cached frame", () => {
  /** The frame object over a rig, with the tile reads and the entries it asks for recorded. */
  function chunkRig(options: ChunkCacheOptions = {}) {
    const r = rig(options);
    const reads: { x: number; y: number }[] = [];
    const reader: TileReader = Object.create(r.reader);
    reader.tile = (x, y, out) => {
      reads.push({ x, y });
      return r.reader.tile(x, y, out);
    };
    const asked: (readonly [number, number])[] = [];
    const cache: ChunkCache = Object.create(r.cache);
    cache.entry = (cx, cy) => {
      asked.push([cx, cy]);
      return r.cache.entry(cx, cy);
    };
    const frameOf = createChunkFrame(reader, cache);
    const main = { draws: 0 };
    const c = fakeContext(main);
    const env = createTileEnv(r.reader, r.sprites);
    const tileBox: TileBox = { x0: 0, y0: 0, x1: 0, y1: 0 };
    const run = (w: WorldView, view: View): boolean => {
      r.reader.begin(w);
      r.cache.begin(w, r.sprites, 1);
      const ok = frameOf.plan(view, cullOf(view, newCull()), w.settings.side, 1, tileBox);
      const nothing = (): void => undefined;
      if (ok) frameOf.draw(c, view, 1, env, nothing, new Set(), w.settings.side);
      return ok;
    };
    return { r, reads, asked, main, run, frameOf };
  }

  // The owner's view: zoom 0.24 on a 1680 x 973 screen over the middle of the map.
  const far: View = { x: 64, y: 64, zoom: 0.24, w: 1680, h: 973 };

  it("asks for no chunk beyond the map and the ring of sea around it", () => {
    const h = chunkRig();
    const w = world();
    expect(h.run(w, far)).toBe(true);
    const count = SIDE / CHUNK;
    for (const [cx, cy] of h.asked) {
      expect(cx).toBeGreaterThanOrEqual(-1);
      expect(cy).toBeGreaterThanOrEqual(-1);
      expect(cx).toBeLessThanOrEqual(count);
      expect(cy).toBeLessThanOrEqual(count);
    }
    // The whole map is on screen: all its chunks were asked for.
    for (let cy = 0; cy < count; cy++) {
      for (let cx = 0; cx < count; cx++) {
        expect(h.asked.some(([x, y]) => x === cx && y === cy)).toBe(true);
      }
    }
  });

  it("reads no tile beyond the ring while painting, and none at all once everything is painted", () => {
    const h = chunkRig({ maxPaints: 1000 });
    const w = world();
    h.run(w, far);
    for (const { x, y } of h.reads) {
      expect(x).toBeGreaterThanOrEqual(-CHUNK - 1);
      expect(y).toBeGreaterThanOrEqual(-CHUNK - 1);
      expect(x).toBeLessThanOrEqual(SIDE + CHUNK);
      expect(y).toBeLessThanOrEqual(SIDE + CHUNK);
    }
    // The next frame draws pictures only: it walks no tile, on or off the map.
    h.reads.length = 0;
    h.main.draws = 0;
    perfStats.tilesVisited = 0;
    perfStats.tilesDrawn = 0;
    h.run(w, far);
    expect(h.reads.length).toBe(0);
    expect(perfStats.tilesVisited).toBe(0);
    expect(perfStats.tilesDrawn).toBe(0);
    // Two images for each of the 64 chunks of the map, one for each chunk of its ring, and the sea
    // for each chunk beyond: a few hundred pictures, not 44,000 tiles.
    expect(h.main.draws).toBeGreaterThan(100);
    expect(h.main.draws).toBeLessThan(600);
  });

  it("falls back to tiles for a chunk that is not ready, and to nothing else", () => {
    const h = chunkRig({ maxPaints: 2 });
    const w = world();
    perfStats.tilesDrawn = 0;
    h.run(w, far);
    // Most chunks are not painted yet: their tiles are drawn the old way, only the chunk's own.
    expect(perfStats.tilesDrawn).toBeGreaterThan(0);
    for (const { x, y } of h.reads) {
      expect(x).toBeGreaterThanOrEqual(-CHUNK - 1);
      expect(y).toBeLessThanOrEqual(SIDE + CHUNK);
    }
    // Frame after frame it gets cheaper until nothing is left to do.
    const walked: number[] = [];
    for (let i = 0; i < 200; i++) {
      perfStats.tilesVisited = 0;
      h.run(w, far);
      walked.push(perfStats.tilesVisited);
      if (h.r.cache.painted === 0) break;
    }
    expect(walked[walked.length - 1]).toBe(0);
    expect(walked[0]).toBeGreaterThan(walked[walked.length - 1] as number);
    // Paints every chunk of a zoomed-out view two at a time, about 100 frames: slow on CI runners.
  }, 30_000);

  it("hands the per-tile path the frame when the images would not fit", () => {
    const h = chunkRig({ budget: 2 * 1048576 });
    expect(h.run(world(), far)).toBe(false);
  });

  it("hands the per-tile path a view so small that its tiles draw in a few ms", () => {
    const h = chunkRig();
    // A phone at the lowest zoom of normal play: 390 x 844, about 1,200 tiles.
    expect(h.run(world(), { x: 64, y: 64, zoom: 0.7, w: 390, h: 844 })).toBe(false);
    // The same zoom on a desktop screen is cached.
    expect(h.run(world(), { x: 64, y: 64, zoom: 0.7, w: 1680, h: 973 })).toBe(true);
  });
});

/** A context that logs each picture's source and destination rectangles, and the smoothing set. */
interface Recording {
  c: CanvasRenderingContext2D;
  rects: number[][];
  smoothing: boolean[];
}

function recordingContext(): Recording {
  const rects: number[][] = [];
  const smoothing: boolean[] = [];
  const push = (_img: unknown, ...a: number[]) => rects.push(a);
  const c = new Proxy(
    {},
    {
      get: (_t, name) => (name === "drawImage" ? push : () => undefined),
      set: (_t, name, value) => {
        if (name === "imageSmoothingEnabled") smoothing.push(value as boolean);
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  return { c, rects, smoothing };
}

describe("painting in bands and copying them", () => {
  /** A flat image of chunk (4, 4) painted at `level`. */
  function flatAt(level: number) {
    const r = rig();
    const w = world();
    r.reader.begin(w);
    r.cache.begin(w, r.sprites, 1);
    const e = r.cache.entry(4, 4);
    const img = r.cache.flat(e, level);
    if (!img) throw new Error("no image");
    return img;
  }

  it("notes where each band of an image is painted: a diamond, narrow at the top and bottom", () => {
    const img = flatAt(1);
    const bands = img.bands as Int16Array;
    const n = bands.length / 2;
    expect(n).toBe(Math.ceil((img.canvas as HTMLCanvasElement).height / BAND_PX));
    const width = (b: number) => (bands[2 * b + 1] as number) - (bands[2 * b] as number);
    expect(width(0)).toBeGreaterThan(0);
    expect(width(Math.floor(n / 2))).toBeGreaterThan(width(0) * 2);
    expect(width(Math.floor(n / 2))).toBeGreaterThan(width(n - 1) * 2);
    // All of it together is about half the rectangle.
    let sum = 0;
    for (let b = 0; b < n; b++) sum += width(b);
    const full = n * (img.canvas as HTMLCanvasElement).width;
    expect(sum / full).toBeLessThan(0.7);
    expect(sum / full).toBeGreaterThan(0.3);
  });

  it("copies pixel for pixel, on whole device pixels, when painted for the zoom", () => {
    const img = flatAt(0.7);
    const { c, rects, smoothing } = recordingContext();
    const view: View = { x: 64.37, y: 64.81, zoom: 0.7, w: 1680, h: 973 };
    expect(drawChunkImage(c, img, view, 4, 4, STAND_Y0 + 90, 1)).toBe(true);
    expect(rects.length).toBeGreaterThan(3);
    for (const a of rects) {
      const [sx, sy, sw, sh, dx, dy, dw, dh] = a as number[];
      expect(dw).toBe(sw);
      expect(dh).toBe(sh);
      expect(Number.isInteger(dx)).toBe(true);
      expect(Number.isInteger(dy)).toBe(true);
      expect(sx).toBeGreaterThanOrEqual(0);
      expect((sy as number) % BAND_PX).toBe(0);
    }
    // No filter on a plain copy.
    expect(smoothing[0]).toBe(false);
    // Neighbouring bands meet: each starts where the one above ended.
    for (let i = 1; i < rects.length; i++) {
      const above = rects[i - 1] as number[];
      const here = rects[i] as number[];
      expect(here[5]).toBe((above[5] as number) + (above[7] as number));
    }
  });

  it("on a 3x screen the copy is still whole device pixels", () => {
    const img = flatAt(2.1);
    const { c, rects } = recordingContext();
    const view: View = { x: 64.37, y: 64.81, zoom: 0.7, w: 390, h: 844 };
    drawChunkImage(c, img, view, 4, 4, STAND_Y0 + 90, 3);
    for (const a of rects as number[][]) {
      expect(Number.isInteger((a[4] as number) * 3)).toBe(true);
      expect(Number.isInteger((a[5] as number) * 3)).toBe(true);
      expect(Math.round((a[6] as number) * 3)).toBe(a[2]);
    }
  });

  it("draws scaled, filtered low, while an image is not at the zoom's scale", () => {
    const img = flatAt(0.7);
    const { c, rects, smoothing } = recordingContext();
    const view: View = { x: 64, y: 64, zoom: 0.5, w: 1680, h: 973 };
    expect(drawChunkImage(c, img, view, 4, 4, STAND_Y0 + 90, 1)).toBe(true);
    expect(smoothing[0]).toBe(true);
    for (const a of rects as number[][]) expect(a[6]).toBeLessThan(a[2] as number);
  });

  it("draws nothing for an image that is off the screen", () => {
    const img = flatAt(0.7);
    const { c, rects } = recordingContext();
    const view: View = { x: 500, y: 500, zoom: 0.7, w: 1680, h: 973 };
    expect(drawChunkImage(c, img, view, 4, 4, STAND_Y0 + 90, 1)).toBe(false);
    expect(rects.length).toBe(0);
  });
});

/** Every tile of the chunks a planted tree (what a dense forest is). */
function forest(w: WorldView, chunks: readonly (readonly [number, number])[]): void {
  for (const [cx, cy] of chunks) {
    const trees: Record<string, 0 | 1> = {};
    for (let i = 0; i < CHUNK * CHUNK; i++) trees[i] = 1;
    w.chunks[`${cx},${cy}`] = { trees };
  }
}

/** A standing sprite's box on the screen, as `near` takes it. */
function boxOf(d: Standing, v: View): { l: number; t: number; r: number; b: number } {
  const dx = d.wx - v.x;
  const dy = d.wy - v.y;
  const zs = v.zoom * d.zr;
  const sx = v.w / 2 + (dx - dy) * 26 * v.zoom;
  const sy = v.h / 2 + (dx + dy) * 13 * v.zoom - d.wz * v.zoom;
  const l = sx - d.sprite.ax * zs;
  const t = sy - d.sprite.ay * zs;
  return { l, t, r: l + d.sprite.w * zs, b: t + d.sprite.h * zs };
}

describe("what is drawn again is closed under 'in front of and overlapping'", () => {
  const FOREST: (readonly [number, number])[] = [
    [4, 4],
    [5, 4],
    [4, 5],
    [5, 5],
  ];
  const view: View = { x: 4 * CHUNK + 14, y: 4 * CHUNK + 14, zoom: 0.5, w: 800, h: 600 };

  it("draws again every tree that overlaps one drawn again and is drawn after it", () => {
    const r = rig();
    // Trees about as big as the real ones: 52 x 66 px, standing on a 52 x 26 tile.
    r.sprites = fakeSprites([52, 66, 24, 54]);
    const w = world();
    forest(w, FOREST);
    frame(r, w, FOREST);
    const got = new Set<Standing>();
    const emit = (d: Standing) => got.add(d);
    // A player's box in the middle of the screen: only the trees around it, by the margins.
    const near = r.cache.near(view, 385, 285, 415, 315, Number.NEGATIVE_INFINITY, false, emit);
    expect(near).toBeGreaterThan(0);
    const before = got.size;
    const added = r.cache.close(view, emit);
    // A forest is connected: following it reaches trees beyond the margins.
    expect(added).toBeGreaterThan(0);
    expect(got.size).toBe(before + added);
    // Closed: nothing in front of and overlapping a tree drawn again is left to the images.
    const all: Standing[] = [];
    for (const [cx, cy] of FOREST) all.push(...r.cache.entry(cx, cy).list);
    expect(all.length).toBeGreaterThan(300);
    let pairs = 0;
    for (const a of got) {
      const ab = boxOf(a, view);
      for (const b of all) {
        if ((b.k - a.k || b.pri - a.pri || b.x - a.x) <= 0) continue;
        const bb = boxOf(b, view);
        if (!(bb.l < ab.r && bb.r > ab.l && bb.t < ab.b && bb.b > ab.t)) continue;
        pairs++;
        expect(got.has(b)).toBe(true);
      }
    }
    expect(pairs).toBeGreaterThan(50);
  });

  it("does not follow a forest without end", () => {
    const r = rig();
    r.sprites = fakeSprites([52, 66, 24, 54]);
    const w = world();
    forest(w, FOREST);
    frame(r, w, FOREST);
    let n = 0;
    const emit = () => n++;
    r.cache.near(view, 385, 285, 415, 315, Number.NEGATIVE_INFINITY, false, emit);
    r.cache.close(view, emit);
    // The walk is capped; a second one in the same frame finds nothing new.
    expect(n).toBeLessThanOrEqual(CLOSE_CAP + 400);
    expect(r.cache.close(view, emit)).toBe(0);
  });

  it("takes pebbles and stumps in front of a tree too, but not what is behind it", () => {
    const r = rig();
    r.sprites = fakeSprites([52, 66, 24, 54]);
    const w = world();
    forest(w, FOREST);
    // A stump where a tree of the map was cut, in the middle of the forest.
    const at = inMiddle(w, (o) => o === OVERLAY_TREE);
    w.chunks[MIDDLE] = { trees: { ...w.chunks[MIDDLE]?.trees, [at.i]: 0 } };
    frame(r, w, FOREST);
    const v: View = { x: at.x + 0.5, y: at.y + 0.5, zoom: 0.5, w: 800, h: 600 };
    const got: Standing[] = [];
    r.cache.near(v, 385, 285, 415, 315, Number.NEGATIVE_INFINITY, false, (d) => got.push(d));
    r.cache.close(v, (d) => got.push(d));
    expect(got.some((d) => d.kind === "stump" && d.tx === at.x && d.ty === at.y)).toBe(true);
  });
});

describe("a failed image leaves the list as the image on the screen shows it", () => {
  it("keeps the list of the old image when no canvas can be made for the new one", () => {
    let fail = false;
    const painted = { draws: 0 };
    const r = rig({
      makeCanvas: (w, h) =>
        fail
          ? null
          : ({
              width: w,
              height: h,
              getContext: () => fakeContext(painted),
            } as unknown as HTMLCanvasElement),
    });
    const w = world();
    frame(r, w, BLOCK);
    const e = r.cache.entry(4, 4);
    const tree = inMiddle(w, (o) => o === OVERLAY_TREE);
    const had = e.list.length;
    expect(e.list.some((d) => d.tx === tree.x && d.ty === tree.y)).toBe(true);
    const image = e.stand;
    // The tree is cut, and the picture of it cannot be made.
    w.chunks[MIDDLE] = { trees: { [tree.i]: 0 } };
    fail = true;
    frame(r, w, BLOCK);
    expect(e.stand).toBe(image);
    // The list still has the tree, as the image does.
    expect(e.list.length).toBe(had);
    expect(e.list.some((d) => d.tx === tree.x && d.ty === tree.y && d.kind === "tree")).toBe(true);
    // Once a canvas can be made the image and the list follow the world.
    fail = false;
    frame(r, w, BLOCK);
    expect(e.stand).not.toBe(image);
    expect(e.list.some((d) => d.tx === tree.x && d.ty === tree.y && d.kind === "stump")).toBe(true);
  });
});

describe("a chunk whose image is not ready", () => {
  it("has the list of what stands on it, for the caller to draw and for `near`", () => {
    const r = rig({ maxPaints: 0 });
    const w = world();
    r.reader.begin(w);
    r.cache.begin(w, r.sprites, 1);
    const e = r.cache.entry(4, 4);
    expect(r.cache.stand(e, 1)).toBeNull();
    const tree = inMiddle(w, (o) => o === OVERLAY_TREE);
    const list = r.cache.live(e);
    expect(list.some((d) => d.tx === tree.x && d.ty === tree.y)).toBe(true);
    // `near` finds it as it would in a drawn image.
    const v: View = { x: tree.x + 0.5, y: tree.y + 0.5, zoom: 0.5, w: 800, h: 600 };
    const got: Standing[] = [];
    r.cache.near(v, 390, 290, 410, 310, Number.NEGATIVE_INFINITY, false, (d) => got.push(d));
    expect(got.some((d) => d.tx === tree.x && d.ty === tree.y)).toBe(true);
  });

  it("is in the frame's chunks, drawn in its place, and not on the list that sorts with the people", () => {
    const h = chunkRigNoPaint();
    expect(h.run(world(), { x: 64, y: 64, zoom: 0.4, w: 1680, h: 973 })).toBe(true);
    // Nothing is painted yet: every chunk of the map is among those whose statics `near` reads.
    expect(h.frameOf.stands.length).toBeGreaterThan(30);
    expect(h.puts.n).toBeGreaterThan(100);
  });
});

/** The frame object over a rig that paints nothing, counting the sprites it is told to put. */
function chunkRigNoPaint() {
  const r = rig({ maxPaints: 0 });
  const puts = { n: 0 };
  const frameOf = createChunkFrame(r.reader, r.cache);
  const c = fakeContext({ draws: 0 });
  const env = createTileEnv(r.reader, r.sprites);
  const box: TileBox = { x0: 0, y0: 0, x1: 0, y1: 0 };
  const run = (w: WorldView, view: View): boolean => {
    r.reader.begin(w);
    r.cache.begin(w, r.sprites, 1);
    const ok = frameOf.plan(view, cullOf(view, newCull()), w.settings.side, 1, box);
    if (ok) frameOf.draw(c, view, 1, env, () => puts.n++, new Set(), w.settings.side);
    return ok;
  };
  return { frameOf, puts, run };
}

describe("the scale taken up again while zooming out", () => {
  it("is not waited for when the old scale no longer holds the chunks, and is when it does", () => {
    let t = 0;
    const r = rig({ now: () => t, budget: 60 * 1048576 });
    expect(r.cache.levelFor(10, 0.7)).toBeCloseTo(0.7, 9);
    // A small step, and the chunks still fit: the images stay as they are.
    t += 16;
    expect(r.cache.levelFor(10, 0.66)).toBeCloseTo(0.7, 9);
    // Zooming out brings 30 chunks into view: at 0.7 they are 60 MB, over the budget. A good way
    // from the scale the images have, it is taken up at once (before the zoom has been still).
    t += 16;
    expect(r.cache.levelFor(30, 0.5)).toBeCloseTo(0.5, 9);
    // A zoom only a little from the scale does not do it, even over budget.
    t += 16;
    expect(r.cache.levelFor(40, 0.48)).toBeCloseTo(0.5, 9);
  });
});
