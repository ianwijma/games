/**
 * Smog (2C, d81): a chunk of the map that has not arrived in the page's cache is dark smog and shows
 * nothing of its own; a tile in it is real as soon as its chunk is installed. Per-tile path and the
 * chunk images of a far zoom alike.
 */
import { describe, expect, it, vi } from "vitest";
import { encodeContent, fullPart } from "../area/chunk";
import {
  type AreaCache,
  applyArea,
  cacheView,
  chunkInstalled,
  createAreaCache,
} from "../area/guest";
import type { Sprite, Sprites } from "../art/sprites";
import { createRigWorld } from "../testing";
import { perfStats } from "./perfstats";
import { createRenderer, NO_EXTRAS, SMOG } from "./render";

const SIDE = 128;
const WORLD = createRigWorld(5, { side: SIDE });

function fakeSprites(): Sprites {
  const made = new Map<string, Sprite>();
  return new Proxy({} as Sprites, {
    get:
      (_t, name) =>
      (...args: unknown[]) => {
        const key = `${String(name)}:${args.join(":")}`;
        let s = made.get(key);
        if (!s) {
          s = {
            canvas: {} as HTMLCanvasElement,
            w: 10,
            h: 10,
            ax: 0,
            ay: 0,
            scale: 1,
            solid: () => false,
          } as Sprite;
          made.set(key, s);
        }
        return s;
      },
  });
}

/** A canvas that counts the pictures put on it and the fills (the smog's diamonds). */
function counting() {
  const seen = { images: 0, fills: [] as string[] };
  let style = "";
  const ctx: CanvasRenderingContext2D = new Proxy({} as CanvasRenderingContext2D, {
    get: (_t, name) => {
      if (name === "drawImage") return () => seen.images++;
      if (name === "fill") return () => seen.fills.push(style);
      if (name === "measureText") return () => ({ width: 10 });
      return () => undefined;
    },
    set: (_t, name, value) => {
      if (name === "fillStyle") style = String(value);
      return true;
    },
  });
  return { seen, ctx, canvas: { getContext: () => ctx } as unknown as HTMLCanvasElement };
}

/** Chunk (cx, cy) arrives whole, as the owner sends it. */
function arrive(cache: AreaCache, cx: number, cy: number, ver = 1): void {
  const content = encodeContent(WORLD, cx, cy, {});
  applyArea(cache, { k: "ch", key: `${cx},${cy}`, ver, i: 0, n: 1, p: fullPart(content) });
}

function frame(cache: AreaCache, view: { x: number; y: number; zoom: number }) {
  const { seen, canvas } = counting();
  const renderer = createRenderer(canvas, fakeSprites());
  const world = cacheView(cache, 5, { side: SIDE, orePlenty: "normal" });
  renderer.draw(world, { ...view, w: 390, h: 700 }, [], 1000, {
    ...NO_EXTRAS,
    installed: (cx, cy) => chunkInstalled(cache, `${cx},${cy}`),
  });
  return { seen, smog: perfStats.smogChunks, tiles: perfStats.tilesDrawn };
}

const CENTRE = { x: 64, y: 64 };

describe("smog", () => {
  for (const [name, zoom] of [
    ["tile by tile", 1],
    ["from chunk images, far out", 0.5],
  ] as const) {
    it(`a chunk that has not arrived is dark smog and draws nothing of its own (${name})`, () => {
      const cache = createAreaCache();
      const none = frame(cache, { ...CENTRE, zoom });
      expect(none.smog).toBeGreaterThan(0);
      expect(none.seen.fills.length).toBe(none.smog);
      expect(none.seen.fills.every((s) => s === SMOG)).toBe(true);
      if (zoom === 1) expect(none.tiles).toBe(0);
      // Every chunk of the map arrives: nothing is smog, and the ground is drawn.
      for (let cy = 0; cy < SIDE / 16; cy++)
        for (let cx = 0; cx < SIDE / 16; cx++) arrive(cache, cx, cy);
      const all = frame(cache, { ...CENTRE, zoom });
      expect(all.smog).toBe(0);
      expect(all.seen.fills).toHaveLength(0);
      expect(all.seen.images).toBeGreaterThan(none.seen.images);
      if (zoom === 1) expect(all.tiles).toBeGreaterThan(0);
    });
  }

  it("a smog tile becomes real when its chunk arrives, and only that chunk's", () => {
    const cache = createAreaCache();
    const before = frame(cache, { ...CENTRE, zoom: 1 });
    expect(before.tiles).toBe(0);
    arrive(cache, 4, 4); // the chunk of tile (64, 64)
    const one = frame(cache, { ...CENTRE, zoom: 1 });
    expect(one.smog).toBe(before.smog - 1);
    // The 16 x 16 tiles of that chunk that the screen reaches are drawn now, the others still are not.
    expect(one.tiles).toBeGreaterThan(0);
    expect(one.tiles).toBeLessThanOrEqual(256);
    arrive(cache, 3, 4);
    arrive(cache, 4, 3);
    const three = frame(cache, { ...CENTRE, zoom: 1 });
    expect(three.smog).toBe(before.smog - 3);
    expect(three.tiles).toBeGreaterThan(one.tiles);
  });

  it("far out the chunk images of a smog chunk are not drawn, and the smog covers it", () => {
    vi.stubGlobal("document", {
      createElement: () =>
        ({ width: 0, height: 0, getContext: () => counting().ctx }) as unknown as HTMLCanvasElement,
    });
    try {
      const settled = (cache: AreaCache) => {
        const { seen, canvas } = counting();
        const renderer = createRenderer(canvas, fakeSprites());
        const world = cacheView(cache, 5, { side: SIDE, orePlenty: "normal" });
        for (let i = 0; i < 600; i++) {
          seen.fills.length = 0;
          renderer.draw(world, { x: 64, y: 64, zoom: 0.4, w: 1600, h: 1200 }, [], 1000, {
            ...NO_EXTRAS,
            installed: (cx, cy) => chunkInstalled(cache, `${cx},${cy}`),
          });
          if (perfStats.cached === 1 && perfStats.chunksPainted === 0) break;
        }
        return {
          cached: perfStats.cached,
          drawn: perfStats.chunksDrawn,
          smog: perfStats.smogChunks,
          fills: seen.fills.length,
        };
      };
      const half = createAreaCache();
      const all = createAreaCache();
      for (let cy = 0; cy < SIDE / 16; cy++) {
        for (let cx = 0; cx < SIDE / 16; cx++) {
          arrive(all, cx, cy);
          if (cx < 4) arrive(half, cx, cy);
        }
      }
      const a = settled(all);
      const h = settled(half);
      expect(a.cached).toBe(1);
      expect(h.cached).toBe(1);
      expect(a.smog).toBe(0);
      expect(h.smog).toBeGreaterThan(0);
      expect(h.fills).toBe(h.smog);
      expect(h.drawn).toBeLessThan(a.drawn);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("a page without the predicate draws every chunk as before", () => {
    const { seen, canvas } = counting();
    const renderer = createRenderer(canvas, fakeSprites());
    renderer.draw(
      cacheView(createAreaCache(), 5, { side: SIDE, orePlenty: "normal" }),
      { ...CENTRE, zoom: 1, w: 390, h: 700 },
      [],
      1000,
      NO_EXTRAS,
    );
    expect(perfStats.smogChunks).toBe(0);
    expect(seen.fills).toHaveLength(0);
    expect(perfStats.tilesDrawn).toBeGreaterThan(0);
  });

  it("the edge of the map is never smog: only chunks of the map count", () => {
    const cache = createAreaCache();
    // A view over the corner: chunks beyond the map are sea, not smog.
    const corner = frame(cache, { x: 2, y: 2, zoom: 1 });
    expect(corner.smog).toBeLessThanOrEqual((SIDE / 16) ** 2);
    expect(corner.smog).toBeGreaterThan(0);
  });
});
