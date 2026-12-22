/**
 * Belt items from the area (2C, "Belts on guests"): items evenly spaced from the rate, easing to a
 * new rate over about half a second, packed and still when the run is backed up. Nothing here has
 * the host's belt contents: only chunks with runs in a cache.
 */
import { describe, expect, it } from "vitest";
import { type AreaCache, applyArea, cacheView, createAreaCache } from "../area/guest";
import { ITEM_IDS } from "../items";
import { BELT_GAP, BELT_TICKS_PER_TILE } from "../tuning";
import { BeltRuns, EASE_MS, STEP_MS } from "./beltruns";

const KEY = "4,4";
const ROW = 5;
const START = ROW * 16 + 2;
const LENGTH = 5;
const COAL = ITEM_IDS.indexOf("coal");
const SETTINGS = { side: 128, orePlenty: "normal" as const };

/** A chunk whose belts run east from tile (2, 5) for `LENGTH` tiles, with the run's numbers. */
function install(
  cache: AreaCache,
  ver: number,
  run: { perMin: number; backed?: boolean; item?: number },
): void {
  const b: Record<string, [string, number, number, string]> = {};
  for (let i = 0; i < LENGTH; i++) b[String(START + i)] = ["belt", 0, i + 1, "p0"];
  applyArea(cache, {
    k: "ch",
    key: KEY,
    ver,
    i: 0,
    n: 1,
    p: {
      set: {
        b,
        rn: { [String(START)]: [LENGTH, run.item ?? COAL, run.perMin, run.backed ? 1 : 0] },
      },
      bl: "0".repeat(64),
    },
  });
}

/** The belt tile `j` of the run, as the renderer asks for it. */
const tileOf = (sim: BeltRuns, j: number) => sim.tile(KEY, START + j);
/** A copy of what a tile holds: the queue is reused by the next call. */
const positions = (sim: BeltRuns, j: number): number[] =>
  (tileOf(sim, j) ?? []).map((e) => sim.drawPos(e));

function setup(run: { perMin: number; backed?: boolean }) {
  const cache = createAreaCache();
  install(cache, 1, run);
  const sim = new BeltRuns();
  const world = cacheView(cache, 7, SETTINGS);
  const at = (now: number, rate = 1) => sim.advance(now, cache, world, rate);
  return { cache, sim, at };
}

describe("a moving run", () => {
  it("holds as many items on a tile as its rate says, all of its item, evenly spaced", () => {
    // 450 a minute is a full belt (4 to a tile, 4 ticks apart); 225 is 2 (8 apart); 113 is 1.
    for (const [perMin, n] of [
      [450, 4],
      [225, 2],
      [113, 1],
    ] as const) {
      const { sim, at } = setup({ perMin });
      at(1000);
      for (let j = 0; j < LENGTH; j++) {
        const q = tileOf(sim, j) ?? [];
        expect(q).toHaveLength(n);
        expect(q.every((e) => e[0] === "coal")).toBe(true);
        const p = q.map((e) => sim.drawPos(e));
        // Front first: each item is one spacing ahead of the next.
        for (let i = 1; i < p.length; i++) {
          expect((p[i - 1] as number) - (p[i] as number)).toBeCloseTo(BELT_TICKS_PER_TILE / n, 5);
        }
        expect(Math.min(...p)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...p)).toBeLessThan(BELT_TICKS_PER_TILE);
      }
    }
  });

  it("never packs closer than the belt's own gap", () => {
    const { sim, at } = setup({ perMin: 450 });
    at(0);
    const p = positions(sim, 0);
    expect(p).toHaveLength(4);
    expect((p[0] as number) - (p[1] as number)).toBeCloseTo(BELT_GAP, 5);
  });

  it("glides at the belt's speed: one tile in 16 ticks", () => {
    const { sim, at } = setup({ perMin: 225 }); // 2 to a tile, 8 ticks apart
    at(1000);
    const before = positions(sim, 2);
    at(1000 + 4 * STEP_MS); // 4 ticks on
    const after = positions(sim, 2);
    // Every item is 4 ticks further along (the pattern repeats every 8), wrapping onto the next tile.
    expect((after[0] as number) % 8).toBeCloseTo(((before[0] as number) + 4) % 8, 5);
    at(1000 + 4 * STEP_MS + 16 * STEP_MS); // a whole tile on: the pattern is where it was
    expect((positions(sim, 2)[0] as number) % 8).toBeCloseTo((after[0] as number) % 8, 5);
  });

  it("the cheat time rate runs it faster, and 0 stops it", () => {
    const fast = setup({ perMin: 113 });
    fast.at(1000);
    const a = positions(fast.sim, 0)[0] as number;
    fast.at(1000 + 2 * STEP_MS, 4); // 8 ticks of belt in 2 steps
    const b = positions(fast.sim, 0)[0] as number;
    expect((b - a + 16) % 16).toBeCloseTo(8, 5);
    const still = setup({ perMin: 113 });
    still.at(1000, 0);
    const c = positions(still.sim, 0)[0];
    still.at(3000, 0);
    expect(positions(still.sim, 0)[0]).toBe(c);
  });

  it("draws nothing off the run, for an empty run, or for a chunk that has not arrived", () => {
    const { sim, at, cache } = setup({ perMin: 225 });
    at(1000);
    expect(sim.tile(KEY, START + LENGTH)).toBeUndefined(); // the tile after the run
    expect(sim.tile(KEY, START - 1)).toBeUndefined();
    expect(sim.tile("9,9", START)).toBeUndefined();
    install(cache, 2, { perMin: 0 }); // nothing on it, and not backed up
    at(2000);
    expect(sim.tile(KEY, START)).toBeUndefined();
  });
});

describe("a backed-up run", () => {
  it("is packed and still: four to a tile, the front at the end, whatever the time", () => {
    const { sim, at } = setup({ perMin: 0, backed: true });
    at(1000);
    for (let j = 0; j < LENGTH; j++) {
      expect(positions(sim, j)).toEqual([16, 12, 8, 4]);
    }
    at(1000 + 500);
    expect(positions(sim, 2)).toEqual([16, 12, 8, 4]);
    at(1000 + 5000);
    expect(positions(sim, 0)).toEqual([16, 12, 8, 4]);
  });
});

describe("a new rate", () => {
  it("eases in over about half a second, no jump", () => {
    const { sim, at, cache } = setup({ perMin: 113 }); // 1 to a tile
    at(1000);
    expect(positions(sim, 1)).toHaveLength(1);
    install(cache, 2, { perMin: 450 }); // the run fills up
    at(1000); // the same frame it arrived: still what it was
    expect(positions(sim, 1)).toHaveLength(1);
    const counts: number[] = [];
    for (let t = 50; t <= EASE_MS * 2; t += 50) {
      at(1000 + t);
      counts.push(positions(sim, 1).length);
    }
    // It starts thin, passes through the counts in between (where the pattern falls on the tile) and
    // ends at 4 to a tile, steadily.
    expect(counts[0]).toBeLessThan(4);
    expect(counts.every((n) => n >= 1 && n <= 4)).toBe(true);
    expect(new Set(counts).size).toBeGreaterThanOrEqual(3);
    expect(counts.slice(-4)).toEqual([4, 4, 4, 4]);
    // About half a second: by then the spacing is near its end value.
    expect(counts[EASE_MS / 50 - 1]).toBeGreaterThanOrEqual(3);
  });

  it("a run that fills up to a stop ends packed and still", () => {
    const { sim, at, cache } = setup({ perMin: 225 });
    at(1000);
    install(cache, 2, { perMin: 0, backed: true });
    for (let t = 50; t <= 2000; t += 50) at(1000 + t);
    expect(positions(sim, 3)).toEqual([16, 12, 8, 4]);
    at(5000);
    expect(positions(sim, 3)).toEqual([16, 12, 8, 4]);
  });

  it("keeps its place in the pattern when the chunk is sent again with the same rate", () => {
    const { sim, at, cache } = setup({ perMin: 225 });
    at(1000);
    at(1000 + 3 * STEP_MS);
    const before = positions(sim, 2);
    install(cache, 2, { perMin: 225 }); // a new version of the chunk, nothing changed on the run
    at(1000 + 3 * STEP_MS);
    expect(positions(sim, 2)).toEqual(before);
  });
});

describe("what the renderer reads", () => {
  it("has no lanes (splitters carry no items on a page) and draws an item where it is", () => {
    const { sim, at } = setup({ perMin: 225 });
    at(1000);
    expect(sim.lanes()).toEqual([]);
    const e = tileOf(sim, 0)?.[0] as [string, number];
    expect(sim.drawPos(e)).toBe(e[1]);
  });

  it("a new cache (a new round) starts over", () => {
    const first = setup({ perMin: 450 });
    first.at(1000);
    expect(positions(first.sim, 0)).toHaveLength(4);
    const next = createAreaCache();
    first.sim.advance(2000, next, cacheView(next, 7, SETTINGS), 1);
    expect(first.sim.tile(KEY, START)).toBeUndefined();
  });
});
