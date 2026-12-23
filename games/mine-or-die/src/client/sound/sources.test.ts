import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Item, NetRun } from "../../area/beltnet";
import { diffContent, emptyContent, fullPart } from "../../area/chunk";
import { type AreaCache, applyArea, beltsOf, cacheView, createAreaCache } from "../../area/guest";
import type { ChunkContent } from "../../area/wire";
import type { BeltQueue } from "../../beltflow";
import { SOUND, WORLD } from "../../tuning";
import { terrainOf, type WorldView } from "../../world";
import type { BeltReader } from "../beltruns";
import type { LoopName } from "./effects";
import {
  BELT_TILES,
  type ChunkChange,
  createSources,
  diffChunk,
  pickVoices,
  type Source,
} from "./sources";

const CHUNK = WORLD.chunk;
const SETTINGS = { side: 128, orePlenty: "normal" } as const;
const at = (x: number, y: number): string => String(y * CHUNK + x);

let nextId = 1;

/** A chunk's content with some things in it; positions are tiles inside the chunk. */
function content(f: (c: ChunkContent) => void): ChunkContent {
  const c = blank();
  f(c);
  return c;
}
/** An empty content with a valid (all open) blocked-tiles field. */
function blank(): ChunkContent {
  return { ...emptyContent(), bl: "0".repeat(64) };
}
const mine = (c: ChunkContent, x: number, y: number, status = 0): void => {
  c.b[at(x, y)] = ["mine", 0, nextId++, "p"];
  c.mn[at(x, y)] = [0, status, 10];
};
const smelter = (c: ChunkContent, x: number, y: number, status = 0): void => {
  c.b[at(x, y)] = ["smelter", 0, nextId++, "p"];
  c.mc[at(x, y)] = [-1, status];
};
const crafter = (c: ChunkContent, x: number, y: number, status = 0): void => {
  c.b[at(x, y)] = ["crafter-1", 0, nextId++, "p"];
  c.mc[at(x, y)] = [-1, status];
};
const arm = (c: ChunkContent, x: number, y: number, mode = 1): void => {
  c.b[at(x, y)] = ["arm", 0, nextId++, "p"];
  c.am[at(x, y)] = [-1, mode];
};
const belt = (c: ChunkContent, x: number, y: number, rot = 0): void => {
  c.b[at(x, y)] = ["belt", rot, nextId++, "p"];
};

/** Installs a full chunk. */
function install(cache: AreaCache, key: string, ver: number, c: ChunkContent): void {
  applyArea(cache, { k: "ch", key, ver, i: 0, n: 1, p: fullPart(c) });
}
/** Installs a diff on the version `from`. */
function installDiff(
  cache: AreaCache,
  key: string,
  ver: number,
  from: number,
  a: ChunkContent,
  b: ChunkContent,
): void {
  applyArea(cache, { k: "ch", key, ver, from, i: 0, n: 1, p: diffContent(a, b) });
}

const rigOf = (): { cache: AreaCache; world: () => WorldView } => {
  const cache = createAreaCache();
  return { cache, world: () => cacheView(cache, 7, SETTINGS) };
};

const NO_BELTS = { tile: () => undefined, runOf: () => undefined };
const loopsOf = (voices: readonly Source[]): LoopName[] => voices.map((v) => v.loop);

describe("machines near a point", () => {
  it("only working machines sound: mines, smelters, crafters, moving arms", () => {
    const { cache, world } = rigOf();
    install(
      cache,
      "0,0",
      1,
      content((c) => {
        mine(c, 2, 2);
        smelter(c, 5, 2);
        crafter(c, 8, 2);
        arm(c, 12, 2);
        mine(c, 2, 8, 1); // waiting
        mine(c, 6, 8, 2); // empty
        smelter(c, 9, 8, 1); // idle
        crafter(c, 12, 8, 3); // no fuel
        arm(c, 2, 12, 0); // idle
        arm(c, 5, 12, 2); // holding
      }),
    );
    const out = createSources().voices(cache, world(), NO_BELTS, 8, 8);
    // Four kinds, up to the cap of voices.
    expect(loopsOf(out).sort()).toEqual(["arm", "crafter", "mine", "smelter"]);
  });

  it("the place of a machine is the middle of the building, and its id is stable", () => {
    const { cache, world } = rigOf();
    install(
      cache,
      "0,0",
      1,
      content((c) => mine(c, 4, 6)),
    );
    const sources = createSources();
    const a = sources.voices(cache, world(), NO_BELTS, 5, 7)[0] as Source;
    expect(a.x).toBe(5);
    expect(a.y).toBe(7);
    expect(a.d).toBe(0);
    const id = a.id;
    expect(sources.voices(cache, world(), NO_BELTS, 9, 7)[0]?.id).toBe(id);
    expect(Number.isInteger(a.seed)).toBe(true);
  });

  it("machines out of hearing are silent, and a chunk that is not installed too", () => {
    const { cache, world } = rigOf();
    install(
      cache,
      "0,0",
      1,
      content((c) => mine(c, 1, 1)),
    );
    install(
      cache,
      "3,0",
      1,
      content((c) => mine(c, 1, 1)),
    );
    const sources = createSources();
    expect(sources.voices(cache, world(), NO_BELTS, 1, 1)).toHaveLength(1);
    expect(sources.voices(cache, world(), NO_BELTS, 1 + SOUND.hearingTiles + 3, 1)).toHaveLength(0);
    // Standing in the far chunk hears only that mine.
    const far = sources.voices(cache, world(), NO_BELTS, 3 * CHUNK + 2, 2);
    expect(far).toHaveLength(1);
    expect(far[0]?.x).toBe(3 * CHUNK + 2);
    // Nothing installed there.
    expect(sources.voices(cache, world(), NO_BELTS, 5 * CHUNK, 5 * CHUNK)).toHaveLength(0);
  });

  it("makes a chunk's list again only when its version or full install changed", () => {
    const { cache, world } = rigOf();
    const first = content((c) => mine(c, 3, 3));
    install(cache, "0,0", 1, first);
    const sources = createSources();
    const a = sources.voices(cache, world(), NO_BELTS, 3, 3)[0];
    expect(sources.voices(cache, world(), NO_BELTS, 3, 3)[0]).toBe(a);
    // A diff: version 2, the mine is waiting.
    const second = content((c) => {
      c.b = { ...first.b };
      c.mn = { [at(3, 3)]: [0, 1, 10] };
    });
    installDiff(cache, "0,0", 2, 1, first, second);
    expect(sources.voices(cache, world(), NO_BELTS, 3, 3)).toHaveLength(0);
    // The same version again as a full install is read again.
    install(cache, "0,0", 2, first);
    const again = sources.voices(cache, world(), NO_BELTS, 3, 3)[0];
    expect(again).toBeDefined();
    expect(again).not.toBe(a);
  });

  it("another cache starts over", () => {
    const one = rigOf();
    const two = rigOf();
    install(
      one.cache,
      "0,0",
      1,
      content((c) => mine(c, 3, 3)),
    );
    const sources = createSources();
    expect(sources.voices(one.cache, one.world(), NO_BELTS, 3, 3)).toHaveLength(1);
    expect(sources.voices(two.cache, two.world(), NO_BELTS, 3, 3)).toHaveLength(0);
    // And back again.
    expect(sources.voices(one.cache, one.world(), NO_BELTS, 3, 3)).toHaveLength(1);
  });
});

describe("the voices", () => {
  const src = (id: string, loop: LoopName, d: number): Source => ({
    id,
    loop,
    x: 0,
    y: 0,
    seed: 0,
    d,
    e: d,
  });

  it("never more than the limits: 6 in all, 2 of a kind, 1 belt", () => {
    const cands: Source[] = [];
    for (const loop of ["mine", "smelter", "crafter", "arm", "belt"] as const) {
      for (let i = 0; i < 5; i++) cands.push(src(`${loop}${i}`, loop, 1 + i));
    }
    const out = pickVoices(cands, new Set(), []);
    expect(out.length).toBeLessThanOrEqual(SOUND.maxMachineVoices);
    expect(out).toHaveLength(SOUND.maxMachineVoices);
    for (const loop of ["mine", "smelter", "crafter", "arm"] as const) {
      expect(out.filter((s) => s.loop === loop).length).toBeLessThanOrEqual(2);
    }
    expect(out.filter((s) => s.loop === "belt").length).toBeLessThanOrEqual(1);
  });

  it("keeps the nearest", () => {
    const cands = [
      src("far", "mine", 12),
      src("near", "mine", 2),
      src("mid", "mine", 6),
      src("nearer", "mine", 1),
    ];
    const out = pickVoices(cands, new Set(), []);
    expect(out.map((s) => s.id)).toEqual(["nearer", "near"]);
  });

  it("a kind that is full does not keep a nearer kind out of the total", () => {
    const cands = [
      src("m1", "mine", 1),
      src("m2", "mine", 2),
      src("m3", "mine", 3),
      src("s1", "smelter", 9),
    ];
    expect(pickVoices(cands, new Set(), []).map((s) => s.id)).toEqual(["m1", "m2", "s1"]);
  });

  it("a voice that sounds stays unless another is much nearer", () => {
    const chosen = new Set<string>();
    const first = pickVoices([src("a", "belt", 2), src("b", "belt", 4)], chosen, []);
    expect(first.map((s) => s.id)).toEqual(["a"]);
    // b is now a little nearer than a: a stays.
    const second = pickVoices([src("a", "belt", 3.5), src("b", "belt", 2.5)], chosen, []);
    expect(second.map((s) => s.id)).toEqual(["a"]);
    // b is much nearer: it takes over.
    const third = pickVoices([src("a", "belt", 7), src("b", "belt", 1)], chosen, []);
    expect(third.map((s) => s.id)).toEqual(["b"]);
  });

  it("a voice stays with its machine as the listener walks", () => {
    const { cache, world } = rigOf();
    install(
      cache,
      "0,0",
      1,
      content((c) => {
        mine(c, 2, 4);
        mine(c, 10, 4);
        mine(c, 2, 12);
        mine(c, 10, 12);
      }),
    );
    const sources = createSources();
    const ids = (x: number, y: number): string[] =>
      sources
        .voices(cache, world(), NO_BELTS, x, y)
        .map((s) => s.id)
        .sort();
    const first = ids(5, 4);
    expect(first).toHaveLength(2);
    // In the middle all four are as near: the two that sounded stay.
    expect(ids(7, 9)).toEqual(first);
    // Right by the two others, they take over.
    expect(ids(3, 13)).not.toEqual(first);
  });

  it("nothing sounds with nothing to sound", () => {
    expect(pickVoices([], new Set(), [])).toEqual([]);
  });
});

// -- belts ---------------------------------------------------------------------------------------------

/** A run of belts in chunk 0,0 along a row, from x = `from`, `length` tiles long, with these items. */
function runOn(
  cache: AreaCache,
  row: number,
  from: number,
  length: number,
  items: [c: number, p: number][],
): void {
  const id = (0 * 4096 + 0) * 256 + row * CHUNK + from;
  const run: NetRun = {
    id,
    length,
    total: items.length,
    items: items.map(([c, p]): Item => ({ c, p, k: 0 })),
    blocked: false,
    to: -1,
  };
  const net = beltsOf(cache).net;
  net.runs.set(id, run);
  net.gen += 1;
  for (let j = 0; j < length; j++) RUN_TILES.set(row * CHUNK + from + j, id);
}

/** What the belt reader says of tile -> run for the runs `runOn` made (chunk 0,0). */
const RUN_TILES = new Map<number, number>();
beforeEach(() => RUN_TILES.clear());

const beltRow = (row: number, from: number, length: number): ChunkContent =>
  content((c) => {
    for (let x = from; x < from + length; x++) belt(c, x, row);
  });

/** A reader that says the tiles `has` names carry an item. */
const reader = (has: (index: number) => boolean): Pick<BeltReader, "tile" | "runOf"> => ({
  tile: (_key: string, index: number): BeltQueue | undefined =>
    has(index) ? [["coal", 1]] : undefined,
  runOf: (_key: string, index: number): number | undefined => RUN_TILES.get(index),
});

describe("belts near a point", () => {
  it("a belt with a moving item sounds, as one voice", () => {
    const { cache, world } = rigOf();
    install(cache, "0,0", 1, beltRow(8, 2, 10));
    runOn(cache, 8, 2, 10, [
      [20, 19],
      [60, 59],
    ]);
    const out = createSources().voices(
      cache,
      world(),
      reader(() => true),
      6,
      8.5,
    );
    expect(loopsOf(out)).toEqual(["belt"]);
    expect(out[0]?.d).toBeLessThanOrEqual(BELT_TILES);
  });

  it("does not walk the net's runs: the reader already knows which run a tile is on", () => {
    const { cache, world } = rigOf();
    install(cache, "0,0", 1, beltRow(8, 2, 10));
    runOn(cache, 8, 2, 10, [[20, 19]]);
    const walked = vi.spyOn(beltsOf(cache).net.runs, Symbol.iterator);
    const entries = vi.spyOn(beltsOf(cache).net.runs, "entries");
    const sources = createSources();
    for (let i = 0; i < 3; i++) {
      beltsOf(cache).net.gen += 1;
      const out = sources.voices(
        cache,
        world(),
        reader(() => true),
        6,
        8.5,
      );
      expect(loopsOf(out)).toEqual(["belt"]);
    }
    expect(walked).not.toHaveBeenCalled();
    expect(entries).not.toHaveBeenCalled();
  });

  it("forgets the chunks it left far behind", () => {
    const { cache, world } = rigOf();
    const sources = createSources();
    // A long walk along a row of chunks, each with a working mine.
    for (let cx = 0; cx < 8; cx++) {
      install(
        cache,
        `${cx},0`,
        1,
        content((c) => mine(c, 4, 4)),
      );
    }
    for (let cx = 0; cx < 8; cx++) {
      sources.voices(cache, world(), NO_BELTS, cx * CHUNK + 4, 4);
    }
    expect(sources.remembered()).toBeLessThanOrEqual(
      (2 * Math.ceil(SOUND.hearingTiles / CHUNK) + 2) ** 2,
    );
    expect(sources.remembered()).toBeLessThan(8);
  });

  it("a standing belt is silent (its items did not move)", () => {
    const { cache, world } = rigOf();
    install(cache, "0,0", 1, beltRow(8, 2, 10));
    runOn(cache, 8, 2, 10, [
      [20, 20],
      [60, 60],
    ]);
    const out = createSources().voices(
      cache,
      world(),
      reader(() => true),
      6,
      8.5,
    );
    expect(out).toHaveLength(0);
  });

  it("a belt with no item on the tile drawn is silent", () => {
    const { cache, world } = rigOf();
    install(cache, "0,0", 1, beltRow(8, 2, 10));
    runOn(cache, 8, 2, 10, [[20, 19]]);
    const sources = createSources();
    expect(
      sources.voices(
        cache,
        world(),
        reader(() => false),
        6,
        8.5,
      ),
    ).toHaveLength(0);
    // Only the tile at x = 4 has an item: that is the voice.
    const out = sources.voices(
      cache,
      world(),
      reader((i) => i === 8 * CHUNK + 4),
      6,
      8.5,
    );
    expect(out).toHaveLength(1);
    expect(out[0]?.x).toBe(4.5);
    expect(out[0]?.y).toBe(8.5);
  });

  it("belts farther than 6 tiles are silent", () => {
    const { cache, world } = rigOf();
    install(cache, "0,0", 1, beltRow(8, 2, 4));
    runOn(cache, 8, 2, 4, [[20, 19]]);
    const has = reader(() => true);
    const sources = createSources();
    expect(sources.voices(cache, world(), has, 4, 8.5)).toHaveLength(1);
    expect(sources.voices(cache, world(), has, 4, 8.5 + BELT_TILES + 1)).toHaveLength(0);
  });

  it("a belt tile of no run is silent", () => {
    const { cache, world } = rigOf();
    install(cache, "0,0", 1, beltRow(8, 2, 4));
    // No run in the net.
    expect(
      createSources().voices(
        cache,
        world(),
        reader(() => true),
        4,
        8.5,
      ),
    ).toHaveLength(0);
  });

  it("belts and machines sound together, within the limits", () => {
    const { cache, world } = rigOf();
    install(
      cache,
      "0,0",
      1,
      content((c) => {
        for (let x = 2; x < 12; x++) belt(c, x, 8);
        mine(c, 3, 3);
        mine(c, 5, 3);
        mine(c, 7, 3);
        smelter(c, 9, 3);
      }),
    );
    runOn(cache, 8, 2, 10, [[20, 19]]);
    const out = createSources().voices(
      cache,
      world(),
      reader(() => true),
      6,
      6,
    );
    expect(out.filter((s) => s.loop === "belt")).toHaveLength(1);
    expect(out.filter((s) => s.loop === "mine")).toHaveLength(2);
    expect(out.filter((s) => s.loop === "smelter")).toHaveLength(1);
  });
});

// -- what changed in a chunk -----------------------------------------------------------------------------

type Seen = [ChunkChange, number, number, number];

/** Installs `before`, then the diff to `after`; reads what the comparison says. */
function compare(before: ChunkContent, after: ChunkContent, key = "0,0"): Seen[] {
  const { cache, world } = rigOf();
  install(cache, key, 1, before);
  installDiff(cache, key, 2, 1, before, after);
  const seen: Seen[] = [];
  diffChunk(key, before, after, world(), (change, x, y, size) => seen.push([change, x, y, size]));
  return seen;
}

/** A tile of the map (seed 7) with ore in it: its chunk, its index and how much it holds. */
function oreTile(fits: (x: number, y: number) => boolean = () => true): {
  key: string;
  cx: number;
  cy: number;
  index: number;
  amount: number;
} {
  const world = cacheView(createAreaCache(), 7, SETTINGS);
  for (let cy = 0; cy < SETTINGS.side / CHUNK; cy++) {
    for (let cx = 0; cx < SETTINGS.side / CHUNK; cx++) {
      const terrain = terrainOf(world, cx, cy);
      for (let i = 0; i < CHUNK * CHUNK; i++) {
        const o = terrain.overlay[i] as number;
        const amount = terrain.amount[i] as number;
        if (o >= 1 && o <= 4 && amount >= 3 && fits(i % CHUNK, Math.floor(i / CHUNK))) {
          return { key: `${cx},${cy}`, cx, cy, index: i, amount };
        }
      }
    }
  }
  throw new Error("the test map has no ore");
}

describe("what changed in a chunk", () => {
  it("nothing for the same content", () => {
    const c = content((x) => {
      belt(x, 3, 3);
      mine(x, 6, 6);
    });
    expect(compare(c, structuredClone(c))).toEqual([]);
  });

  it("a building placed, with its size", () => {
    const before = content((c) => belt(c, 1, 1));
    const after = content((c) => {
      belt(c, 1, 1);
      c.b[at(5, 5)] = ["smelter", 0, 90, "p"];
      c.b[at(9, 2)] = ["belt", 1, 91, "p"];
    });
    after.b[at(1, 1)] = before.b[at(1, 1)] as ChunkContent["b"][string];
    expect(compare(before, after)).toEqual([
      ["place", 9, 2, 1],
      ["place", 5, 5, 2],
    ]);
  });

  it("a building removed", () => {
    const before = content((c) => {
      belt(c, 1, 1);
      c.b[at(5, 5)] = ["smelter", 0, 90, "p"];
    });
    const after = content((c) => {
      c.b[at(1, 1)] = before.b[at(1, 1)] as ChunkContent["b"][string];
    });
    expect(compare(before, after)).toEqual([["remove", 5, 5, 2]]);
  });

  it("a building turned", () => {
    const before = content((c) => {
      c.b[at(4, 4)] = ["belt", 0, 5, "p"];
    });
    const after = content((c) => {
      c.b[at(4, 4)] = ["belt", 2, 5, "p"];
    });
    expect(compare(before, after)).toEqual([["turn", 4, 4, 1]]);
  });

  it("another kind, or another building, on a tile counts as placed", () => {
    const before = content((c) => {
      c.b[at(4, 4)] = ["belt", 0, 5, "p"];
      c.b[at(6, 4)] = ["belt", 0, 6, "p"];
    });
    const after = content((c) => {
      c.b[at(4, 4)] = ["chest", 0, 7, "p"];
      c.b[at(6, 4)] = ["belt", 0, 8, "p"]; // taken away and put again in one diff
    });
    expect(compare(before, after)).toEqual([
      ["place", 4, 4, 1],
      ["place", 6, 4, 1],
    ]);
  });

  it("the place is in the chunk's own corner of the world", () => {
    const after = content((c) => belt(c, 3, 2));
    expect(compare(blank(), after, "2,1")).toEqual([["place", 2 * CHUNK + 3, CHUNK + 2, 1]]);
  });

  it("a tree felled, but not one planted or one already down", () => {
    const before = content((c) => {
      c.tr[at(2, 2)] = 1; // planted
      c.tr[at(3, 3)] = 0; // down
    });
    const after = content((c) => {
      c.tr[at(2, 2)] = 0; // felled
      c.tr[at(3, 3)] = 0;
      c.tr[at(4, 4)] = 0; // one the map had
      c.tr[at(5, 5)] = 1; // planted
    });
    expect(compare(before, after)).toEqual([
      ["treeFall", 2, 2, 1],
      ["treeFall", 4, 4, 1],
    ]);
  });

  it("a tree felled is a full tree: a young one that goes is no fall", () => {
    const before = content((c) => {
      c.tr[at(1, 1)] = 2;
      c.tr[at(2, 2)] = 3;
      c.tr[at(3, 3)] = 1;
    });
    const after = content((c) => {
      c.tr[at(1, 1)] = 0;
      c.tr[at(2, 2)] = 0;
      c.tr[at(3, 3)] = 0;
      c.tr[at(4, 4)] = 0; // one the map had
    });
    expect(compare(before, after)).toEqual([
      ["treeFall", 3, 3, 1],
      ["treeFall", 4, 4, 1],
    ]);
  });

  it("a young tree: planted where there was none, grown up; the second stage is silent", () => {
    const before = content((c) => {
      c.tr[at(1, 1)] = 2; // stage two: silent
      c.tr[at(2, 2)] = 3; // grown up
      c.tr[at(3, 3)] = 2; // grown up (a stage never seen)
      c.tr[at(4, 4)] = 1; // a full tree stays
      c.tr[at(6, 6)] = 0; // cut, then planted
    });
    const after = content((c) => {
      c.tr[at(1, 1)] = 3;
      c.tr[at(2, 2)] = 1;
      c.tr[at(3, 3)] = 1;
      c.tr[at(4, 4)] = 1;
      c.tr[at(5, 5)] = 2; // planted on the map's open ground
      c.tr[at(6, 6)] = 2;
      c.tr[at(7, 7)] = 3; // a diff that skipped stage one
    });
    expect(compare(before, after)).toEqual([
      ["treeGrown", 2, 2, 1],
      ["treeGrown", 3, 3, 1],
      ["plant", 5, 5, 1],
      ["plant", 6, 6, 1],
      ["plant", 7, 7, 1],
    ]);
  });

  it("a smelter that shows Too much coal, ore or stone where it did not; one jam turning into another is silent", () => {
    const smelter = (c: ChunkContent, x: number, y: number, id: number, status: number): void => {
      c.b[at(x, y)] = ["smelter", 0, id, "p"];
      c.mc[at(x, y)] = [-1, status];
    };
    // MACHINE_STATUS: 0 working, 1 idle, 3 nofuel, 5 muchcoal, 6 muchore, 7 muchstone.
    const before = content((c) => {
      smelter(c, 1, 1, 1, 1);
      smelter(c, 5, 1, 2, 5);
      smelter(c, 9, 1, 3, 0);
      smelter(c, 1, 5, 4, 3);
      smelter(c, 5, 5, 5, 6);
      smelter(c, 9, 5, 6, 7);
    });
    const after = content((c) => {
      smelter(c, 1, 1, 1, 5); // jam
      smelter(c, 5, 1, 2, 6); // coal to ore: silent
      smelter(c, 9, 1, 3, 7); // jam
      smelter(c, 1, 5, 4, 1); // nofuel to idle
      smelter(c, 5, 5, 5, 1); // the jam goes
      smelter(c, 9, 5, 6, 7); // stays
      smelter(c, 1, 9, 7, 6); // a smelter new in the chunk, jammed
      c.mc[at(5, 9)] = [-1, 5]; // a record with no building known
    });
    expect(compare(before, after)).toEqual([
      ["place", 1, 9, 2], // the new smelter, as a building
      ["jam", 1, 1, 2],
      ["jam", 9, 1, 2],
      ["jam", 1, 9, 2],
      ["jam", 5, 9, 1],
    ]);
  });

  it("a mine gone empty, not one that waits or was empty", () => {
    const before = content((c) => {
      mine(c, 2, 2);
      mine(c, 6, 2);
      mine(c, 10, 2, 2);
    });
    const after = structuredClone(before);
    (after.mn[at(2, 2)] as number[])[1] = 2;
    (after.mn[at(6, 2)] as number[])[1] = 1;
    expect(compare(before, after)).toEqual([["oreOut", 2, 2, 2]]);
  });

  it("ore dug out by hand, with no mine on the tile", () => {
    const { key, cx, cy, index, amount } = oreTile();
    const taken = (n: number): ChunkContent =>
      content((c) => {
        c.tk[String(index)] = n;
      });
    expect(compare(taken(amount - 1), taken(amount), key)).toEqual([
      ["oreOut", cx * CHUNK + (index % CHUNK), cy * CHUNK + Math.floor(index / CHUNK), 1],
    ]);
    // Some left: silent.
    expect(compare(taken(amount - 2), taken(amount - 1), key)).toEqual([]);
    // Taken from nothing to some: silent.
    expect(compare(blank(), taken(amount - 1), key)).toEqual([]);
  });

  it("ore a mine took is told by the mine, not by the tile", () => {
    const { key, index, amount } = oreTile((x, y) => x < CHUNK - 1 && y < CHUNK - 1);
    const x = index % CHUNK;
    const y = Math.floor(index / CHUNK);
    const before = content((c) => {
      mine(c, x, y);
      c.tk[String(index)] = amount - 1;
    });
    const after = structuredClone(before);
    after.tk[String(index)] = amount;
    expect(compare(before, after, key)).toEqual([]);
  });
});
