/** The overview module (spec 2C, "Overview" and its tests): geometry, build, refresh, delivery, guest. */
import { describe, expect, it } from "vitest";
import {
  GROUND,
  generateChunk,
  generateTile,
  MOUNTAIN,
  OVERLAY_TREE,
  type Tile,
  WATER,
  type WorldSettings,
} from "../gen";
import {
  applyOverviewPiece,
  CLASS_GROUND,
  CLASS_ORE,
  CLASS_ROCK,
  CLASS_TREES,
  CLASS_WATER,
  cellOf,
  cellTiles,
  createOverview,
  createOverviewCache,
  createOverviewDelivery,
  gridSide,
  isSamplePoint,
  OVERVIEW_ALPHABET,
  type Overview,
  type OverviewOut,
  overviewVersion,
  pointClass,
  resetOverviewCache,
  samplePoints,
  terrainClass,
} from "./index";

const GROUND_TILE: Tile = { ground: GROUND, overlay: 0, amount: 0 };
const TREE_TILE: Tile = { ground: GROUND, overlay: OVERLAY_TREE, amount: 0 };
const ROCK_TILE: Tile = { ground: MOUNTAIN, overlay: 0, amount: 0 };
const ORE_TILE: Tile = { ground: GROUND, overlay: 1, amount: 5 };
const WATER_TILE: Tile = { ground: WATER, overlay: 0, amount: 0 };
const BY_CLASS: Tile[] = [GROUND_TILE, TREE_TILE, ROCK_TILE, ORE_TILE, WATER_TILE];

const key = (x: number, y: number) => `${x},${y}`;

/** A fake world: a base generator, edits that stand for existing chunks, counters. */
function fakeWorld(side: number, base: (x: number, y: number) => Tile = () => GROUND_TILE) {
  const edits = new Map<string, Tile>();
  const w = {
    gens: 0,
    reads: 0,
    maxX: 0,
    maxY: 0,
    ov: undefined as unknown as Overview,
    set(x: number, y: number, t: Tile) {
      edits.set(key(x, y), t);
      w.ov.touch(x, y);
    },
  };
  const note = (x: number, y: number) => {
    w.maxX = Math.max(w.maxX, x);
    w.maxY = Math.max(w.maxY, y);
  };
  w.ov = createOverview({
    side,
    readTile: (x, y) => {
      w.reads++;
      note(x, y);
      return edits.get(key(x, y));
    },
    genTile: (x, y) => {
      w.gens++;
      return base(x, y);
    },
  });
  return w;
}

const AREA: (x: number, y: number) => Tile = (x, y) =>
  BY_CLASS[(((x >> 6) * 3 + (y >> 6)) % 5) as number] as Tile;

describe("cell size and grid", () => {
  it.each([
    [64, 4, 16],
    [128, 4, 32],
    [512, 4, 128],
    [520, 8, 65],
    [576, 8, 72],
    [2048, 16, 128],
    [2064, 32, 65],
    [65_536, 512, 128],
  ])("side %i has %i-tile cells and a %i-cell grid", (side, cell, grid) => {
    expect(cellTiles(side)).toBe(cell);
    expect(gridSide(side)).toBe(grid);
    expect(grid).toBeLessThanOrEqual(128);
  });

  it("sample points: every tile at 4, the offset rule above, always in bounds", () => {
    expect(samplePoints(64, 0).map(([x, y]) => `${x},${y}`)).toEqual(
      Array.from({ length: 16 }, (_, i) => `${i % 4},${Math.floor(i / 4)}`),
    );
    const eight = samplePoints(576, 0);
    expect(new Set(eight.map(([x]) => x))).toEqual(new Set([1, 3, 5, 7]));
    const sixteen = samplePoints(2048, 1);
    expect(new Set(sixteen.map(([x]) => x))).toEqual(new Set([16 + 2, 16 + 6, 16 + 10, 16 + 14]));
    for (const side of [64, 576, 2064, 65_536]) {
      const g = gridSide(side);
      let bad = 0;
      for (let i = 0; i < g * g; i++) {
        for (const [x, y] of samplePoints(side, i)) {
          if (x >= side || y >= side || cellOf(side, x, y) !== i) bad++;
        }
      }
      expect(bad).toBe(0);
    }
  });

  it("cell (127, 127) of a 65,536 map reads only tiles up to 65,535", () => {
    const pts = samplePoints(65_536, 127 * 128 + 127);
    expect(Math.max(...pts.map(([x, y]) => Math.max(x, y)))).toBeLessThanOrEqual(65_535);
  });

  it("2,064: a partial last cell clamps to the last tile", () => {
    const pts = samplePoints(2064, 64 * 65 + 64);
    expect(pts.every(([x, y]) => x < 2064 && y < 2064)).toBe(true);
    expect(pts.filter(([x]) => x === 2063)).toHaveLength(8);
  });

  it("isSamplePoint agrees with the point lists, including clamped tiles", () => {
    const side = 2064;
    const set = new Set<string>();
    const g = gridSide(side);
    for (let i = 0; i < g * g; i++) for (const [x, y] of samplePoints(side, i)) set.add(key(x, y));
    let bad = 0;
    for (let y = 2030; y < side; y++) {
      for (let x = 2030; x < side; x++) if (isSamplePoint(side, x, y) !== set.has(key(x, y))) bad++;
    }
    for (let y = 0; y < 70; y++) {
      for (let x = 0; x < 70; x++) if (isSamplePoint(side, x, y) !== set.has(key(x, y))) bad++;
    }
    expect(bad).toBe(0);
    expect(isSamplePoint(side, -1, 0)).toBe(false);
    expect(isSamplePoint(side, 0, side)).toBe(false);
  });
});

describe("terrain class and the point query", () => {
  it("maps the real tile kinds", () => {
    expect(terrainClass(GROUND_TILE)).toBe(CLASS_GROUND);
    expect(terrainClass(TREE_TILE)).toBe(CLASS_TREES);
    expect(terrainClass(ROCK_TILE)).toBe(CLASS_ROCK);
    expect(terrainClass(ORE_TILE)).toBe(CLASS_ORE);
    expect(terrainClass(WATER_TILE)).toBe(CLASS_WATER);
    expect(terrainClass({ ...ORE_TILE, amount: 0 })).toBe(CLASS_GROUND);
  });

  it("pointClass prefers an existing chunk tile, else the generator", () => {
    const read = (x: number) => (x === 1 ? WATER_TILE : undefined);
    expect(pointClass(read, () => TREE_TILE, 1, 0)).toBe(CLASS_WATER);
    expect(pointClass(read, () => TREE_TILE, 2, 0)).toBe(CLASS_TREES);
  });

  it("a cell read before its chunk exists and after it is made gives the same character", () => {
    for (const seed of [1, 2, 3]) {
      const settings: WorldSettings = { side: 128, orePlenty: "normal" };
      const gen = (x: number, y: number) => generateTile(seed, x, y, settings);
      const before = createOverview({ side: 128, readTile: () => undefined, genTile: gen });
      before.build();
      const chunks = new Map<string, ReturnType<typeof generateChunk>>();
      for (let cy = 0; cy < 8; cy++)
        for (let cx = 0; cx < 8; cx++)
          chunks.set(key(cx, cy), generateChunk(seed, cx, cy, settings));
      const read = (x: number, y: number): Tile | undefined => {
        const c = chunks.get(key(x >> 4, y >> 4));
        if (!c) return undefined;
        const i = (y & 15) * 16 + (x & 15);
        return {
          ground: c.ground[i] as number,
          overlay: c.overlay[i] as number,
          amount: c.amount[i] as number,
        };
      };
      const after = createOverview({ side: 128, readTile: read, genTile: () => GROUND_TILE });
      after.build();
      expect(after.grid()).toBe(before.grid());
      // Half of the chunks exist: still the same.
      const half = createOverview({
        side: 128,
        readTile: (x, y) => ((x >> 4) % 2 === 0 ? read(x, y) : undefined),
        genTile: gen,
      });
      half.build();
      expect(half.grid()).toBe(before.grid());
      expect(new Set(before.grid()).size).toBeGreaterThan(1);
    }
  });

  it("generateTile equals generateChunk for 64 chunks of 10 seeds at 65,536 tiles", () => {
    const settings: WorldSettings = { side: 65_536, orePlenty: "normal" };
    for (let seed = 1; seed <= 10; seed++) {
      for (let j = 0; j < 8; j++) {
        for (let i = 0; i < 8; i++) {
          const cx = 2044 + i;
          const cy = 2044 + j;
          const chunk = generateChunk(seed, cx, cy, settings);
          for (let ty = 0; ty < 16; ty += 3) {
            for (let tx = 0; tx < 16; tx += 3) {
              const t = generateTile(seed, cx * 16 + tx, cy * 16 + ty, settings);
              const n = ty * 16 + tx;
              expect([t.ground, t.overlay, t.amount]).toEqual([
                chunk.ground[n],
                chunk.overlay[n],
                chunk.amount[n],
              ]);
            }
          }
        }
      }
    }
  });
});

describe("tie order", () => {
  /** Cell 0 of a 64 map (4-tile cells: its 16 samples are its 16 tiles) with these classes. */
  const cellWith = (classes: number[]): string => {
    const w = fakeWorld(64, (x, y) =>
      x < 4 && y < 4 ? (BY_CLASS[classes[y * 4 + x] as number] as Tile) : GROUND_TILE,
    );
    w.ov.build();
    return w.ov.grid()[0] as string;
  };
  /** Class, count, class, count, ...: that many points of each class. */
  const mix = (...pairs: number[]): number[] =>
    pairs.flatMap((k, i) => (i % 2 === 0 ? Array(pairs[i + 1]).fill(k) : []));

  it("the most common class wins", () => {
    expect(cellWith(mix(CLASS_GROUND, 9, CLASS_WATER, 7))).toBe("0");
    expect(cellWith(mix(CLASS_TREES, 9, CLASS_ORE, 7))).toBe("1");
  });

  it("a tie goes to the rarer class: water, ore, rock, trees, ground", () => {
    expect(cellWith(mix(CLASS_GROUND, 8, CLASS_WATER, 8))).toBe("4");
    expect(cellWith(mix(CLASS_GROUND, 8, CLASS_ORE, 8))).toBe("3");
    expect(cellWith(mix(CLASS_GROUND, 8, CLASS_ROCK, 8))).toBe("2");
    expect(cellWith(mix(CLASS_GROUND, 8, CLASS_TREES, 8))).toBe("1");
    expect(cellWith(mix(CLASS_ORE, 8, CLASS_WATER, 8))).toBe("4");
    expect(cellWith(mix(CLASS_ROCK, 8, CLASS_ORE, 8))).toBe("3");
    expect(cellWith(mix(CLASS_TREES, 8, CLASS_ROCK, 8))).toBe("2");
    const four = [CLASS_GROUND, 4, CLASS_TREES, 4, CLASS_ROCK, 4] as const;
    expect(cellWith(mix(...four, CLASS_ORE, 4))).toBe("3");
    expect(cellWith(mix(...four, CLASS_WATER, 4))).toBe("4");
    expect(cellWith(mix(CLASS_GROUND, 6, CLASS_TREES, 5, CLASS_ROCK, 5))).toBe("0");
  });
});

describe("build and bound", () => {
  it("65,536 map: 128 x 128 cells, 16,384 characters, 3 pieces within the area piece, bounded queries", () => {
    const w = fakeWorld(65_536, AREA);
    w.ov.build();
    expect(w.ov.cellTiles).toBe(512);
    expect(w.ov.gridSide).toBe(128);
    const grid = w.ov.grid();
    expect(grid).toHaveLength(16_384);
    expect(w.ov.ver).toBe(1);
    expect(w.gens).toBeLessThanOrEqual(16_384 * 16);
    expect(w.reads).toBeLessThanOrEqual(16_384 * 16);
    expect(w.maxX).toBeLessThanOrEqual(65_535);
    expect(w.maxY).toBeLessThanOrEqual(65_535);
    expect(w.ov.pin(1)).toBe(true);
    const pieces = w.ov.pieces(1);
    expect(pieces).toHaveLength(3);
    expect(pieces.map((p) => p.g.length)).toEqual([7680, 7680, 1024]);
    expect(pieces.map((p) => p.row)).toEqual([0, 60, 120]);
    expect(pieces.map((p) => p.g).join("")).toBe(grid);
    for (const p of pieces) {
      // The core measures the relay `msg` wrapper; allow 400 bytes for both wrappers.
      const bytes = new TextEncoder().encode(JSON.stringify(p)).length;
      expect(bytes).toBeLessThan(7_800);
      expect(bytes + 400).toBeLessThanOrEqual(8192);
    }
  });

  it("real generator, 128 map: one point query per sample, at most 16 per cell", () => {
    const settings: WorldSettings = { side: 128, orePlenty: "normal" };
    let queries = 0;
    const ov = createOverview({
      side: 128,
      readTile: () => undefined,
      genTile: (x, y) => {
        queries++;
        return generateTile(1, x, y, settings);
      },
    });
    ov.build();
    expect(queries).toBe(32 * 32 * 16);
    expect(ov.grid()).toHaveLength(1024);
    expect(new Set(ov.grid()).size).toBeGreaterThan(1);
  });

  it("a coarse cell spanning chunks that do not exist is built and refreshed with no chunk", () => {
    const w = fakeWorld(65_536, () => GROUND_TILE);
    w.ov.build();
    expect(w.ov.grid()[0]).toBe("0");
    w.reads = 0;
    // (64, 64) is a sample point of cell 0 (offsets 64, 192, 320, 448).
    expect(isSamplePoint(65_536, 64, 64)).toBe(true);
    w.set(64, 64, WATER_TILE);
    expect(w.reads).toBe(16);
    expect(w.ov.tick()).toBeNull();
    for (const [x, y] of [
      [192, 64],
      [320, 64],
      [448, 64],
      [64, 192],
      [192, 192],
    ] as const) {
      w.set(x, y, WATER_TILE);
    }
    // 6 of 16 water: still ground. Three more make 9.
    expect(w.ov.tick()).toBeNull();
    for (const [x, y] of [
      [320, 192],
      [448, 192],
      [64, 320],
    ] as const)
      w.set(x, y, WATER_TILE);
    expect(w.ov.tick()).toEqual({ from: 1, to: 2, cells: [[0, "4"]] });
  });

  it("the alphabet is 32 one-byte symbols", () => {
    expect(OVERVIEW_ALPHABET).toHaveLength(32);
    expect(new Set(OVERVIEW_ALPHABET).size).toBe(32);
    expect(JSON.stringify(OVERVIEW_ALPHABET)).toBe(`"${OVERVIEW_ALPHABET}"`);
  });
});

describe("building dots", () => {
  it("a build and a removal change the cell; the last removal clears the dot", () => {
    const w = fakeWorld(64);
    w.ov.build();
    w.ov.buildingAdded(1, 1);
    w.ov.buildingAdded(2, 2);
    expect(w.ov.tick()).toEqual({ from: 1, to: 2, cells: [[0, "8"]] });
    w.ov.buildingRemoved(1, 1);
    expect(w.ov.tick()).toBeNull();
    expect(w.ov.grid()[0]).toBe("8");
    w.ov.buildingRemoved(2, 2);
    expect(w.ov.tick()).toEqual({ from: 2, to: 3, cells: [[0, "0"]] });
    expect(w.ov.dotCells()).toBe(0);
  });

  it("counts are kept from the round's start, before the grid exists; sparse", () => {
    const w = fakeWorld(65_536);
    w.ov.buildingAdded(10, 10);
    w.ov.buildingAdded(20, 20);
    w.ov.buildingAdded(40_000, 40_000);
    expect(w.ov.dotCells()).toBe(2);
    expect(w.ov.built).toBe(false);
    w.ov.buildingRemoved(10, 10);
    w.ov.build();
    expect(w.ov.grid()[0]).toBe("8");
    expect(w.ov.grid()[cellOf(65_536, 40_000, 40_000)]).toBe("8");
    expect(w.ov.grid().replaceAll("0", "")).toBe("88");
    w.ov.buildingRemoved(20, 20);
    w.ov.buildingRemoved(5, 5); // none there: ignored
    expect(w.ov.tick()?.cells).toEqual([[0, "0"]]);
  });

  it("a dot adds 8 to the terrain class", () => {
    const w = fakeWorld(64, () => WATER_TILE);
    w.ov.build();
    w.ov.buildingAdded(0, 0);
    expect(w.ov.tick()?.cells).toEqual([[0, "C"]]);
  });

  it("a change made and undone in one tick makes no batch", () => {
    const w = fakeWorld(64);
    w.ov.build();
    w.ov.buildingAdded(1, 1);
    w.ov.buildingRemoved(1, 1);
    expect(w.ov.tick()).toBeNull();
    expect(w.ov.ver).toBe(1);
  });
});

describe("terrain refresh", () => {
  const cellOfOre = (x: number, y: number) => (x < 4 && y < 4 ? ORE_TILE : GROUND_TILE);

  it("emptying ore changes the cell when the majority changes", () => {
    const w = fakeWorld(64, cellOfOre);
    w.ov.build();
    expect(w.ov.grid()[0]).toBe("3");
    const empty: Tile = { ground: GROUND, overlay: 1, amount: 0 };
    for (let n = 0; n < 8; n++) {
      w.set(n % 4, Math.floor(n / 4), empty);
      expect(w.ov.tick()).toBeNull(); // 8 left of 16 is a tie, ore is rarer
    }
    w.set(0, 2, empty);
    expect(w.ov.tick()).toEqual({ from: 1, to: 2, cells: [[0, "0"]] });
  });

  it("chopping a tree and planting a sapling", () => {
    const w = fakeWorld(64, (x, y) => (x < 4 && y < 4 ? TREE_TILE : GROUND_TILE));
    w.ov.build();
    for (let n = 0; n < 8; n++) w.set(n % 4, Math.floor(n / 4), GROUND_TILE);
    expect(w.ov.tick()).toBeNull();
    w.set(0, 2, GROUND_TILE);
    expect(w.ov.tick()?.cells).toEqual([[0, "0"]]);
  });

  it("planting saplings flips ground to trees at a tie", () => {
    const w = fakeWorld(64);
    w.ov.build();
    for (let n = 0; n < 7; n++) w.set(n % 4, Math.floor(n / 4), TREE_TILE);
    expect(w.ov.tick()).toBeNull(); // 7 trees of 16
    w.set(3, 1, TREE_TILE);
    expect(w.ov.tick()?.cells).toEqual([[0, "1"]]); // 8 trees of 16 is a tie, trees are rarer
  });

  it("an edit off the sample points changes nothing and reads nothing", () => {
    const w = fakeWorld(2048, () => WATER_TILE);
    w.ov.build();
    w.reads = 0;
    w.gens = 0;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (isSamplePoint(2048, x, y)) continue;
        w.set(x, y, GROUND_TILE);
      }
    }
    expect(w.reads + w.gens).toBe(0);
    expect(w.ov.tick()).toBeNull();
    // On a sample point the cell is read again from its 16 points.
    w.set(2, 2, GROUND_TILE);
    expect(w.reads).toBe(16);
    expect(w.ov.tick()).toBeNull();
  });

  it("2,064: every query is in bounds, including an edit to a clamped edge tile", () => {
    const side = 2064;
    const w = fakeWorld(side);
    w.ov.build();
    expect(w.ov.gridSide).toBe(65);
    expect(w.maxX).toBeLessThan(side);
    expect(isSamplePoint(side, 2063, 2063)).toBe(true);
    expect(isSamplePoint(side, 2062, 2063)).toBe(false);
    const cell = 64 * 65 + 64;
    // Water at (2063, 2063) counts 4 points, (2063, 2052) 2 more, (2063, 2060) 2 more: 8, a tie.
    w.set(2063, 2063, WATER_TILE);
    w.set(2063, 2052, WATER_TILE);
    expect(w.ov.tick()).toBeNull();
    w.set(2063, 2060, WATER_TILE);
    expect(w.ov.tick()).toEqual({ from: 1, to: 2, cells: [[cell, "4"]] });
    expect(w.maxX).toBeLessThan(side);
    expect(w.maxY).toBeLessThan(side);
  });

  it("an edit before the first request shows in the first grid; one after arrives as a delta", () => {
    const w = fakeWorld(64, cellOfOre);
    const empty: Tile = { ground: GROUND, overlay: 1, amount: 0 };
    for (let n = 0; n < 9; n++) w.set(n % 4, Math.floor(n / 4), empty);
    expect(w.reads + w.gens).toBe(0);
    expect(w.ov.built).toBe(false);
    w.ov.build();
    expect(w.ov.grid()[0]).toBe("0");
    expect(w.ov.ver).toBe(1);
    w.set(4, 0, ORE_TILE);
    w.set(5, 0, ORE_TILE);
    for (let x = 4; x < 8; x++) for (let y = 0; y < 4; y++) w.set(x, y, WATER_TILE);
    expect(w.ov.tick()?.cells).toEqual([[1, "4"]]);
  });
});

describe("versions and the ring", () => {
  const at = (i: number): [number, number] => [(i % 16) * 4, Math.floor(i / 16) * 4];

  it("ver is 1 when built and goes up by one per batch; deltaFrom merges, last write wins", () => {
    const w = fakeWorld(64);
    expect(w.ov.ver).toBe(0);
    w.ov.build();
    w.ov.build();
    expect(w.ov.ver).toBe(1);
    w.ov.buildingAdded(0, 0);
    w.ov.buildingAdded(4, 0);
    expect(w.ov.tick()?.to).toBe(2);
    w.ov.buildingRemoved(0, 0);
    w.ov.buildingAdded(8, 0);
    expect(w.ov.tick()?.to).toBe(3);
    expect(w.ov.deltaFrom(1)).toEqual({
      k: "ovd",
      from: 1,
      to: 3,
      cells: [
        [0, "0"],
        [1, "8"],
        [2, "8"],
      ],
    });
    expect(w.ov.deltaFrom(2)).toEqual({
      k: "ovd",
      from: 2,
      to: 3,
      cells: [
        [0, "0"],
        [2, "8"],
      ],
    });
    expect(w.ov.deltaFrom(3)?.cells).toEqual([]);
    expect(w.ov.deltaFrom(4)).toBeNull();
    expect(w.ov.deltaFrom(0)).toBeNull();
  });

  it("the grid is the version's grid: edits not yet batched are not in it", () => {
    const w = fakeWorld(64);
    w.ov.build();
    w.ov.buildingAdded(0, 0);
    expect(w.ov.grid()[0]).toBe("0");
    expect(w.ov.liveGrid()[0]).toBe("8");
    w.ov.tick();
    expect(w.ov.grid()[0]).toBe("8");
  });

  it("the ring keeps the last 64 batches", () => {
    const w = fakeWorld(64);
    w.ov.build();
    for (let i = 0; i < 64; i++) {
      w.ov.buildingAdded(...at(i));
      w.ov.tick();
    }
    expect(w.ov.ver).toBe(65);
    expect(w.ov.deltaFrom(1)?.cells).toHaveLength(64);
    w.ov.buildingAdded(...at(64));
    w.ov.tick();
    expect(w.ov.deltaFrom(1)).toBeNull();
    expect(w.ov.deltaFrom(2)?.cells).toHaveLength(64);
  });

  it("pins are shared per version and dropped when none uses them", () => {
    const w = fakeWorld(64);
    w.ov.build();
    expect(w.ov.pin(2)).toBe(false);
    expect(w.ov.pin(1)).toBe(true);
    expect(w.ov.pin(1)).toBe(true);
    w.ov.buildingAdded(0, 0);
    w.ov.tick();
    expect(w.ov.pieces(1)[0]?.g[0]).toBe("0"); // still the old copy
    expect(w.ov.pinned()).toBe(1);
    w.ov.release(1);
    expect(w.ov.pinned()).toBe(1);
    w.ov.release(1);
    expect(w.ov.pinned()).toBe(0);
    expect(w.ov.pieces(1)).toEqual([]);
  });
});

describe("guest cache", () => {
  const build = (side: number, base = AREA) => {
    const w = fakeWorld(side, base);
    w.ov.build();
    w.ov.pin(1);
    return { w, pieces: w.ov.pieces(1) };
  };

  it("installs a complete grid, in any piece order, and names the version", () => {
    const { w, pieces } = build(2048);
    const cache = createOverviewCache();
    expect(overviewVersion(cache)).toBeNull();
    expect(applyOverviewPiece(cache, pieces[2])).toBe("partial");
    expect(applyOverviewPiece(cache, pieces[0])).toBe("partial");
    expect(applyOverviewPiece(cache, pieces[1])).toBe("installed");
    expect(overviewVersion(cache)).toBe(1);
    expect(cache.grid).toBe(w.ov.grid());
    expect(cache.width).toBe(128);
  });

  it("a small grid in one or two pieces", () => {
    for (const side of [64, 576]) {
      const { w, pieces } = build(side);
      const cache = createOverviewCache();
      const results = pieces.map((p) => applyOverviewPiece(cache, p));
      expect(results.at(-1)).toBe("installed");
      expect(cache.grid).toBe(w.ov.grid());
      expect(cache.width).toBe(gridSide(side));
    }
  });

  it("a newer ver drops the assembly; older or duplicate pieces are ignored", () => {
    const w = fakeWorld(2048, AREA);
    w.ov.build();
    w.ov.pin(1);
    const old = w.ov.pieces(1);
    w.ov.buildingAdded(0, 0);
    w.ov.tick();
    w.ov.pin(2);
    const fresh = w.ov.pieces(2);
    const cache = createOverviewCache();
    expect(applyOverviewPiece(cache, old[0])).toBe("partial");
    expect(applyOverviewPiece(cache, old[0])).toBe("ignored");
    expect(applyOverviewPiece(cache, fresh[0])).toBe("partial");
    expect(applyOverviewPiece(cache, old[1])).toBe("ignored");
    expect(applyOverviewPiece(cache, fresh[1])).toBe("partial");
    expect(applyOverviewPiece(cache, fresh[1])).toBe("ignored");
    expect(applyOverviewPiece(cache, fresh[2])).toBe("installed");
    expect(cache.ver).toBe(2);
    expect(applyOverviewPiece(cache, old[2])).toBe("ignored");
    expect(applyOverviewPiece(cache, fresh[0])).toBe("ignored");
    expect(cache.grid).toBe(w.ov.grid());
  });

  it("a delta applies only on its from, and twice gives the same grid", () => {
    const { w, pieces } = build(2048);
    const cache = createOverviewCache();
    const delta = { k: "ovd", from: 1, to: 2, cells: [[5, "8"]] };
    expect(applyOverviewPiece(cache, delta)).toBe("ignored"); // before the grid
    expect(cache.ver).toBeNull();
    for (const p of pieces) applyOverviewPiece(cache, p);
    expect(applyOverviewPiece(cache, { ...delta, from: 2, to: 3 })).toBe("ignored"); // a gap
    expect(applyOverviewPiece(cache, delta)).toBe("delta");
    const once = cache.grid;
    expect(cache.ver).toBe(2);
    expect(applyOverviewPiece(cache, delta)).toBe("ignored"); // from no longer matches
    expect(cache.grid).toBe(once);
    expect(cache.grid?.[5]).toBe("8");
    expect(once?.length).toBe(w.ov.grid().length);
  });

  it("reset forgets everything; bad input is invalid", () => {
    const { pieces } = build(64);
    const cache = createOverviewCache();
    applyOverviewPiece(cache, pieces[0]);
    expect(cache.ver).toBe(1);
    resetOverviewCache(cache);
    expect(cache).toEqual(createOverviewCache());
    for (const bad of [
      null,
      7,
      { k: "x" },
      { k: "ov", ver: 1, i: 0, n: 1, row: 0, g: "zz" },
      { k: "ov", ver: 1, i: 1, n: 1, row: 60, g: "00" },
      { k: "ov", ver: 1, i: 0, n: 1, row: 5, g: "00" },
      { k: "ov", ver: 1, i: 0, n: 1, row: 0, g: "000" }, // 3 is not a square
      { k: "ov", ver: 0, i: 0, n: 1, row: 0, g: "0000" },
      { k: "ovd", from: 2, to: 2, cells: [] },
    ]) {
      expect(applyOverviewPiece(cache, bad)).toBe("invalid");
    }
    expect(cache.ver).toBeNull();
    applyOverviewPiece(cache, pieces[0]);
    expect(applyOverviewPiece(cache, { k: "ovd", from: 1, to: 2, cells: [[999_999, "1"]] })).toBe(
      "invalid",
    );
    expect(applyOverviewPiece(cache, { k: "ovd", from: 1, to: 2, cells: [[0, "zz"]] })).toBe(
      "invalid",
    );
    expect(cache.ver).toBe(1);
  });
});

describe("delivery per seat", () => {
  /** An owner world, its delivery, and one guest cache per seat. */
  function table(fits: (d: unknown) => boolean = () => true, prebuilt = true) {
    const w = fakeWorld(2048, AREA);
    // Most tests are about delivery, not about the sliced build: the grid is there already.
    if (prebuilt) w.ov.build();
    const del = createOverviewDelivery({ overview: w.ov, fits });
    const guests = new Map<number, ReturnType<typeof createOverviewCache>>();
    const guest = (seat: number) => {
      const have = guests.get(seat);
      if (have) return have;
      const made = createOverviewCache();
      guests.set(seat, made);
      return made;
    };
    const results: string[] = [];
    const deliver = (outs: OverviewOut[], only?: (o: OverviewOut, n: number) => boolean) => {
      outs.forEach((o, n) => {
        if (only && !only(o, n)) return;
        results.push(applyOverviewPiece(guest(o.seat as number), o.d));
      });
    };
    const ackOf = (seat: number) => del.ack(seat, overviewVersion(guest(seat)));
    let next = 0;
    const edit = () => {
      w.ov.buildingAdded((next % 128) * 16, Math.floor(next / 128) * 16);
      next++;
    };
    return { w, del, guest, deliver, ackOf, edit, results };
  }

  it("entry before the build: the seat waits in none; slices build; the finishing tick sends", () => {
    const t = table(() => true, false);
    expect(t.w.ov.built).toBe(false);
    expect(t.del.need(1)).toEqual([]);
    expect(t.del.need(2)).toEqual([]);
    expect(t.del.state(1)).toEqual({ s: "none" });
    // 128 x 128 cells, 2,048 a slice: 8 save ticks; the 8th starts the transfers.
    for (let tick = 1; tick < 8; tick++) {
      expect(t.del.saveTick(), `tick ${tick}`).toEqual([]);
      expect(t.w.ov.buildDone()).toBe(tick * 2048);
      expect(t.del.state(1)).toEqual({ s: "none" });
    }
    const outs = t.del.saveTick();
    expect(t.w.ov.built).toBe(true);
    expect(outs).toHaveLength(6);
    expect(outs.map((o) => o.seat)).toEqual([1, 1, 1, 2, 2, 2]);
    expect(t.del.state(1)).toEqual({ s: "sending", v: 1 });
    expect(t.w.ov.pinned()).toBe(1);
    t.deliver(outs);
    t.ackOf(1);
    t.ackOf(2);
    expect(t.guest(2).grid).toBe(t.w.ov.grid());
    expect(t.del.saveTick()).toEqual([]);
  });

  it("nobody waiting and nothing started: the save tick builds nothing", () => {
    const t = table(() => true, false);
    expect(t.del.saveTick()).toEqual([]);
    expect(t.w.ov.buildDone()).toBe(0);
  });

  it("a seat that leaves while waiting is never sent; a built grid from elsewhere starts the rest", () => {
    const t = table(() => true, false);
    t.del.need(1);
    t.del.need(2);
    t.del.leave(1);
    t.w.ov.build(); // the owner's own minimap built it
    const outs = t.del.saveTick();
    expect(outs).toHaveLength(3);
    expect(outs.every((o) => o.seat === 2)).toBe(true);
  });

  it("a seat that asks again or is reset while waiting keeps waiting once", () => {
    const t = table(() => true, false);
    t.del.need(1);
    t.del.need(1);
    expect(t.del.areaReset(1)).toEqual([]);
    t.w.ov.build();
    expect(t.del.saveTick()).toHaveLength(3);
  });

  it("entry: pins and queues 3 pieces first; the ack moves the seat to have and unpins", () => {
    const t = table();
    expect(t.w.ov.built).toBe(true);
    const outs = t.del.need(1);
    expect(outs).toHaveLength(3);
    expect(outs.every((o) => o.front && o.d.k === "ov")).toBe(true);
    expect(t.w.ov.pinned()).toBe(1);
    expect(t.del.state(1)).toEqual({ s: "sending", v: 1 });
    t.deliver(outs);
    expect(t.ackOf(1)).toEqual([]);
    expect(t.del.state(1)).toEqual({ s: "have", v: 1, pending: null });
    expect(t.w.ov.pinned()).toBe(0);
    expect(t.guest(1).grid).toBe(t.w.ov.grid());
  });

  it("edits during a transfer reach the guest as one delta from v after its ack", () => {
    const t = table();
    const outs = t.del.need(1);
    t.edit();
    expect(t.del.saveTick()).toEqual([]); // sending: nothing goes yet
    t.edit();
    expect(t.del.saveTick()).toEqual([]);
    expect(t.w.ov.ver).toBe(3);
    t.deliver(outs);
    t.ackOf(1);
    const sent = t.del.saveTick(); // ver > v, no new batch needed
    expect(sent).toHaveLength(1);
    expect(sent[0]?.front).toBe(false);
    expect(sent[0]?.d).toMatchObject({ k: "ovd", from: 1, to: 3 });
    expect(t.del.saveTick()).toEqual([]); // the delta waits for its ack
    t.deliver(sent);
    expect(t.guest(1).grid).toBe(t.w.ov.grid());
    t.ackOf(1);
    expect(t.del.state(1)).toEqual({ s: "have", v: 3, pending: null });
    expect(t.del.saveTick()).toEqual([]);
  });

  it("a guest stalled past 64 batches gets a full transfer at the current version", () => {
    const t = table();
    t.deliver(t.del.need(1));
    t.ackOf(1);
    const sizes: number[] = [];
    let last: OverviewOut[] = [];
    for (let n = 1; n <= 65; n++) {
      t.edit();
      last = t.del.saveTick();
      sizes.push(last.length);
    }
    expect(sizes[0]).toBe(1);
    expect(sizes.slice(1, 64).every((s) => s === 0)).toBe(true);
    expect(sizes[64]).toBe(3);
    expect(last.every((o) => o.front && o.d.k === "ov" && o.d.ver === 66)).toBe(true);
    expect(t.del.state(1)).toEqual({ s: "sending", v: 66 });
    t.deliver(last);
    t.ackOf(1);
    expect(t.guest(1).grid).toBe(t.w.ov.grid());
  });

  it("a delta that does not fit one area piece gets a full transfer", () => {
    const t = table((d) => JSON.stringify(d).length < 200);
    t.deliver(t.del.need(1));
    t.ackOf(1);
    t.edit();
    const small = t.del.saveTick();
    expect(small[0]?.d.k).toBe("ovd");
    t.deliver(small);
    t.ackOf(1);
    for (let i = 0; i < 40; i++) t.edit();
    const big = t.del.saveTick();
    expect(big).toHaveLength(3);
    expect(big[0]?.d).toMatchObject({ k: "ov", ver: 3 });
    t.deliver(big);
    t.ackOf(1);
    expect(t.guest(1).grid).toBe(t.w.ov.grid());
  });

  it("areaReset while sending restarts from piece 0 at the current version; installs once", () => {
    const t = table();
    const first = t.del.need(1);
    t.deliver(first, (_, n) => n === 0); // the link drops after piece 0
    t.edit();
    t.del.saveTick();
    const again = t.del.areaReset(1);
    expect(again).toHaveLength(3);
    expect(again[0]?.d).toMatchObject({ k: "ov", ver: 2, i: 0 });
    expect(t.w.ov.pinned()).toBe(1); // the old pin is released, the new one held
    t.deliver(again);
    t.deliver(first, (_, n) => n > 0); // stale pieces of version 1 straggle in: ignored
    expect(t.results.slice(-2)).toEqual(["ignored", "ignored"]);
    expect(t.results.filter((r) => r === "installed")).toHaveLength(1);
    expect(t.guest(1).ver).toBe(2);
    expect(t.guest(1).grid).toBe(t.w.ov.grid());
    t.ackOf(1);
    expect(t.del.state(1)).toEqual({ s: "have", v: 2, pending: null });
  });

  it("areaReset while have forgets a waiting delta; the next tick sends from v again", () => {
    const t = table();
    t.deliver(t.del.need(1));
    t.ackOf(1);
    t.edit();
    const lost = t.del.saveTick();
    expect(lost).toHaveLength(1); // never delivered
    expect(t.del.areaReset(1)).toEqual([]);
    expect(t.del.state(1)).toEqual({ s: "have", v: 1, pending: null });
    const resent = t.del.saveTick();
    expect(resent).toHaveLength(1);
    expect(resent[0]?.d).toEqual(lost[0]?.d);
    t.deliver(resent);
    // The same as an unbroken delivery to another seat.
    const outs = t.del.need(2);
    t.deliver(outs);
    expect(t.guest(1).grid).toBe(t.guest(2).grid);
  });

  it("a delta before the grid is ignored and the ack makes the owner send the grid", () => {
    const t = table();
    t.deliver(t.del.need(1));
    t.ackOf(1);
    t.edit();
    const delta = t.del.saveTick();
    resetOverviewCache(t.guest(1)); // the guest lost its cache
    t.deliver(delta);
    expect(t.results.at(-1)).toBe("ignored");
    const outs = t.ackOf(1); // ov null while the owner thinks it has v
    expect(outs).toHaveLength(3);
    t.deliver(outs);
    expect(t.guest(1).grid).toBe(t.w.ov.grid());
  });

  it("an ack above ver, or below the seat's version, restarts as none", () => {
    const t = table();
    t.deliver(t.del.need(1));
    t.ackOf(1);
    expect(t.del.ack(1, 99)).toHaveLength(3);
    expect(t.del.state(1)).toEqual({ s: "sending", v: 1 });
    t.deliver(t.del.areaReset(1));
    t.ackOf(1);
    t.edit();
    t.deliver(t.del.saveTick());
    t.ackOf(1);
    expect(t.del.state(1)).toEqual({ s: "have", v: 2, pending: null });
    expect(t.del.ack(1, 1)).toHaveLength(3);
    // While sending, a null ack is the normal "not complete yet": no restart.
    expect(t.del.ack(1, null)).toEqual([]);
    expect(t.del.state(1)).toEqual({ s: "sending", v: 2 });
  });

  it("a new cacheId or worldEpoch (need again) starts over; seats share one pinned copy", () => {
    const t = table();
    const a = t.del.need(1);
    const b = t.del.need(2);
    expect(t.w.ov.pinned()).toBe(1);
    t.deliver(a);
    t.deliver(b);
    t.ackOf(1);
    expect(t.w.ov.pinned()).toBe(1);
    t.ackOf(2);
    expect(t.w.ov.pinned()).toBe(0);
    resetOverviewCache(t.guest(1));
    const again = t.del.need(1);
    expect(again).toHaveLength(3);
    expect(t.del.state(1)).toEqual({ s: "sending", v: 1 });
    t.del.leave(1);
    expect(t.del.state(1)).toEqual({ s: "none" });
    expect(t.w.ov.pinned()).toBe(0);
    expect(t.del.ack(1, 1)).toEqual([]);
    expect(t.del.areaReset(1)).toEqual([]);
  });
});

describe("sliced build (d258)", () => {
  it("a build in slices of 2,048 cells equals one build, edits in between included", () => {
    const side = 2048; // 16-tile cells, 128 x 128
    const one = fakeWorld(side, AREA);
    const sliced = fakeWorld(side, AREA);
    const edit = (w: ReturnType<typeof fakeWorld>) => {
      w.ov.buildingAdded(5, 5); // cell 0: already built after the first slice
      w.ov.buildingAdded(2000, 2000); // a late cell
      w.ov.buildingAdded(2001, 2001); // the same cell: a count of 2
      w.set(2, 2, WATER_TILE); // sample point of cell 0 (offset 2 of 16)
      w.set(2000 - (2000 % 16) + 2, 2000 - (2000 % 16) + 2, ORE_TILE);
      w.ov.buildingRemoved(5, 5);
      w.ov.buildingAdded(5, 5);
    };
    sliced.ov.buildStep();
    expect(sliced.ov.built).toBe(false);
    expect(sliced.ov.buildDone()).toBe(2048);
    expect(sliced.ov.ver).toBe(0);
    expect(sliced.ov.grid()).toBe("");
    edit(sliced);
    edit(one);
    while (!sliced.ov.buildStep());
    one.ov.build();
    expect(sliced.ov.built).toBe(true);
    expect(sliced.ov.ver).toBe(1);
    expect(sliced.ov.grid()).toBe(one.ov.grid());
    expect(sliced.ov.liveGrid()).toBe(one.ov.liveGrid());
    // Nothing from the build is a batch: the first tick has nothing to say.
    expect(sliced.ov.tick()).toBeNull();
  });

  it("buildStep after the build does nothing; the slice is at least one cell", () => {
    const w = fakeWorld(64);
    expect(w.ov.buildStep(0)).toBe(false);
    expect(w.ov.buildDone()).toBe(1);
    expect(w.ov.buildStep(1_000_000)).toBe(true);
    expect(w.ov.buildStep()).toBe(true);
    expect(w.ov.buildDone()).toBe(16 * 16);
  });

  it("at 65,536 tiles the whole build is 8 slices and never makes a chunk", () => {
    const w = fakeWorld(65_536);
    let slices = 0;
    while (!w.ov.buildStep()) slices++;
    expect(slices + 1).toBe(8);
    expect(w.ov.grid().length).toBe(16_384);
    expect(w.gens).toBeLessThanOrEqual(16_384 * 16);
  });
});

describe("overview after a load", () => {
  it("the rebuilt grid equals the grid before the save", () => {
    const side = 576;
    const base = (x: number, y: number) => BY_CLASS[((x >> 4) + (y >> 5)) % 5] as Tile;
    const a = fakeWorld(side, base);
    a.ov.build();
    const buildings: [number, number][] = [
      [3, 3],
      [4, 5],
      [300, 200],
      [575, 575],
    ];
    for (const [x, y] of buildings) a.ov.buildingAdded(x, y);
    a.set(1, 1, WATER_TILE);
    for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) a.set(x, y, WATER_TILE);
    a.ov.tick();
    a.ov.buildingRemoved(4, 5);
    a.ov.tick();
    // After a load: a new world from the saved tiles and buildings, the grid built on request.
    const b = fakeWorld(side, base);
    for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) b.set(x, y, WATER_TILE);
    b.set(1, 1, WATER_TILE);
    for (const [x, y] of buildings) if (x !== 4) b.ov.buildingAdded(x, y);
    b.ov.build();
    expect(b.ov.grid()).toBe(a.ov.grid());
    expect(b.ov.grid()).toBe(a.ov.liveGrid());
    expect(b.ov.grid().length).toBe(72 * 72);
  });
});
