/**
 * The 1x2 splitter (spec 1C, "Splitter, 1x2", d214, d215) and the belt's round robin between
 * feeders, through the host's tick and the belt graph.
 *
 * The geometry is written out here from the spec (a lane's input is the tile behind it, its output
 * the tile in front, the second lane lies to the right when facing the flow), not read from `KINDS`.
 */
import { describe, expect, it } from "vitest";
import { canEnter, enter } from "./beltflow";
import { placeProblem } from "./client/builder";
import { footprint, outputTile } from "./factory";
import { pitCentre } from "./gen";
import type { ItemId, Slot } from "./items";
import { DIRS, inPort, inTile, outTile } from "./kinds";
import { predictFrom, snapshotOf } from "./sync";
import { createRig, type Rig } from "./testing";
import { BELT_TICKS_PER_TILE, NODE_TICKS, SPLITTER_SLOTS, TUNING } from "./tuning";
import type { Rot } from "./types";
import { buildingAt, locate } from "./world";

const C = pitCentre(128);
const X0 = C + 4;
const Y = C + 5;

type Pt = { x: number; y: number };

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

/** Puts one item at the start of a belt when it can take one (a source that never runs dry). */
function feed(rig: Rig, x: number, y: number, item: ItemId): void {
  const belt = must(rig.beltAt(x, y));
  if (canEnter(belt.q)) enter(belt.q, item);
}

/** A run of belts from (x, y) for `n` tiles along `rot`. */
function chain(rig: Rig, x: number, y: number, rot: Rot, n: number): Pt[] {
  const [dx, dy] = DIRS[rot] as readonly [number, number];
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    rig.put("belt", x + dx * i, y + dy * i, rot);
    out.push({ x: x + dx * i, y: y + dy * i });
  }
  return out;
}

/** The items on a run of tiles, front first (the last tile's front is first). */
function itemsOn(rig: Rig, tiles: Pt[]): ItemId[] {
  const out: ItemId[] = [];
  for (const t of [...tiles].reverse()) {
    const q = (rig.beltAt(t.x, t.y) ?? rig.splitAt(t.x, t.y))?.q ?? [];
    for (const e of q) out.push(e[0]);
  }
  return out;
}

const count = (items: ItemId[], item: ItemId): number => items.filter((i) => i === item).length;

/** The geometry of a splitter anchored at (ax, ay) facing `rot`, from the spec. */
function geo(ax: number, ay: number, rot: Rot) {
  const f = DIRS[rot] as readonly [number, number];
  const r = DIRS[(rot + 1) % 4] as readonly [number, number]; // to its right, facing the flow
  const tiles: Pt[] = [0, 1].map((j) => ({ x: ax + r[0] * j, y: ay + r[1] * j }));
  return {
    f,
    r,
    tiles,
    ins: tiles.map((t) => ({ x: t.x - f[0], y: t.y - f[1] })),
    outs: tiles.map((t) => ({ x: t.x + f[0], y: t.y + f[1] })),
  };
}

/** The wiring of a splitter test: which inputs have a feeding line and which outputs a line away. */
interface Wiring {
  ins?: [boolean, boolean];
  outs?: [boolean, boolean];
  rot?: Rot;
  /** Tiles in each output line. */
  length?: number;
}

/**
 * A splitter at (X0 + 4, Y) (default: pointing east, lanes y and y + 1). Each wired input has four
 * belts ending at its input tile; each wired output a line of `length` belts from its output tile.
 */
function splitterRig(w: Wiring = {}) {
  const { ins = [true, true], outs = [true, true], rot = 0, length = 10 } = w;
  const rig = createRig(1);
  const g = geo(X0 + 4, Y, rot);
  rig.put("splitter", X0 + 4, Y, rot);
  const inLines = g.ins.map((t, j) =>
    ins[j] ? chain(rig, t.x - g.f[0] * 3, t.y - g.f[1] * 3, rot, 4) : [],
  );
  const outLines = g.outs.map((t, j) => (outs[j] ? chain(rig, t.x, t.y, rot, length) : []));
  return { rig, g, inLines, outLines };
}

/** Feeds each wired input one item a tick for `ticks` ticks. */
function runFed(
  rig: Rig,
  lines: Pt[][],
  items: ItemId[],
  ticks: number,
  after?: (tick: number) => void,
): void {
  for (let i = 0; i < ticks; i++) {
    lines.forEach((line, j) => {
      const at = line[0];
      if (at) feed(rig, at.x, at.y, items[j] as ItemId);
    });
    rig.step();
    after?.(i);
  }
}

describe("splitter: where items go", () => {
  it("one input to two outputs: 50/50, the first item to the first output", () => {
    const { rig, inLines, outLines } = splitterRig({ ins: [true, false] });
    const last = must(must(inLines[0]).at(-1));
    rig.fill(last.x, last.y, [["coal", 3]]);
    rig.run(100);
    expect(itemsOn(rig, must(outLines[0]))).toEqual(["coal", "coal"]);
    expect(itemsOn(rig, must(outLines[1]))).toEqual(["coal"]);
  });

  it("splits a steady stream from one input evenly, to within one item", () => {
    const { rig, inLines, outLines } = splitterRig({ ins: [true, false] });
    runFed(rig, inLines, ["coal", "coal"], 120);
    const l = itemsOn(rig, must(outLines[0])).length;
    const r = itemsOn(rig, must(outLines[1])).length;
    expect(l + r).toBeGreaterThan(8);
    expect(Math.abs(l - r)).toBeLessThanOrEqual(1);
  });

  it("two inputs into one output merge fairly, turn about, the first input first", () => {
    const { rig, inLines, outLines } = splitterRig({ outs: [true, false] });
    runFed(rig, inLines, ["coal", "stone"], 150);
    const seq = itemsOn(rig, must(outLines[0]));
    expect(seq.length).toBeGreaterThan(10);
    for (let i = 0; i + 1 < seq.length; i++) expect(seq[i]).not.toBe(seq[i + 1]);
    expect(seq[0]).toBe("coal"); // the oldest (the front) is the first input's
    expect(Math.abs(count(seq, "coal") - count(seq, "stone"))).toBeLessThanOrEqual(1);
  });

  it("two inputs, two outputs: both lines keep the full rate of a plain belt", () => {
    const base = createRig(1);
    // A straight line of four belts (the feed) and ten more (an output's line), fed every tick.
    const line = chain(base, X0, Y, 0, 14);
    for (let i = 0; i < 120; i++) {
      feed(base, X0, Y, "coal");
      base.step();
    }
    const plain = itemsOn(base, line.slice(4)).length;
    expect(plain).toBeGreaterThan(10);

    // The splitter takes the place of a belt tile and is not slower than one: each output line
    // carries as many items as the straight line's last ten tiles.
    const { rig, inLines, outLines } = splitterRig();
    runFed(rig, inLines, ["coal", "stone"], 120);
    const a = itemsOn(rig, must(outLines[0]));
    const b = itemsOn(rig, must(outLines[1]));
    expect(a.length).toBeGreaterThanOrEqual(plain - 2);
    expect(b.length).toBeGreaterThanOrEqual(plain - 2);
    // Both kinds come out, one on each line: each lane keeps its own stream.
    expect(count(a, "coal")).toBe(a.length);
    expect(count(b, "stone")).toBe(b.length);
  });

  it("two inputs at full rate hold two items inside and pass one per belt gap per lane", () => {
    const { rig, inLines } = splitterRig();
    let busiest = 0;
    runFed(rig, inLines, ["coal", "stone"], 80, () => {
      busiest = Math.max(busiest, must(rig.splitAt(X0 + 4, Y)).q.length);
    });
    expect(busiest).toBe(SPLITTER_SLOTS);
  });

  it("sends everything the other way when one output is blocked, and shares again once built", () => {
    const { rig, inLines, outLines, g } = splitterRig({ ins: [true, false], outs: [true, false] });
    runFed(rig, inLines, ["coal", "coal"], 100);
    expect(itemsOn(rig, must(outLines[0])).length).toBeGreaterThan(6);
    const other = chain(rig, must(g.outs[1]).x, must(g.outs[1]).y, 0, 6);
    runFed(rig, inLines, ["coal", "coal"], 60);
    expect(itemsOn(rig, other).length).toBeGreaterThan(0);
  });

  it("the other output blocked: the same, either way round", () => {
    const { rig, inLines, outLines } = splitterRig({ ins: [true, false], outs: [false, true] });
    runFed(rig, inLines, ["coal", "coal"], 100);
    expect(itemsOn(rig, must(outLines[1])).length).toBeGreaterThan(6);
  });

  it("backs both input belts up when both outputs are blocked, keeping its items", () => {
    const { rig, inLines } = splitterRig({ outs: [false, false] });
    runFed(rig, inLines, ["coal", "stone"], 200);
    const inside = must(rig.splitAt(X0 + 4, Y)).q;
    expect(inside).toHaveLength(SPLITTER_SLOTS);
    for (const e of inside) expect(e[1]).toBe(NODE_TICKS);
    for (const line of inLines) {
      const last = must(line[line.length - 1]);
      expect(must(rig.beltAt(last.x, last.y)).q).toHaveLength(TUNING.beltCap);
      expect(must(rig.beltAt(last.x, last.y)).q[0]?.[1]).toBe(BELT_TICKS_PER_TILE);
      expect(itemsOn(rig, line)).toHaveLength(4 * TUNING.beltCap);
    }
  });

  it("lets an item go after a belt gap, so each lane is as fast as a belt (7.5 items a second)", () => {
    const { rig, outLines } = splitterRig({ ins: [true, false], outs: [true, false] });
    expect(NODE_TICKS).toBe(4);
    rig.fill(X0 + 3, Y, [["coal", 1]]);
    // Reaches the end of the belt (tick 0), enters the splitter on the next tick, then waits a gap.
    rig.run(1);
    expect(must(rig.splitAt(X0 + 4, Y)).q).toEqual([["coal", 0]]);
    rig.run(NODE_TICKS - 1);
    expect(must(rig.splitAt(X0 + 4, Y)).q).toHaveLength(1);
    rig.run(1);
    expect(must(rig.splitAt(X0 + 4, Y)).q).toHaveLength(0);
    expect(itemsOn(rig, must(outLines[0]))).toEqual(["coal"]);
  });

  it("sells into the pit when an output leads there, then the next goes the other way", () => {
    const rig = createRig(1);
    // Facing west (rot 2), right is north: lane 0 at (C + 2, C + 2), lane 1 at (C + 2, C + 1).
    // The pit covers C - 1 to C + 1, so lane 1's output (C + 1, C + 1) is the pit's corner tile and
    // lane 0's output (C + 1, C + 2) is a belt running west along the pit's edge.
    rig.put("splitter", C + 2, C + 2, 2);
    rig.put("belt", C + 3, C + 2, 2); // lane 0's input
    const out = chain(rig, C + 1, C + 2, 2, 3);
    rig.fill(C + 3, C + 2, [["coal", 2]]);
    rig.run(60);
    expect(rig.state.money).toBe(100); // the second item: lane 1 is the pit (`ro` moved on)
    expect(itemsOn(rig, out)).toEqual(["coal"]);
  });
});

describe("splitter: footprint, lanes and ports for all four turns", () => {
  it.each([0, 1, 2, 3] as Rot[])("turned %i: two tiles, back inputs, front outputs", (rot) => {
    const rig = createRig(1);
    const g = geo(X0 + 3, Y, rot);
    const b = rig.put("splitter", X0 + 3, Y, rot);
    // The footprint: the anchor and the tile to its right.
    expect(footprint("splitter", X0 + 3, Y, rot)).toEqual(g.tiles);
    for (const t of g.tiles) expect(buildingAt(rig.state, t.x, t.y)).toBe(b);
    // Not the short ends, not the inputs, not the outputs.
    const [a, z] = g.tiles as [Pt, Pt];
    const ends = [
      { x: a.x - g.r[0], y: a.y - g.r[1] },
      { x: z.x + g.r[0], y: z.y + g.r[1] },
    ];
    for (const t of [...ends, ...g.ins, ...g.outs]) {
      expect(buildingAt(rig.state, t.x, t.y)).toBeUndefined();
    }
    // The ports, lane by lane.
    g.ins.forEach((t, p) => {
      expect(inTile(b, p)).toEqual(t);
      expect(inPort(b, t.x, t.y)).toBe(p);
    });
    g.outs.forEach((t, p) => {
      expect(outTile(b, p)).toEqual(t);
    });
    for (const t of [...ends, ...g.outs, ...g.tiles]) expect(inPort(b, t.x, t.y)).toBe(-1);
  });

  it.each([0, 1, 2, 3] as Rot[])("turned %i: items are taken and given turn about", (rot) => {
    const { rig, inLines, outLines } = splitterRig({ rot, length: 3 });
    // A coal on the first input and a stone on the second: the coal is taken first and goes to the
    // first output, the stone to the second.
    const [i0, i1] = inLines as [Pt[], Pt[]];
    rig.fill(must(i0[3]).x, must(i0[3]).y, [["coal", 1]]);
    rig.fill(must(i1[3]).x, must(i1[3]).y, [["stone", 1]]);
    rig.run(60);
    expect(itemsOn(rig, must(outLines[0]))).toEqual(["coal"]);
    expect(itemsOn(rig, must(outLines[1]))).toEqual(["stone"]);
    expect(itemsOn(rig, i0)).toEqual([]);
    expect(itemsOn(rig, i1)).toEqual([]);
  });
});

describe("splitter: a push from a wrong place is refused", () => {
  it("nothing enters by a short end, a front, or a belt facing away", () => {
    const g = geo(X0, Y, 0);
    const [a, z] = g.tiles as [Pt, Pt];
    const toward = (from: Pt, to: Pt): Rot => {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      return DIRS.findIndex((d) => d[0] === dx && d[1] === dy) as Rot;
    };
    const shortEnds: Pt[] = [
      { x: a.x - g.r[0], y: a.y - g.r[1] }, // beside lane 0, on the outside
      { x: z.x + g.r[0], y: z.y + g.r[1] }, // beside lane 1, on the outside
    ];
    const cases = [
      { at: shortEnds[0] as Pt, into: a },
      { at: shortEnds[1] as Pt, into: z },
      { at: g.outs[0] as Pt, into: a }, // an output tile with a belt pointing back at the splitter
      { at: g.outs[1] as Pt, into: z },
    ];
    for (const c of cases) {
      const rig = createRig(1);
      rig.put("splitter", X0, Y, 0);
      rig.put("belt", c.at.x, c.at.y, toward(c.at, c.into));
      rig.fill(c.at.x, c.at.y, [["coal", 1]]);
      rig.run(40);
      expect(must(rig.splitAt(X0, Y)).q).toEqual([]);
      expect(must(rig.beltAt(c.at.x, c.at.y)).q).toEqual([["coal", BELT_TICKS_PER_TILE]]);
    }
  });

  it("an output facing a belt's front, a chest or open ground stays blocked", () => {
    const rig = createRig(1);
    rig.put("splitter", X0, Y, 0);
    const g = geo(X0, Y, 0);
    rig.put("belt", must(g.outs[0]).x, must(g.outs[0]).y, 2); // a belt pointing back at the splitter
    rig.put("chest", must(g.outs[1]).x, must(g.outs[1]).y, 0); // an inventory
    const q = must(rig.splitAt(X0, Y));
    q.q = [["coal", NODE_TICKS]];
    rig.run(40);
    expect(must(rig.splitAt(X0, Y)).q).toEqual([["coal", NODE_TICKS]]);
    expect(must(rig.beltAt(must(g.outs[0]).x, must(g.outs[0]).y)).q).toEqual([]);
    const chest = must(rig.chestAt(must(g.outs[1]).x, must(g.outs[1]).y));
    expect(chest.every((s) => s === null)).toBe(true);
  });

  it("an output may feed another splitter's input", () => {
    const rig = createRig(1);
    rig.put("splitter", X0, Y, 0); // lanes (X0, Y) and (X0, Y + 1)
    rig.put("splitter", X0 + 1, Y, 0); // directly in front: its inputs are the first one's lanes
    const q = must(rig.splitAt(X0, Y));
    q.q = [["coal", NODE_TICKS]];
    rig.run(1);
    expect(must(rig.splitAt(X0 + 1, Y)).q).toEqual([["coal", 0]]);
    expect(must(rig.splitAt(X0, Y)).q).toEqual([]);
  });
});

describe("belt: round robin between feeders", () => {
  it("a belt with two feeders takes turns, so neither starves", () => {
    const rig = createRig(1);
    rig.put("belt", X0 + 3, Y, 0); // back feeder
    rig.put("belt", X0 + 4, Y - 1, 1); // left feeder, pointing at the tile below
    const out = chain(rig, X0 + 4, Y, 0, 10);
    for (let i = 0; i < 150; i++) {
      feed(rig, X0 + 3, Y, "coal");
      feed(rig, X0 + 4, Y - 1, "stone");
      rig.step();
    }
    const seq = itemsOn(rig, out);
    expect(seq.length).toBeGreaterThan(10);
    expect(count(seq, "coal")).toBeGreaterThan(0);
    expect(count(seq, "stone")).toBeGreaterThan(0);
    expect(Math.abs(count(seq, "coal") - count(seq, "stone"))).toBeLessThanOrEqual(1);
  });

  it("a belt with one feeder keeps no turn, so a plain line is unchanged", () => {
    const rig = createRig(1);
    chain(rig, X0, Y, 0, 4);
    for (let i = 0; i < 60; i++) {
      feed(rig, X0, Y, "coal");
      rig.step();
    }
    for (let i = 0; i < 4; i++) expect(must(rig.beltAt(X0 + i, Y)).r).toBeUndefined();
  });
});

describe("mines and splitters", () => {
  it("a mine into a splitter's input works; into its short end it holds", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    const mine = rig.put("mine", at.x, at.y, 0);
    const out = outputTile(mine);
    rig.put("splitter", out.x, out.y, 0); // lane 0's back is the mine's tile
    must(rig.mineAt(at.x, at.y)).held = "iron-ore";
    rig.run(1);
    expect(must(rig.splitAt(out.x, out.y)).q).toEqual([["iron-ore", 0]]);
    expect(must(rig.mineAt(at.x, at.y)).held).toBeNull();

    const side = createRig(1);
    const at2 = must(side.mineSpot());
    const mine2 = side.put("mine", at2.x, at2.y, 0);
    const out2 = outputTile(mine2);
    side.put("splitter", out2.x, out2.y, 3); // facing north: the mine is at its short end
    must(side.mineAt(at2.x, at2.y)).held = "iron-ore";
    side.run(5);
    expect(must(side.splitAt(out2.x, out2.y)).q).toEqual([]);
    expect(must(side.mineAt(at2.x, at2.y)).held).toBe("iron-ore");
  });

  it("a splitter fed by a mine and by an arm", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    const mine = rig.put("mine", at.x, at.y, 0);
    const O = outputTile(mine);
    // Facing east, anchored one row above the mine's output tile: lane 1 is the output tile (the
    // mine is behind it) and lane 0's input, above the mine, holds an arm facing east.
    rig.put("splitter", O.x, O.y - 1, 0);
    rig.put("arm", O.x - 1, O.y - 1, 0);
    rig.put("chest", O.x - 2, O.y - 1, 0);
    must(rig.chestAt(O.x - 2, O.y - 1))[0] = { item: "coal", n: 6 };
    const out = chain(rig, O.x + 1, O.y - 1, 0, 8); // only the first output is connected: a merge
    must(rig.mineAt(at.x, at.y)).held = "iron-ore";
    rig.run(200);
    const seen = itemsOn(rig, out);
    expect(seen).toContain("iron-ore");
    expect(seen).toContain("coal");
  });
});

describe("splitter: owning items", () => {
  it("removing gives the building and the items inside, all or nothing", () => {
    const rig = createRig(1);
    rig.put("splitter", X0, Y, 0);
    must(rig.splitAt(X0, Y)).q = [
      ["coal", NODE_TICKS],
      ["stone", NODE_TICKS],
    ];
    rig.place(0, X0 + 0.5, Y + 3.5);
    const inv = must(rig.state.players.p0).inv;
    // No room for the items beside the splitter: refused, nothing changes.
    const wood: Slot = { item: "wood", n: 20 };
    must(rig.state.players.p0).inv = inv.map((_, i) => (i === 0 ? null : { ...wood }));
    expect(() => rig.act(0, { type: "remove", x: X0, y: Y + 1 })).toThrow("Make room first.");
    expect(must(rig.splitAt(X0, Y)).q).toHaveLength(2);
    // Room for the building and one item, not both: still refused.
    must(rig.state.players.p0).inv[1] = null;
    expect(() => rig.act(0, { type: "remove", x: X0, y: Y })).toThrow("Make room first.");
    expect(must(rig.splitAt(X0, Y)).q).toHaveLength(2);
    // Room for all: removed through its second lane's tile.
    must(rig.state.players.p0).inv[2] = null;
    rig.act(0, { type: "remove", x: X0, y: Y + 1 });
    expect(rig.splitAt(X0, Y)).toBeUndefined();
    expect(buildingAt(rig.state, X0, Y + 1)).toBeUndefined();
    const held = must(rig.state.players.p0).inv.filter((s) => s !== null && s.item !== "wood");
    expect(held).toEqual([
      { item: "splitter", n: 1 },
      { item: "coal", n: 1 },
      { item: "stone", n: 1 },
    ]);
  });

  it("'Grab all items' takes both items it holds", () => {
    const rig = createRig(1);
    rig.put("splitter", X0, Y, 0);
    must(rig.splitAt(X0, Y)).q = [
      ["stone", NODE_TICKS],
      ["coal", 1],
    ];
    rig.place(0, X0 + 0.5, Y + 3.5);
    rig.act(0, { type: "grab", x: X0, y: Y + 1 });
    expect(must(rig.splitAt(X0, Y)).q).toEqual([]);
    const inv = must(rig.state.players.p0).inv;
    expect(inv.some((s) => s?.item === "stone")).toBe(true);
    expect(inv.some((s) => s?.item === "coal")).toBe(true);
  });

  it("is placed from the item like a belt, covering both tiles, and a refused spot costs nothing", () => {
    const rig = createRig(1);
    rig.give(0, "splitter", 3);
    rig.place(0, X0 + 0.5, Y + 2.5);
    const put = (x: number, y: number, rot: Rot) =>
      rig.act(0, { type: "place", slot: 0, item: "splitter", x, y, rot });
    const held = () => must(rig.state.players.p0).inv[0];
    put(X0, Y, 0);
    expect(rig.splitAt(X0, Y)).toEqual({ q: [] });
    expect(held()).toEqual({ item: "splitter", n: 2 });
    // Anchored on its second tile, or with its second tile on the first one's anchor: refused.
    expect(() => put(X0, Y + 1, 0)).toThrow();
    expect(() => put(X0, Y - 1, 0)).toThrow();
    expect(held()).toEqual({ item: "splitter", n: 2 });
    put(X0 + 1, Y, 0); // right beside it: fine
    expect(held()).toEqual({ item: "splitter", n: 1 });
    // A belt on its second tile is refused too.
    rig.give(0, "belt", 1);
    const belt = { type: "place", slot: 1, item: "belt", x: X0, y: Y + 1, rot: 0 } as const;
    expect(() => rig.act(0, belt)).toThrow();
    expect(must(rig.state.players.p0).inv[1]).toEqual({ item: "belt", n: 1 });
  });

  it("is refused when its second tile is out of reach or blocked", () => {
    const rig = createRig(1);
    rig.give(0, "splitter", 1);
    const far = { type: "place", slot: 0, item: "splitter", x: X0, y: Y, rot: 0 } as const;
    rig.place(0, X0 + 0.5, Y - 10);
    expect(() => rig.act(0, far)).toThrow();
    rig.place(0, X0 + 0.5, Y + 0.5);
    rig.plant(X0, Y + 1); // a tree on the second tile
    expect(() => rig.act(0, far)).toThrow();
    expect(must(rig.state.players.p0).inv[0]).toEqual({ item: "splitter", n: 1 });
  });

  it("the placing ghost covers both tiles, in every turn", () => {
    const rig = createRig(1);
    const who = { x: X0 + 0.5, y: Y + 0.5 };
    for (const rot of [0, 1, 2, 3] as Rot[]) {
      expect(placeProblem(rig.state, "splitter", X0, Y, who, [], rot)).toBeNull();
      const g = geo(X0, Y, rot);
      rig.put("belt", must(g.tiles[1]).x, must(g.tiles[1]).y, 0);
      expect(placeProblem(rig.state, "splitter", X0, Y, who, [], rot)).not.toBeNull();
      const { key, index } = locate(must(g.tiles[1]).x, must(g.tiles[1]).y);
      delete rig.state.chunks[key]?.b?.[index];
      delete rig.state.chunks[key]?.belt?.[index];
    }
  });

  it("is walkable on both tiles, and `predict` matches the host walking over it, across a chunk border", () => {
    // Facing north, its second tile is to the east: the anchor at x = 79 and the second at x = 80
    // lie in different chunk columns (the border is at 80).
    const rig = createRig(1);
    rig.put("splitter", 79, Y, 3);
    rig.place(0, 77.5, Y + 0.5);
    const p = () => must(rig.state.players.p0);
    const snap = snapshotOf(rig.head);
    const start = structuredClone(rig.head);
    const go = { x: 1, y: 0 };
    for (let i = 0; i < 60; i++) rig.step([go]);
    const controls = Array.from({ length: 60 }, () => go);
    // The walk reads the host's world as the page's area cache (the cache itself is the next step).
    const predicted = must(predictFrom(snap, 0, controls, start, rig.world));
    expect(p().x).toBeGreaterThan(81); // over both of its tiles and beyond
    expect(predicted).toEqual({ x: p().x, y: p().y });
  });
});

describe("a loop through splitters", () => {
  /**
   * Two splitters side by side facing east, the first one's outputs straight into the second one's
   * inputs; the second one's outputs run round (one above, one below) back to the first one's
   * inputs. Nothing leaves it. `closed = false` leaves the return path off: a layout with no cycle.
   */
  function ring(rig: Rig, ox: number, oy: number, closed = true): Pt[] {
    const tiles: Pt[] = [];
    const belt = (x: number, y: number, rot: Rot) => {
      rig.put("belt", x, y, rot);
      tiles.push({ x, y });
    };
    rig.put("splitter", ox, oy, 0);
    rig.put("splitter", ox + 1, oy, 0);
    tiles.push({ x: ox, y: oy }, { x: ox + 1, y: oy });
    // Outputs of the second splitter and a short run.
    for (let x = ox + 2; x <= ox + 4; x++) {
      belt(x, oy, 0);
      belt(x, oy + 1, 0);
    }
    // Feeds into the first splitter's inputs.
    belt(ox - 1, oy, 0);
    belt(ox - 2, oy, 0);
    belt(ox - 1, oy + 1, 0);
    belt(ox - 2, oy + 1, 0);
    if (!closed) return tiles;
    // The top return: up, west along oy - 2, down, east into the first input.
    belt(ox + 5, oy, 3);
    belt(ox + 5, oy - 1, 3);
    for (let x = ox + 5; x >= ox - 2; x--) belt(x, oy - 2, 2);
    belt(ox - 3, oy - 2, 1);
    belt(ox - 3, oy - 1, 1);
    belt(ox - 3, oy, 0);
    // The bottom return: down, west along oy + 3, up, east into the second input.
    belt(ox + 5, oy + 1, 1);
    belt(ox + 5, oy + 2, 1);
    for (let x = ox + 5; x >= ox - 2; x--) belt(x, oy + 3, 2);
    belt(ox - 3, oy + 3, 3);
    belt(ox - 3, oy + 2, 3);
    belt(ox - 3, oy + 1, 0);
    return tiles;
  }

  const total = (rig: Rig, tiles: Pt[]): number =>
    tiles.reduce((n, t) => n + ((rig.beltAt(t.x, t.y) ?? rig.splitAt(t.x, t.y))?.q.length ?? 0), 0);

  const kinds = (rig: Rig, tiles: Pt[]): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const t of tiles) {
      for (const e of (rig.beltAt(t.x, t.y) ?? rig.splitAt(t.x, t.y))?.q ?? []) {
        out[e[0]] = (out[e[0]] ?? 0) + 1;
      }
    }
    return out;
  };

  it("keeps every item over 2,000 ticks: none lost, none doubled", () => {
    const rig = createRig(1);
    const ox = X0 + 3;
    const oy = Y;
    const tiles = ring(rig, ox, oy);
    rig.fill(ox - 2, oy, [["coal", 4]]);
    rig.fill(ox - 2, oy + 1, [["stone", 4]]);
    rig.fill(ox + 2, oy + 3, [["wood", 4]]);
    let crossed = false;
    let moved = false;
    for (let i = 0; i < 2000; i++) {
      rig.step();
      expect(total(rig, tiles)).toBe(12);
      if (i % 50 === 0) expect(kinds(rig, tiles)).toEqual({ coal: 4, stone: 4, wood: 4 });
      const first = rig.splitAt(ox, oy);
      if (first && first.q.length > 0 && (first.r || first.ri)) crossed = true;
      // It is still moving: the coal does not stay where it started.
      if (count(itemsOn(rig, [{ x: ox - 2, y: oy }]), "coal") < 4) moved = true;
    }
    expect(kinds(rig, tiles)).toEqual({ coal: 4, stone: 4, wood: 4 });
    expect(moved).toBe(true);
    expect(crossed).toBe(true);
  });

  it("the same layout across a chunk border and inside one gives the same items", () => {
    const run = (ox: number, oy: number) => {
      const rig = createRig(1);
      const tiles = ring(rig, ox, oy, false);
      rig.fill(ox - 2, oy, [["coal", 4]]);
      rig.fill(ox - 2, oy + 1, [["stone", 4]]);
      rig.run(400);
      return tiles.map((t) => (rig.beltAt(t.x, t.y) ?? rig.splitAt(t.x, t.y))?.q);
    };
    // x = 78 to 84 crosses the chunk border at 80, and rows 79 and 80 split the splitters' lanes
    // across the border at y = 80; x = 68 and y = 69 stay inside one chunk.
    const crossing = run(79, 79);
    expect(crossing.flat()).toHaveLength(8); // every item is somewhere on the line
    expect(crossing).toEqual(run(69, 69));
  });

  it("after a save and a restore the same items come out", () => {
    const a = createRig(1);
    ring(a, X0 + 3, Y);
    a.fill(X0 + 1, Y, [["coal", 4]]);
    a.fill(X0 + 1, Y + 1, [["stone", 4]]);
    a.run(150);
    const b = createRig(1);
    Object.assign(b.state, JSON.parse(JSON.stringify(a.state)));
    b.tick = a.tick;
    a.run(300);
    b.run(300);
    expect(b.state.chunks).toEqual(a.state.chunks);
  });
});

describe("fairness for every kind of feeder: mines and arms take their turn", () => {
  /** Keeps a mine's hand full, so it always offers. */
  const topUp = (rig: Rig, x: number, y: number, item: ItemId): void => {
    const m = must(rig.mineAt(x, y));
    if (m.held === null) m.held = item;
  };

  /**
   * Oldest first: the mine offers at once while the first stone is still on its way down the belt,
   * so the first few are the mine's alone; after that the two alternate exactly.
   */
  const expectTurns = (seen: ItemId[]): void => {
    expect(seen.length).toBeGreaterThan(20);
    const steady = seen.slice(6);
    expect(count(steady, "stone")).toBeGreaterThan(5);
    for (let i = 0; i + 1 < steady.length; i++) expect(steady[i]).not.toBe(steady[i + 1]);
  };

  it("a splitter fed by a full belt on one lane and an arm on the other serves the arm every turn", () => {
    const rig = createRig(1);
    // Facing east: lane 0 at (P.x, P.y), lane 1 at (P.x, P.y + 1); inputs at x - 1. The only
    // output (lane 0's) is a line of four belts into the pit, east of it.
    const P = { x: C - 6, y: C };
    rig.put("splitter", P.x, P.y, 0);
    rig.put("belt", P.x - 1, P.y, 0); // lane 0's input: a belt
    rig.put("arm", P.x - 1, P.y + 1, 0); // lane 1's input: an arm facing the splitter
    rig.put("chest", P.x - 2, P.y + 1, 0);
    must(rig.chestAt(P.x - 2, P.y + 1)).splice(
      0,
      3,
      { item: "plank", n: 20 },
      { item: "plank", n: 20 },
      { item: "plank", n: 20 },
    );
    chain(rig, P.x + 1, P.y, 0, 4);
    for (let i = 0; i < 600; i++) {
      feed(rig, P.x - 1, P.y, "coal");
      rig.step();
    }
    const left = must(rig.chestAt(P.x - 2, P.y + 1)).reduce((n, s) => n + (s?.n ?? 0), 0);
    const held = must(rig.armAt(P.x - 1, P.y + 1)).i ? 1 : 0;
    const sold = 60 - left - held; // planks that reached the pit
    // One plank per swing and back (30 ticks): the arm never waits behind the belt.
    expect(sold).toBeGreaterThanOrEqual(18);
    // The belt kept its share of the rest: money = 100 a coal and 200 a plank.
    expect((rig.state.money - 200 * sold) / 100).toBeGreaterThan(80);
  });

  it("a splitter fed by a belt and a mine alternates to within one", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    const mine = rig.put("mine", at.x, at.y, 0);
    const O = outputTile(mine);
    // Facing east, anchored one row above the mine's output tile: lane 1's input is the mine, lane
    // 0's input (above the mine) a belt pointing east.
    rig.put("splitter", O.x, O.y - 1, 0);
    rig.put("belt", O.x - 1, O.y - 1, 0);
    const out = chain(rig, O.x + 1, O.y - 1, 0, 10); // only the first output is connected
    for (let i = 0; i < 150; i++) {
      topUp(rig, at.x, at.y, "iron-ore");
      feed(rig, O.x - 1, O.y - 1, "stone");
      rig.step();
    }
    expectTurns(itemsOn(rig, out));
  });

  it("a belt with a belt feeder and a mine feeder takes turns", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    const mine = rig.put("mine", at.x, at.y, 0);
    const O = outputTile(mine);
    const out = chain(rig, O.x, O.y, 0, 10); // the mine is behind its first tile
    rig.put("belt", O.x, O.y - 1, 1); // a belt feeding it from the left
    for (let i = 0; i < 150; i++) {
      topUp(rig, at.x, at.y, "iron-ore");
      feed(rig, O.x, O.y - 1, "stone");
      rig.step();
    }
    expectTurns(itemsOn(rig, out));
  });

  it("an arm cannot take an item from a splitter in the tick it arrived", () => {
    const rig = createRig(1);
    rig.put("belt", X0, Y, 0);
    rig.put("splitter", X0 + 1, Y, 0);
    rig.put("arm", X0 + 2, Y, 0); // its back is the splitter's first lane
    rig.put("chest", X0 + 3, Y, 0);
    rig.fill(X0, Y, [["coal", 1]]);
    rig.run(1);
    expect(must(rig.splitAt(X0 + 1, Y)).q).toHaveLength(1); // arrived this tick
    expect(must(rig.armAt(X0 + 2, Y))).toEqual({ p: 0, t: 0 }); // and not taken
    rig.run(1);
    expect(must(rig.armAt(X0 + 2, Y))).toMatchObject({ i: "coal", p: 1 });
  });

  it("an arm puts into a splitter's input and holds at its short end", () => {
    const rig = createRig(1);
    rig.put("splitter", X0, Y, 0);
    rig.put("arm", X0 - 1, Y + 1, 0); // behind the second lane, facing it
    rig.put("chest", X0 - 2, Y + 1, 0);
    must(rig.chestAt(X0 - 2, Y + 1))[0] = { item: "gear", n: 1 };
    rig.run(120);
    expect(must(rig.chestAt(X0 - 2, Y + 1)).every((s) => s === null)).toBe(true);

    const side = createRig(1);
    side.put("splitter", X0, Y, 0);
    side.put("arm", X0, Y - 1, 1); // beside lane 0's outside, facing it: the short end
    side.put("chest", X0, Y - 2, 0);
    must(side.chestAt(X0, Y - 2))[0] = { item: "gear", n: 1 };
    side.run(120);
    expect(must(side.splitAt(X0, Y)).q).toEqual([]);
    expect(must(side.armAt(X0, Y - 1)).i).toBe("gear");
  });
});
