/**
 * The items a page draws on belts keep their identity (2C, "Belts on guests"): over random flows
 * from the real belt rules (1 to 6 mines, blocked and flowing, a splitter, runs across a chunk edge),
 * seen through late, skipped and merged updates, every drawn item only ever moves forward, never
 * faster than the belt, and appears only at the start of a run and leaves only at its end. A packed
 * row never spreads. Once the flow is steady the drawn count is the host's within one.
 *
 * Seeded and deterministic: the same seeds give the same flows.
 */
import { describe, expect, it } from "vitest";
import { encodeContent, fullPart } from "../area/chunk";
import { type AreaCache, applyArea, cacheView, createAreaCache } from "../area/guest";
import { ORE_ITEMS } from "../items";
import { createRig, type Rig } from "../testing";
import { BELT_TICKS_PER_TILE, NODE_TICKS, TICK_RATE } from "../tuning";
import { terrainOf } from "../world";
import { BeltRuns, STEP_MS } from "./beltruns";

const SETTINGS = { side: 128, orePlenty: "normal" as const };
const T = BELT_TICKS_PER_TILE;
const X0 = 48;
const EPS = 1e-6;
/** Over a whole line with a splitter (four runs and what it holds), the drawn count is the host's within this. */
const LINE_WITHIN = 3;
/** An item that came in at a run's start is this far along (ticks) when the page first hears of it. */
const START_ZONE = 12;

type Tiles = readonly (readonly [number, number])[];

const row = (from: number, to: number, y: number): [number, number][] =>
  Array.from({ length: to - from + 1 }, (_, i) => [from + i, y]);

/** After the run: a belt north to the pit, on in chunk (4, 4). */
const TO_PIT: [number, number][] = [66, 67, 68, 69, 70]
  .map((y) => [64, y] as [number, number])
  .reverse();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

/** `n` mines in a row from x `from`, above the belt row `y`, each putting its ore onto the belt below. */
function mines(rig: Rig, n: number, from: number, y: number): number[] {
  const xs: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = from + 2 * i;
    giveOre(rig, x, y - 2);
    rig.put("mine", x, y - 2, 1);
    const mine = rig.mineAt(x, y - 2);
    if (mine) mine.ore = ORE_ITEMS[0] as never;
    xs.push(x);
  }
  return xs;
}

function belts(rig: Rig, tiles: Tiles, rot: 0 | 3 = 0): void {
  for (const [x, y] of tiles) rig.put("belt", x, y, rot);
}

const real = (rig: Rig, tiles: Tiles): number =>
  tiles.reduce((n, [x, y]) => n + (rig.beltAt(x, y)?.q.length ?? 0), 0);

type Kind = "pit" | "chest" | "splitter" | "merge" | "edge" | "open";

interface Scene {
  rig: Rig;
  /** The runs the page draws, as their tiles. */
  runs: Tiles[];
  keys: string[];
  /** The x of each mine: it puts items on the belt row below it, within a tile or so. */
  mineXs: number[];
  /** A splitter on the line: where it is and what the page reads it by. */
  split?: { x: number; y: number; key: string; index: number };
}

/** Whether tile `x` of a run is where a mine (or a splitter's output) really adds items. */
const inZone = (sc: Scene, run: Tiles, p: number): boolean => {
  const at = (run[Math.min(run.length - 1, Math.floor(p / T))] as readonly [number, number])[0];
  return sc.mineXs.some((m) => at >= m - 1 && at <= m + 2);
};

function scene(kind: Kind, n: number): Scene {
  const rig = createRig(1);
  const RUN = row(X0, X0 + 15, 70);
  switch (kind) {
    case "pit":
      belts(rig, RUN);
      belts(rig, TO_PIT, 3);
      return { rig, runs: [RUN, TO_PIT], keys: ["3,4", "4,4"], mineXs: mines(rig, n, X0, 70) };
    case "chest":
      belts(rig, RUN);
      rig.put("chest", X0 + 16, 70, 0);
      return { rig, runs: [RUN], keys: ["3,4", "4,4"], mineXs: mines(rig, n, X0, 70) };
    case "open":
      belts(rig, RUN);
      return { rig, runs: [RUN], keys: ["3,4", "4,4"], mineXs: mines(rig, n, X0, 70) };
    case "splitter": {
      const into = row(X0, X0 + 7, 70);
      const one = row(X0 + 9, X0 + 15, 70);
      const two = row(X0 + 9, X0 + 15, 71);
      belts(rig, into);
      rig.put("splitter", X0 + 8, 70, 0);
      belts(rig, one);
      belts(rig, TO_PIT, 3);
      belts(rig, two);
      const mineXs = mines(rig, Math.min(n, 4), X0, 70);
      const split = { x: X0 + 8, y: 70, key: "3,4", index: 6 * 16 + 8 };
      return { rig, runs: [into, one, two, TO_PIT], keys: ["3,4", "4,4"], mineXs, split };
    }
    case "merge": {
      // Two lines join into one belt: a belt with two feeders starts a run of its own.
      const a = row(X0, X0 + 7, 70);
      const b = [...row(X0, X0 + 7, 75), [56, 75], [56, 74], [56, 73], [56, 72], [56, 71]] as Tiles;
      const m = row(56, 63, 70);
      belts(rig, a);
      belts(rig, row(X0, X0 + 7, 75));
      belts(rig, [[56, 75]], 3);
      belts(
        rig,
        [
          [56, 74],
          [56, 73],
          [56, 72],
          [56, 71],
        ],
        3,
      );
      belts(rig, m);
      rig.put("chest", 64, 70, 0);
      const top = mines(rig, Math.min(n, 3), X0, 70);
      const low = mines(rig, Math.min(n, 2), X0, 75);
      return { rig, runs: [a, b, m], keys: ["3,4", "4,4"], mineXs: [...top, ...low] };
    }
    case "edge": {
      // One line over the edge between chunks (3, 4) and (4, 4): two runs, ending at a chest.
      const a = row(56, 63, 70);
      const b = row(64, 72, 70);
      belts(rig, a);
      belts(rig, b);
      rig.put("chest", 73, 70, 0);
      return { rig, runs: [a, b], keys: ["3,4", "4,4"], mineXs: mines(rig, n, 56, 70) };
    }
  }
}

/** What the owner sends of the chunks now, as a new version in the page's cache. */
function push(
  sc: Scene,
  cache: AreaCache,
  streaks: Record<string, Record<string, number>>,
  ver: number,
): void {
  for (const key of sc.keys) {
    const [cx, cy] = key.split(",").map(Number) as [number, number];
    const streak = streaks[key] ?? {};
    streaks[key] = streak;
    applyArea(cache, {
      k: "ch",
      key,
      ver,
      i: 0,
      n: 1,
      p: fullPart(encodeContent(sc.rig.world, cx, cy, streak)),
    });
  }
}

const keyOf = (x: number, y: number): string => `${Math.floor(x / 16)},${Math.floor(y / 16)}`;

/** The places (ticks along the run) of the items drawn on a run's tiles, front first. */
function drawnOn(sim: BeltRuns, tiles: Tiles): number[] {
  const out: number[] = [];
  tiles.forEach(([x, y], j) => {
    const q = sim.tile(keyOf(x, y), (y % 16) * 16 + (x % 16)) ?? [];
    for (const e of q) out.push(j * T + sim.drawPos(e));
  });
  return out.sort((a, b) => b - a);
}

/**
 * Whether `cur` can follow `prev` (both front first) under the rule: each item still there moved
 * forward by at most `maxMove` (order kept), each that went was at the end, each that came is at the
 * start or in an insert `zone` (ticks along the run where a mine puts items on).
 */
function follows(
  prev: number[],
  cur: number[],
  total: number,
  maxMove: number,
  zone: (p: number) => boolean,
): boolean {
  const matched = new Set<number>();
  let at = 0;
  for (const p of prev) {
    let found = -1;
    for (let c = at; c < cur.length; c++) {
      const d = (cur[c] as number) - p;
      if (d >= -EPS && d <= maxMove + EPS) {
        found = c;
        break;
      }
    }
    if (found < 0) {
      if (p < total - maxMove - EPS) return false; // went from the middle
      continue;
    }
    matched.add(found);
    at = found + 1;
  }
  for (let c = 0; c < cur.length; c++) {
    if (matched.has(c)) continue;
    const p = cur[c] as number;
    // Came from nowhere: not at the start (the news is a few ticks late, so an item that came in
    // since is a little way along) and not at a mine.
    if (p > Math.max(maxMove, START_ZONE) + EPS && !zone(p)) return false;
  }
  return true;
}

interface Flow {
  sc: Scene;
  cache: AreaCache;
  sim: BeltRuns;
  view: ReturnType<typeof cacheView>;
  /** The owner's run counters, per chunk. */
  streak: Record<string, Record<string, number>>;
  ver: number;
  prev: (number[] | undefined)[];
  /** The places inside the splitter a frame ago. */
  splitPrev?: number[];
  last: number;
  bad: string[];
  /** Frames looked at, and how far the drawn count was from the host's at most. */
  frames: number;
  worst: number;
  /** Steady frames the host's splitter held an item, and the ones the page drew it empty. */
  heldFrames: number;
  emptyFrames: number;
}

function flow(sc: Scene): Flow {
  const cache = createAreaCache();
  return {
    sc,
    cache,
    sim: new BeltRuns(),
    view: cacheView(cache, 12345, SETTINGS),
    streak: {},
    ver: 0,
    prev: sc.runs.map(() => undefined),
    last: -1,
    bad: [],
    frames: 0,
    worst: 0,
    heldFrames: 0,
    emptyFrames: 0,
  };
}

const update = (f: Flow): void => push(f.sc, f.cache, f.streak, ++f.ver);

/** One frame at the rig's time: the page draws, and every run is checked against its last frame. */
function look(f: Flow, countWithin: number | null): void {
  const now = 1000 + f.sc.rig.tick * STEP_MS;
  f.sim.advance(now, f.cache, f.view);
  const dtTicks = f.last < 0 ? 0 : (now - f.last) / STEP_MS;
  f.sc.runs.forEach((tiles, i) => {
    const cur = drawnOn(f.sim, tiles);
    const was = f.prev[i];
    const zone = (p: number): boolean => inZone(f.sc, tiles, p);
    if (was && dtTicks > 0 && !follows(was, cur, tiles.length * T, dtTicks, zone)) {
      f.bad.push(
        `tick ${f.sc.rig.tick} run ${i} (dt ${dtTicks.toFixed(1)}): ${was.map((p) => p.toFixed(1)).join(" ")} -> ${cur.map((p) => p.toFixed(1)).join(" ")}`,
      );
    }
    f.prev[i] = cur;
    if (countWithin !== null) {
      const off = Math.abs(cur.length - real(f.sc.rig, tiles));
      f.worst = Math.max(f.worst, off);
      if (off > countWithin) {
        f.bad.push(
          `tick ${f.sc.rig.tick} run ${i}: drawn ${cur.length}, host ${real(f.sc.rig, tiles)}`,
        );
      }
    }
  });
  // The splitter: what the page draws inside it keeps to the splitter (never past its far edge),
  // is never further back than a frame before, and over the line (runs, splitter, runs) nothing
  // vanishes or comes from nowhere: the drawn total is the host's within a few items.
  const sp = f.sc.split;
  if (sp) {
    const q = f.sim.tile(sp.key, sp.index) ?? [];
    const cur = q.map((e) => f.sim.drawPos(e)).sort((a, b) => b - a);
    for (const p of cur) {
      if (p < -EPS || p > NODE_TICKS + EPS) f.bad.push(`tick ${f.sc.rig.tick} splitter at ${p}`);
    }
    if (
      f.splitPrev &&
      dtTicks > 0 &&
      !follows(f.splitPrev, cur, NODE_TICKS, dtTicks, () => false)
    ) {
      f.bad.push(`tick ${f.sc.rig.tick} splitter ${f.splitPrev.join(" ")} -> ${cur.join(" ")}`);
    }
    f.splitPrev = cur;
    if (countWithin !== null) {
      const hostSplit = f.sc.rig.splitAt(sp.x, sp.y)?.q.length ?? 0;
      const total =
        f.sc.runs.reduce((n, tiles) => n + drawnOn(f.sim, tiles).length, 0) + cur.length;
      const host = f.sc.runs.reduce((n, tiles) => n + real(f.sc.rig, tiles), 0) + hostSplit;
      const off = Math.abs(total - host);
      f.worst = Math.max(f.worst, off);
      // No item vanishes inside the building: when the host holds one, the page draws one.
      if (hostSplit > 0) {
        f.heldFrames += 1;
        if (cur.length === 0) f.emptyFrames += 1;
      }
      if (off > LINE_WITHIN) {
        f.bad.push(`tick ${f.sc.rig.tick} line: drawn ${total}, host ${host}`);
      }
    }
  }
  f.last = now;
  f.frames += 1;
}

/**
 * Frames a few ticks apart (1 to `most`); each is preceded by an update with chance `1 - skip`, and
 * sometimes by two (a tick apart) that the page sees at once.
 */
function drive(
  f: Flow,
  rand: () => number,
  frames: number,
  o: { most: number; skip: number; merge: number; within: number | null },
): void {
  for (let s = 0; s < frames; s++) {
    f.sc.rig.run(1 + Math.floor(rand() * o.most));
    if (rand() < o.merge) {
      update(f);
      f.sc.rig.run(1);
      update(f);
    } else if (rand() >= o.skip) {
      update(f);
    }
    look(f, o.within);
  }
}

const report = (f: Flow): string =>
  `${f.bad.length} bad frames of ${f.frames}:\n${f.bad.slice(0, 3).join("\n")}`;

describe("drawn belt items keep their identity", () => {
  const kinds: Kind[] = ["pit", "chest", "splitter", "merge", "edge", "open"];
  for (const kind of kinds) {
    for (const n of [1, 3, 6]) {
      it(`${kind}, ${n} mine${n > 1 ? "s" : ""}: late, skipped and merged updates, then steady`, () => {
        const seed = 1000 * (kinds.indexOf(kind) + 1) + n;
        const rand = mulberry32(seed);
        const sc = scene(kind, n);
        sc.rig.run(40 * TICK_RATE);
        const f = flow(sc);
        update(f);
        look(f, null);
        // Chaos: updates late (most skipped), merged, frames of up to 6 ticks.
        drive(f, rand, 300, { most: 6, skip: 0.6, merge: 0.2, within: null });
        // Settle: an update for every frame; the count is the host's within one.
        drive(f, rand, 200, { most: 3, skip: 0, merge: 0, within: null });
        f.bad.length = 0;
        f.worst = 0;
        drive(f, rand, 300, { most: 3, skip: 0, merge: 0, within: 1 });
        if (sc.split) {
          // The page draws what crosses the splitter: it is seldom empty while the host holds one.
          expect(f.heldFrames).toBeGreaterThan(5);
          expect(f.emptyFrames / f.heldFrames).toBeLessThan(0.15);
        }
        expect(f.bad.length, report(f)).toBe(0);
      });
    }
  }

  it("fill, then free: a packed row never spreads and a run fills from its end", () => {
    const rand = mulberry32(77);
    const sc = scene("open", 6);
    const f = flow(sc);
    update(f);
    look(f, null);
    // Fill: 6 mines on a belt that goes nowhere, frames every few ticks, updates every other frame.
    let full = 0;
    for (let s = 0; s < 8000 && full < 20; s++) {
      drive(f, rand, 1, { most: 6, skip: 0.3, merge: 0.1, within: null });
      full = real(sc.rig, sc.runs[0] as Tiles) >= 60 ? full + 1 : 0;
    }
    expect(real(sc.rig, sc.runs[0] as Tiles)).toBeGreaterThanOrEqual(60);
    drive(f, rand, 200, { most: 3, skip: 0, merge: 0, within: null });
    // Packed: once the row stands, not one item moves a hair for as long as the end stays blocked.
    const run = sc.runs[0] as Tiles;
    let packed = drawnOn(f.sim, run);
    for (let s = 0; s < 150; s++) {
      drive(f, rand, 1, { most: 4, skip: 0.3, merge: 0.1, within: null });
      const now = drawnOn(f.sim, run);
      expect(now, `frame ${s}`).toEqual(packed);
      packed = now;
    }
    expect(packed.length).toBeGreaterThanOrEqual(60);
    // Free the end: a chest takes the items.
    sc.rig.put("chest", X0 + 16, 70, 0);
    drive(f, rand, 600, { most: 4, skip: 0.3, merge: 0.1, within: null });
    expect(f.bad.length, report(f)).toBe(0);
  });
});
