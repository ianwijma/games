/**
 * Sparse belts are drawn with the items they really hold (2C, "Belts on guests"): a 16-tile belt
 * fed by 1, 2, 3 or 4 real mines (the host's own belt rules), as the owner encodes it and the page
 * draws it, shows the host's item count within one, a gap or more apart, at the belt's
 * speed, through a splitter and to the pit or a chest at the end.
 */
import { describe, expect, it } from "vitest";
import { encodeContent, fullPart } from "../area/chunk";
import { type AreaCache, applyArea, cacheView, createAreaCache } from "../area/guest";
import { ORE_ITEMS } from "../items";
import { createRig, type Rig } from "../testing";
import { BELT_TICKS_PER_TILE, TICK_RATE } from "../tuning";
import { terrainOf } from "../world";
import { BeltRuns, STEP_MS } from "./beltruns";

const SETTINGS = { side: 128, orePlenty: "normal" as const };
const T = BELT_TICKS_PER_TILE;
/** Chunk (3, 4) covers x 48..63, y 64..79; the pit is x 63..65, y 63..65. */
const X0 = 48;

type Tiles = readonly (readonly [number, number])[];

const row = (from: number, to: number, y: number): [number, number][] =>
  Array.from({ length: to - from + 1 }, (_, i) => [from + i, y]);

/** Ore under a mine's four tiles, wherever it is, so a mine there always has something to take. */
function giveOre(rig: Rig, x: number, y: number): void {
  for (const [dx, dy] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ] as const) {
    const tx = x + dx;
    const ty = y + dy;
    const chunk = terrainOf(rig.world, Math.floor(tx / 16), Math.floor(ty / 16));
    const index = (ty % 16) * 16 + (tx % 16);
    chunk.overlay[index] = 1;
    chunk.amount[index] = 60000;
  }
}

/** `n` mines in a row above the belt row `y`, each putting its ore onto the belt below. */
function mines(rig: Rig, n: number, y: number): void {
  for (let i = 0; i < n; i++) {
    const x = X0 + 2 * i;
    giveOre(rig, x, y - 2);
    rig.put("mine", x, y - 2, 1);
    const mine = rig.mineAt(x, y - 2);
    if (mine) mine.ore = ORE_ITEMS[0] as never;
  }
}

function belts(rig: Rig, tiles: Tiles, rot: 0 | 3 = 0): void {
  for (const [x, y] of tiles) rig.put("belt", x, y, rot);
}

/** The items the host holds on these belt tiles. */
const real = (rig: Rig, tiles: Tiles): number =>
  tiles.reduce((n, [x, y]) => n + (rig.beltAt(x, y)?.q.length ?? 0), 0);

const keyOf = (x: number, y: number): string => `${Math.floor(x / 16)},${Math.floor(y / 16)}`;

/** What the owner sends of the chunks now, as the page's cache. */
function pageOf(rig: Rig, streak: Record<string, number>, keys = ["3,4", "4,4"]): AreaCache {
  const cache = createAreaCache();
  keys.forEach((key, i) => {
    const [cx, cy] = key.split(",").map(Number) as [number, number];
    applyArea(cache, {
      k: "ch",
      key,
      ver: i + 1,
      i: 0,
      n: 1,
      p: fullPart(encodeContent(rig.world, cx, cy, streak)),
    });
  });
  return cache;
}

/** The places (ticks along the run) of the items the page draws on a run's tiles, in order. */
function drawnOn(sim: BeltRuns, tiles: Tiles): number[] {
  const out: number[] = [];
  tiles.forEach(([x, y], j) => {
    const q = sim.tile(keyOf(x, y), (y % 16) * 16 + (x % 16)) ?? [];
    for (const e of q) out.push(j * T + sim.drawPos(e));
  });
  return out.sort((a, b) => a - b);
}

function frame(cache: AreaCache, now = 1000): BeltRuns {
  const sim = new BeltRuns();
  sim.advance(now, cache, cacheView(cache, 12345, SETTINGS));
  return sim;
}

/** The places keep the belt's own gap and stay on the run of `length` tiles. */
function expectOnRun(places: number[], length: number): void {
  for (let i = 0; i < places.length; i++) {
    expect(places[i] as number).toBeGreaterThanOrEqual(0);
    expect(places[i] as number).toBeLessThanOrEqual(length * T);
    if (i > 0) expect((places[i] as number) - (places[i - 1] as number)).toBeGreaterThanOrEqual(4);
  }
}

const WARM = 90 * TICK_RATE;
const LONG = 400 * TICK_RATE;

const RUN = row(X0, X0 + 15, 70);
/** After the run: a belt north to the pit, on in chunk (4, 4). */
const TO_PIT: [number, number][] = [66, 67, 68, 69, 70]
  .map((y) => [64, y] as [number, number])
  .reverse();

/** A 16-tile belt on to the pit, fed by `n` mines. */
function pitScene(n: number): Rig {
  const rig = createRig(1);
  belts(rig, RUN);
  belts(rig, TO_PIT, 3);
  mines(rig, n, 70);
  return rig;
}

describe("a 16 tile belt fed by real mines, on to the pit", () => {
  for (const n of [1, 2, 3, 4]) {
    it(`${n} mine${n > 1 ? "s" : ""}: the drawn count is the host's within one`, () => {
      const rig = pitScene(n);
      rig.run(WARM);
      const streak: Record<string, number> = {};
      let seen = 0;
      for (let s = 0; s < 40; s++) {
        rig.run(7);
        const have = real(rig, RUN);
        const places = drawnOn(frame(pageOf(rig, streak)), RUN);
        expect(Math.abs(places.length - have)).toBeLessThanOrEqual(1);
        expect(places.length).toBeGreaterThan(0);
        expectOnRun(places, 16);
        seen += have;
      }
      // The belt really is sparse: a few items per mine on the run.
      expect(seen / 40).toBeGreaterThan(n);
      expect(seen / 40).toBeLessThan(n * 3 + 1);
    });
  }

  it("the items move at the belt's speed, one tile in 16 ticks", () => {
    const rig = pitScene(2);
    rig.run(WARM);
    const cache = pageOf(rig, {});
    const world = cacheView(cache, 12345, SETTINGS);
    const sim = new BeltRuns();
    sim.advance(1000, cache, world);
    const before = drawnOn(sim, RUN);
    expect(before.length).toBeGreaterThan(1);
    sim.advance(1000 + 6 * STEP_MS, cache, world); // 6 ticks on
    const after = drawnOn(sim, RUN);
    expect(after).toHaveLength(before.length);
    // Every item is 6 ticks further along (the one that leaves the end comes in at the start).
    for (const p of before) {
      if (p + 6 < 16 * T) expect(after.some((a) => Math.abs(a - (p + 6)) < 1e-6)).toBe(true);
    }
    // And over a whole tile's time, 16 ticks.
    sim.advance(1000 + 22 * STEP_MS, cache, world);
    for (const p of before) {
      if (p + 22 < 16 * T)
        expect(drawnOn(sim, RUN).some((a) => Math.abs(a - (p + 22)) < 1e-6)).toBe(true);
    }
  });

  it("the run that ends at the pit is drawn too, items reaching the pit's edge", () => {
    const rig = pitScene(4);
    rig.run(WARM);
    const streak: Record<string, number> = {};
    for (let s = 0; s < 60; s++) {
      rig.run(3);
      const have = real(rig, TO_PIT);
      const places = drawnOn(frame(pageOf(rig, streak)), TO_PIT);
      expect(Math.abs(places.length - have)).toBeLessThanOrEqual(1);
      expectOnRun(places, 5);
    }
    // Gliding, an item is on the last tile at some frame, and none is drawn past the end.
    const cache = pageOf(rig, streak);
    const world = cacheView(cache, 12345, SETTINGS);
    const sim = new BeltRuns();
    let reached = false;
    for (let t = 0; t < 5 * 16 * 2; t++) {
      sim.advance(1000 + t * STEP_MS, cache, world);
      const places = drawnOn(sim, TO_PIT);
      if (places.some((p) => p >= 4 * T)) reached = true;
      expect(places.every((p) => p >= 0 && p <= 5 * T)).toBe(true);
    }
    expect(reached).toBe(true);
  });

  it("a run is drawn gliding over time: some item is on its last tile at some frame", () => {
    const rig = pitScene(2);
    rig.run(WARM);
    const cache = pageOf(rig, {});
    const world = cacheView(cache, 12345, SETTINGS);
    const sim = new BeltRuns();
    let last = false;
    for (let t = 0; t < 16 * 16 * 2; t++) {
      sim.advance(1000 + t * STEP_MS, cache, world);
      const places = drawnOn(sim, RUN);
      if (places.some((p) => p >= 15 * T)) last = true;
      expect(places.every((p) => p >= 0 && p <= 16 * T)).toBe(true);
    }
    expect(last).toBe(true);
  });
});

describe("a run ending at a chest", () => {
  it("fills up and is drawn packed, the first item at the chest end", () => {
    const rig = createRig(1);
    belts(rig, RUN);
    rig.put("chest", X0 + 16, 70, 0);
    mines(rig, 4, 70);
    rig.run(LONG);
    const streak: Record<string, number> = {};
    let places: number[] = [];
    for (let s = 0; s < 4; s++) {
      rig.run(7);
      places = drawnOn(frame(pageOf(rig, streak)), RUN);
    }
    const have = real(rig, RUN);
    expect(have).toBeGreaterThan(50);
    expect(places).toHaveLength(have);
    expect(Math.max(...places)).toBe(16 * T);
    // Packed: a belt gap apart from the end.
    expect(places[places.length - 2]).toBe(16 * T - 4);
  });
});

describe("a splitter", () => {
  it("each output run has its own rate: one flows, one is backed up and packed", () => {
    const rig = createRig(1);
    const into = row(X0, X0 + 7, 70);
    const one = row(X0 + 9, X0 + 15, 70);
    const two = row(X0 + 9, X0 + 15, 71);
    belts(rig, into);
    rig.put("splitter", X0 + 8, 70, 0);
    belts(rig, one);
    belts(rig, TO_PIT, 3); // output one carries on to the pit
    belts(rig, two); // output two has nothing at its end
    mines(rig, 4, 70);
    rig.run(LONG);
    const streak: Record<string, number> = {};
    let packed = 0;
    for (let s = 0; s < 40; s++) {
      rig.run(7);
      const sim = frame(pageOf(rig, streak));
      const a = drawnOn(sim, one);
      const b = drawnOn(sim, two);
      const c = drawnOn(sim, into);
      expect(Math.abs(a.length - real(rig, one))).toBeLessThanOrEqual(1);
      expect(Math.abs(b.length - real(rig, two))).toBeLessThanOrEqual(1);
      expect(Math.abs(c.length - real(rig, into))).toBeLessThanOrEqual(1);
      expectOnRun(a, 7);
      if (b.length === 28) packed++;
    }
    // The blocked output is full (28 items on 7 tiles) while the flowing one stays thin.
    expect(packed).toBeGreaterThan(30);
    expect(real(rig, one)).toBeLessThan(14);
  });
});
