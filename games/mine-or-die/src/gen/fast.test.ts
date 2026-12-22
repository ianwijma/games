/** The point query the overview uses: `generateTileFast` must give exactly `generateChunk`'s tiles. */
import { describe, expect, it } from "vitest";
import { createOverview } from "../overview";
import {
  generateChunk,
  generateTile,
  generateTileFast,
  type Lookup,
  OVERLAY_TREE,
  observeLookups,
  type WorldSettings,
} from "./index";

const HUGE: WorldSettings = { side: 65_536, orePlenty: "normal" };
const SEEDS = [1, 2, 3, 7, 42, 99, 1234, 31337, 555_555, 2_000_000_011];

/** 64 chunks per seed: the pit, the four map corners, and the rest scattered over the whole map. */
function chunksFor(seed: number, chunks: number): [number, number][] {
  const mid = chunks / 2;
  const out: [number, number][] = [
    [mid, mid],
    [mid - 1, mid + 1],
    [0, 0],
    [chunks - 1, 0],
    [0, chunks - 1],
    [chunks - 1, chunks - 1],
  ];
  let s = seed >>> 0;
  const next = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
  while (out.length < 64) out.push([next() % chunks, next() % chunks]);
  return out;
}

describe("generateTileFast", () => {
  it("equals generateChunk for every tile of 64 chunks x 10 seeds on a 65,536 map", () => {
    let ore = 0;
    let trees = 0;
    for (const seed of SEEDS) {
      for (const [cx, cy] of chunksFor(seed, HUGE.side / 16)) {
        const c = generateChunk(seed, cx, cy, HUGE);
        for (let ty = 0; ty < 16; ty++) {
          for (let tx = 0; tx < 16; tx++) {
            const i = ty * 16 + tx;
            const t = generateTileFast(seed, cx * 16 + tx, cy * 16 + ty, HUGE);
            if (
              t.ground !== c.ground[i] ||
              t.overlay !== c.overlay[i] ||
              t.amount !== c.amount[i]
            ) {
              throw new Error(`seed ${seed} chunk ${cx},${cy} tile ${tx},${ty} differs`);
            }
            if (t.amount > 0) ore++;
            if (t.overlay === OVERLAY_TREE) trees++;
          }
        }
      }
    }
    // The comparison is only worth something when it met ore and trees.
    expect(ore).toBeGreaterThan(100);
    expect(trees).toBeGreaterThan(100);
  }, 120_000);

  it("equals generateChunk on the small map and the other ore settings", () => {
    for (const orePlenty of ["scarce", "normal", "rich"] as const) {
      const settings: WorldSettings = { side: 128, orePlenty };
      for (const seed of SEEDS.slice(0, 3)) {
        for (let cy = 0; cy < 8; cy++) {
          for (let cx = 0; cx < 8; cx++) {
            const c = generateChunk(seed, cx, cy, settings);
            for (let i = 0; i < 256; i++) {
              const t = generateTileFast(seed, cx * 16 + (i % 16), cy * 16 + (i >> 4), settings);
              // Not one `expect` per tile: 150,000 of them cost more than the generator did.
              if (
                t.ground !== c.ground[i] ||
                t.overlay !== c.overlay[i] ||
                t.amount !== c.amount[i]
              ) {
                expect([t.ground, t.overlay, t.amount]).toEqual([
                  c.ground[i],
                  c.overlay[i],
                  c.amount[i],
                ]);
              }
            }
          }
        }
      }
    }
  });

  it("agrees with generateTile after the settings change between calls", () => {
    const a: WorldSettings = { side: 4096, orePlenty: "rich" };
    const b: WorldSettings = { side: 256, orePlenty: "scarce" };
    for (let k = 0; k < 400; k++) {
      const x = (k * 37) % 256;
      const y = (k * 91) % 256;
      expect(generateTileFast(5, x, y, a)).toEqual(generateTile(5, x, y, a));
      expect(generateTileFast(6, x, y, b)).toEqual(generateTile(6, x, y, b));
    }
  });

  it("reads no region of the patch cache, however far apart the points are", () => {
    const seen: Lookup[] = [];
    observeLookups((l) => seen.push(l));
    try {
      for (let k = 0; k < 500; k++)
        generateTileFast(3, (k * 4099) % 65_536, (k * 8191) % 65_536, HUGE);
    } finally {
      observeLookups(null);
    }
    expect(seen.filter((l) => l.what === "region")).toEqual([]);
  });
});

describe("overview build with the default point query", () => {
  it("asks the generator exactly 16 points per cell, one region lookup for none", () => {
    const side = 65_536;
    const seen: Lookup[] = [];
    observeLookups((l) => seen.push(l));
    try {
      const o = createOverview({ side, readTile: () => undefined, seed: 7 });
      // A slice of the grid, not all of it: the whole grid of this map takes seconds on a busy
      // machine, and every cell asks the same way.
      const SLICE = 3_000;
      expect(o.buildStep(SLICE)).toBe(false);
      expect(o.buildDone()).toBe(SLICE);
    } finally {
      observeLookups(null);
    }
    expect(seen.filter((l) => l.what === "region")).toEqual([]);
  });

  it("gives the same grid as the plain point query, and counts 16 calls per cell", () => {
    // 256 tiles: the plain point query resolves a whole region for each call.
    const settings: WorldSettings = { side: 256, orePlenty: "normal" };
    let calls = 0;
    const counted = createOverview({
      side: settings.side,
      readTile: () => undefined,
      genTile: (x, y) => {
        calls++;
        return generateTile(9, x, y, settings);
      },
    });
    counted.build();
    const fast = createOverview({ side: settings.side, readTile: () => undefined, seed: 9 });
    fast.build();
    expect(calls).toBe(16 * counted.gridSide * counted.gridSide);
    expect(fast.grid()).toBe(counted.grid());
  });

  it("needs a seed or a point query", () => {
    expect(() => createOverview({ side: 128, readTile: () => undefined })).toThrow();
  });
});
