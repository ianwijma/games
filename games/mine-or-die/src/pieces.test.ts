/**
 * The splitter and the combiner (spec 1C, "Splitter and combiner", d204 to d206) and the belt's
 * round robin between feeders, through the host's tick and the belt graph.
 */
import { describe, expect, it } from "vitest";
import { canEnter, enter } from "./beltflow";
import { outputTile } from "./factory";
import { pitCentre } from "./gen";
import type { ItemId, Slot } from "./items";
import { DIRS } from "./kinds";
import { predictFrom, snapshotOf } from "./sync";
import { createRig, type Rig } from "./testing";
import { BELT_TICKS_PER_TILE, NODE_TICKS, TUNING } from "./tuning";
import type { Rot } from "./types";

const C = pitCentre(128);
const X0 = C + 4;
const Y = C + 5;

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
function chain(rig: Rig, x: number, y: number, rot: Rot, n: number): { x: number; y: number }[] {
  const [dx, dy] = DIRS[rot] as readonly [number, number];
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    rig.put("belt", x + dx * i, y + dy * i, rot);
    out.push({ x: x + dx * i, y: y + dy * i });
  }
  return out;
}

/** The items on a run of tiles, front first (the last tile's front is first). */
function itemsOn(rig: Rig, tiles: { x: number; y: number }[]): ItemId[] {
  const out: ItemId[] = [];
  for (const t of [...tiles].reverse()) {
    const q = (rig.beltAt(t.x, t.y) ?? rig.splitAt(t.x, t.y))?.q ?? [];
    for (const e of q) out.push(e[0]);
  }
  return out;
}

const count = (items: ItemId[], item: ItemId): number => items.filter((i) => i === item).length;

/** A splitter at (X0 + 4, Y) pointing east: input from the west, outputs north (left) and south (right). */
function splitterRig(opts: { left?: boolean; right?: boolean } = {}) {
  const { left = true, right = true } = opts;
  const rig = createRig(1);
  const feedLine = chain(rig, X0, Y, 0, 4);
  rig.put("splitter", X0 + 4, Y, 0);
  const leftLine = left ? chain(rig, X0 + 4, Y - 1, 3, 3) : [];
  const rightLine = right ? chain(rig, X0 + 4, Y + 1, 1, 3) : [];
  return { rig, feedLine, leftLine, rightLine };
}

describe("splitter: where items go", () => {
  it("takes turns: 50/50, the first to its left", () => {
    const { rig, leftLine, rightLine } = splitterRig();
    rig.fill(X0 + 3, Y, [["coal", 2]]);
    rig.run(40);
    expect(itemsOn(rig, leftLine)).toEqual(["coal"]);
    expect(itemsOn(rig, rightLine)).toEqual(["coal"]);
  });

  it("splits a steady stream evenly, to within one item", () => {
    const { rig, leftLine, rightLine } = splitterRig();
    for (let i = 0; i < 100; i++) {
      feed(rig, X0, Y, "coal");
      rig.step();
    }
    const l = itemsOn(rig, leftLine).length;
    const r = itemsOn(rig, rightLine).length;
    expect(l + r).toBeGreaterThan(7);
    expect(Math.abs(l - r)).toBeLessThanOrEqual(1);
  });

  it("sends everything the other way when one output is blocked", () => {
    const { rig, leftLine } = splitterRig({ right: false });
    for (let i = 0; i < 100; i++) {
      feed(rig, X0, Y, "coal");
      rig.step();
    }
    expect(itemsOn(rig, leftLine).length).toBeGreaterThan(6);
    // Once the right side is built it gets its share again.
    const right = chain(rig, X0 + 4, Y + 1, 1, 3);
    rig.run(60);
    expect(itemsOn(rig, right).length).toBeGreaterThan(0);
  });

  it("backs the input belt up when both outputs are blocked, keeping its item", () => {
    const { rig, feedLine } = splitterRig({ left: false, right: false });
    for (let i = 0; i < 160; i++) {
      feed(rig, X0, Y, "coal");
      rig.step();
    }
    expect(must(rig.splitAt(X0 + 4, Y)).q).toHaveLength(1);
    expect(must(rig.beltAt(X0 + 3, Y)).q).toHaveLength(TUNING.beltCap);
    expect(must(rig.beltAt(X0 + 3, Y)).q[0]?.[1]).toBe(BELT_TICKS_PER_TILE);
    expect(itemsOn(rig, feedLine)).toHaveLength(4 * TUNING.beltCap);
  });

  it("lets an item go after a belt gap, so it is as fast as a belt (7.5 items a second)", () => {
    const { rig, leftLine } = splitterRig({ right: false });
    expect(NODE_TICKS).toBe(4);
    rig.fill(X0 + 3, Y, [["coal", 1]]);
    // Reaches the end of the belt (tick 0), enters the splitter on the next tick, then waits a gap.
    rig.run(1);
    expect(must(rig.splitAt(X0 + 4, Y)).q).toEqual([["coal", 0]]);
    rig.run(NODE_TICKS - 1);
    expect(must(rig.splitAt(X0 + 4, Y)).q).toHaveLength(1);
    rig.run(1);
    expect(must(rig.splitAt(X0 + 4, Y)).q).toHaveLength(0);
    expect(itemsOn(rig, leftLine)).toEqual(["coal"]);
  });

  it("sells into the pit when an output leads there, then the next goes the other way", () => {
    const rig = createRig(1);
    rig.put("belt", C - 2, C - 1, 1); // points south into the splitter
    rig.put("splitter", C - 2, C, 1); // left (east) is the pit, right (west) a belt
    rig.put("belt", C - 3, C, 2);
    rig.fill(C - 2, C - 1, [["coal", 2]]);
    rig.run(60);
    expect(rig.state.money).toBe(100); // one coal sold
    expect(itemsOn(rig, [{ x: C - 3, y: C }])).toEqual(["coal"]);
  });
});

describe("splitter and combiner: sides for all four turns", () => {
  it.each([0, 1, 2, 3] as Rot[])("splitter turned %i: in back, out sides", (rot) => {
    const rig = createRig(1);
    const P = { x: X0 + 3, y: Y };
    const d = (r: number) => DIRS[((r % 4) + 4) % 4] as readonly [number, number];
    const back = { x: P.x - d(rot)[0], y: P.y - d(rot)[1] };
    const left = { x: P.x + d(rot + 3)[0], y: P.y + d(rot + 3)[1] };
    const right = { x: P.x + d(rot + 1)[0], y: P.y + d(rot + 1)[1] };
    rig.put("splitter", P.x, P.y, rot);
    rig.put("belt", back.x, back.y, rot);
    rig.put("belt", left.x, left.y, ((rot + 3) % 4) as Rot);
    rig.put("belt", right.x, right.y, ((rot + 1) % 4) as Rot);
    rig.fill(back.x, back.y, [["coal", 2]]);
    rig.run(40);
    expect(itemsOn(rig, [left])).toEqual(["coal"]);
    expect(itemsOn(rig, [right])).toEqual(["coal"]);
    expect(itemsOn(rig, [back])).toEqual([]);
  });

  it.each([0, 1, 2, 3] as Rot[])("combiner turned %i: in sides, out front", (rot) => {
    const rig = createRig(1);
    const P = { x: X0 + 3, y: Y };
    const d = (r: number) => DIRS[((r % 4) + 4) % 4] as readonly [number, number];
    const left = { x: P.x + d(rot + 3)[0], y: P.y + d(rot + 3)[1] };
    const right = { x: P.x + d(rot + 1)[0], y: P.y + d(rot + 1)[1] };
    const front = { x: P.x + d(rot)[0], y: P.y + d(rot)[1] };
    rig.put("combiner", P.x, P.y, rot);
    rig.put("belt", left.x, left.y, ((rot + 1) % 4) as Rot); // points into the combiner
    rig.put("belt", right.x, right.y, ((rot + 3) % 4) as Rot);
    rig.put("belt", front.x, front.y, rot);
    rig.fill(left.x, left.y, [["coal", 1]]);
    rig.fill(right.x, right.y, [["stone", 1]]);
    rig.run(40);
    expect(itemsOn(rig, [front])).toEqual(["coal", "stone"]); // the left first
    expect(itemsOn(rig, [left, right])).toEqual([]);
  });
});

describe("splitter and combiner: a push from a wrong side is refused", () => {
  it("a splitter takes nothing from its side or its front", () => {
    for (const from of [
      { dx: 0, dy: -1, rot: 1 as Rot }, // its left, pointing at it
      { dx: 0, dy: 1, rot: 3 as Rot }, // its right
      { dx: 1, dy: 0, rot: 2 as Rot }, // its front
    ]) {
      const rig = createRig(1);
      rig.put("splitter", X0, Y, 0);
      rig.put("belt", X0 + from.dx, Y + from.dy, from.rot);
      rig.fill(X0 + from.dx, Y + from.dy, [["coal", 1]]);
      rig.run(40);
      expect(must(rig.splitAt(X0, Y)).q).toEqual([]);
      const waiting = must(rig.beltAt(X0 + from.dx, Y + from.dy)).q;
      expect(waiting).toEqual([["coal", BELT_TICKS_PER_TILE]]);
    }
  });

  it("a combiner takes nothing from its back or its front", () => {
    for (const from of [
      { dx: -1, dy: 0, rot: 0 as Rot }, // its back, pointing at it
      { dx: 1, dy: 0, rot: 2 as Rot }, // its front
    ]) {
      const rig = createRig(1);
      rig.put("combiner", X0, Y, 0);
      rig.put("belt", X0 + from.dx, Y + from.dy, from.rot);
      rig.fill(X0 + from.dx, Y + from.dy, [["coal", 1]]);
      rig.run(40);
      expect(must(rig.splitAt(X0, Y)).q).toEqual([]);
      const waiting = must(rig.beltAt(X0 + from.dx, Y + from.dy)).q;
      expect(waiting).toEqual([["coal", BELT_TICKS_PER_TILE]]);
    }
  });

  it("an output facing a belt's front, a chest or open ground stays blocked", () => {
    const rig = createRig(1);
    rig.put("splitter", X0, Y, 0);
    rig.put("belt", X0, Y - 1, 1); // the left output: a belt pointing back at the splitter
    rig.put("chest", X0, Y + 1, 0); // the right output: an inventory
    rig.fill(X0, Y, [["coal", 1]]);
    rig.run(40);
    expect(must(rig.splitAt(X0, Y)).q).toEqual([["coal", BELT_TICKS_PER_TILE]]);
    expect(must(rig.beltAt(X0, Y - 1)).q).toEqual([]);
    expect(must(rig.chestAt(X0, Y + 1)).every((s) => s === null)).toBe(true);
  });
});

describe("combiner: fairness", () => {
  /** A combiner at (X0 + 4, Y) pointing east with a one-tile feed on each side and a long output. */
  function combinerRig(opts: { left?: boolean; right?: boolean } = {}) {
    const { left = true, right = true } = opts;
    const rig = createRig(1);
    rig.put("combiner", X0 + 4, Y, 0);
    if (left) rig.put("belt", X0 + 4, Y - 1, 1);
    if (right) rig.put("belt", X0 + 4, Y + 1, 3);
    const out = chain(rig, X0 + 5, Y, 0, 10);
    return { rig, out };
  }

  it("with both inputs full the output alternates left, right, left, right exactly", () => {
    const { rig, out } = combinerRig();
    for (let i = 0; i < 100; i++) {
      feed(rig, X0 + 4, Y - 1, "coal");
      feed(rig, X0 + 4, Y + 1, "stone");
      rig.step();
    }
    const seq = itemsOn(rig, out);
    expect(seq.length).toBeGreaterThan(10);
    for (let i = 0; i + 1 < seq.length; i++) expect(seq[i]).not.toBe(seq[i + 1]);
    expect(seq[0]).toBe("coal"); // the oldest (the front) is the left one
  });

  it("with one input empty the other flows at full rate", () => {
    const { rig, out } = combinerRig({ right: false });
    for (let i = 0; i < 150; i++) {
      feed(rig, X0 + 4, Y - 1, "coal");
      rig.step();
    }
    expect(itemsOn(rig, out).length).toBeGreaterThanOrEqual(30);
  });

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
  it("a mine into a splitter's input works; into its side it holds", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    const mine = rig.put("mine", at.x, at.y, 0);
    const out = outputTile(mine);
    rig.put("splitter", out.x, out.y, 0); // its back is the mine's tile
    must(rig.mineAt(at.x, at.y)).held = "iron-ore";
    rig.run(1);
    expect(must(rig.splitAt(out.x, out.y)).q).toEqual([["iron-ore", 0]]);
    expect(must(rig.mineAt(at.x, at.y)).held).toBeNull();

    const side = createRig(1);
    const at2 = must(side.mineSpot());
    const mine2 = side.put("mine", at2.x, at2.y, 0);
    const out2 = outputTile(mine2);
    side.put("splitter", out2.x, out2.y, 1); // its back is north: the mine is on its right
    must(side.mineAt(at2.x, at2.y)).held = "iron-ore";
    side.run(5);
    expect(must(side.splitAt(out2.x, out2.y)).q).toEqual([]);
    expect(must(side.mineAt(at2.x, at2.y)).held).toBe("iron-ore");
  });

  it("a combiner fed by a mine and by an arm", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    const mine = rig.put("mine", at.x, at.y, 0);
    const O = outputTile(mine);
    rig.put("combiner", O.x, O.y, 3); // facing north: left is west (the mine), right is east
    rig.put("arm", O.x + 1, O.y, 2); // faces west, puts into the combiner
    rig.put("chest", O.x + 2, O.y, 0);
    must(rig.chestAt(O.x + 2, O.y))[0] = { item: "coal", n: 6 };
    const out = chain(rig, O.x, O.y - 1, 3, 8);
    must(rig.mineAt(at.x, at.y)).held = "iron-ore";
    rig.run(200);
    const seen = itemsOn(rig, out);
    expect(seen).toContain("iron-ore");
    expect(seen).toContain("coal");
  });
});

describe("splitter and combiner: owning items", () => {
  it("removing gives the building and the item inside, all or nothing", () => {
    const rig = createRig(1);
    rig.put("splitter", X0, Y, 0);
    rig.fill(X0, Y, [["coal", 1]]);
    rig.place(0, X0 + 0.5, Y + 2.5);
    const inv = must(rig.state.players.p0).inv;
    // No room for the coal beside the splitter: refused, nothing changes.
    const wood: Slot = { item: "wood", n: 20 };
    must(rig.state.players.p0).inv = inv.map((_, i) => (i === 0 ? null : { ...wood }));
    expect(() => rig.act(0, { type: "remove", x: X0, y: Y })).toThrow("Make room first.");
    expect(must(rig.splitAt(X0, Y)).q).toHaveLength(1);
    // Room for both.
    must(rig.state.players.p0).inv[1] = null;
    rig.act(0, { type: "remove", x: X0, y: Y });
    expect(rig.splitAt(X0, Y)).toBeUndefined();
    const held = must(rig.state.players.p0).inv.filter((s) => s !== null && s.item !== "wood");
    expect(held).toEqual([
      { item: "splitter", n: 1 },
      { item: "coal", n: 1 },
    ]);
  });

  it("'Grab all items' takes the item a combiner holds", () => {
    const rig = createRig(1);
    rig.put("combiner", X0, Y, 0);
    rig.fill(X0, Y, [["stone", 1]]);
    rig.place(0, X0 + 0.5, Y + 2.5);
    rig.act(0, { type: "grab", x: X0, y: Y });
    expect(must(rig.splitAt(X0, Y)).q).toEqual([]);
    expect(must(rig.state.players.p0).inv.some((s) => s?.item === "stone")).toBe(true);
  });

  it("is placed from the item like a belt, and a refused spot costs nothing", () => {
    const rig = createRig(1);
    rig.give(0, "splitter", 1);
    rig.place(0, X0 + 0.5, Y + 2.5);
    rig.act(0, { type: "place", slot: 0, item: "splitter", x: X0, y: Y, rot: 2 });
    expect(rig.splitAt(X0, Y)).toEqual({ q: [] });
    expect(must(rig.state.players.p0).inv[0]).toBeNull();
    rig.give(0, "combiner", 1);
    const again = { type: "place", slot: 0, item: "combiner", x: X0, y: Y, rot: 0 } as const;
    expect(() => rig.act(0, again)).toThrow();
    expect(must(rig.state.players.p0).inv[0]).toEqual({ item: "combiner", n: 1 });
  });

  it("is walkable, and `predict` matches the host walking over it", () => {
    const rig = createRig(1);
    rig.put("splitter", X0 + 1, Y, 0);
    rig.put("combiner", X0 + 2, Y, 0);
    rig.place(0, X0 + 0.5, Y + 0.5);
    const p = () => must(rig.state.players.p0);
    const snap = snapshotOf(rig.state);
    const start = structuredClone(rig.state);
    const go = { x: 1, y: 0 };
    for (let i = 0; i < 12; i++) rig.step([go]);
    const controls = Array.from({ length: 12 }, () => go);
    const predicted = must(predictFrom(snap, 0, controls, start));
    expect(p().x).toBeGreaterThan(X0 + 2);
    expect(predicted).toEqual({ x: p().x, y: p().y });
  });
});

describe("a loop through a splitter and a combiner", () => {
  /**
   * A ring of belts east along row y, through a splitter, two branches and a combiner, down, back
   * west along the bottom and up again. Nothing leaves it.
   */
  function ring(rig: Rig, ox: number, oy: number, closed = true): { x: number; y: number }[] {
    const tiles: { x: number; y: number }[] = [];
    const add = (kind: "belt", x: number, y: number, rot: Rot) => {
      rig.put(kind, x, y, rot);
      tiles.push({ x, y });
    };
    for (let x = ox; x <= ox + 3; x++) add("belt", x, oy, 0);
    rig.put("splitter", ox + 4, oy, 0);
    tiles.push({ x: ox + 4, y: oy });
    add("belt", ox + 4, oy - 1, 0);
    add("belt", ox + 5, oy - 1, 0);
    add("belt", ox + 6, oy - 1, 1); // into the combiner from the north
    add("belt", ox + 4, oy + 1, 0);
    add("belt", ox + 5, oy + 1, 0);
    add("belt", ox + 6, oy + 1, 3); // into the combiner from the south
    rig.put("combiner", ox + 6, oy, 0);
    tiles.push({ x: ox + 6, y: oy });
    for (let x = ox + 7; x <= ox + 9; x++) add("belt", x, oy, 0);
    if (!closed) return tiles; // a line that ends: a layout with no cycle
    add("belt", ox + 10, oy, 1); // down
    for (let y = oy + 1; y <= oy + 3; y++) add("belt", ox + 10, y, 1);
    add("belt", ox + 10, oy + 4, 2); // west
    for (let x = ox + 9; x >= ox + 1; x--) add("belt", x, oy + 4, 2);
    add("belt", ox, oy + 4, 3); // up
    for (let y = oy + 3; y >= oy + 1; y--) add("belt", ox, y, 3);
    return tiles;
  }

  const total = (rig: Rig, tiles: { x: number; y: number }[]): number =>
    tiles.reduce((n, t) => n + ((rig.beltAt(t.x, t.y) ?? rig.splitAt(t.x, t.y))?.q.length ?? 0), 0);

  it("keeps every item over 2,000 ticks: none lost, none doubled", () => {
    const rig = createRig(1);
    const tiles = ring(rig, X0 - 3, Y - 2);
    rig.fill(X0 - 3, Y - 2, [["coal", 4]]);
    rig.fill(X0 - 2, Y - 2, [["stone", 4]]);
    rig.fill(X0 + 7, Y + 2, [["wood", 4]]);
    for (let i = 0; i < 2000; i++) {
      rig.step();
      expect(total(rig, tiles)).toBe(12);
    }
    // And it is still moving: the coal is not where it started.
    expect(must(rig.beltAt(X0 - 3, Y - 2)).q.length).toBeLessThan(12);
  });

  it("the same layout across a chunk border and inside one gives the same items", () => {
    const run = (ox: number) => {
      const rig = createRig(1);
      const tiles = ring(rig, ox, Y - 2, false);
      rig.fill(ox, Y - 2, [["coal", 4]]);
      rig.fill(ox + 1, Y - 2, [["stone", 4]]);
      rig.run(400);
      return tiles.map((t) => (rig.beltAt(t.x, t.y) ?? rig.splitAt(t.x, t.y))?.q);
    };
    // x = 58 to 67 crosses the border at 64; x = 66 to 75 stays inside one chunk column.
    const crossing = run(58);
    expect(crossing.flat()).toHaveLength(8); // every item is somewhere on the line
    expect(crossing).toEqual(run(66));
  });

  it("after a save and a restore the same items come out", () => {
    const a = createRig(1);
    ring(a, X0 - 3, Y - 2);
    a.fill(X0 - 3, Y - 2, [["coal", 4]]);
    a.fill(X0 - 2, Y - 2, [["stone", 4]]);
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

  it("a combiner fed by a full belt on one side and an arm on the other serves the arm every turn", () => {
    const rig = createRig(1);
    const P = { x: C - 6, y: C }; // east of it: four belts into the pit
    rig.put("combiner", P.x, P.y, 0);
    rig.put("belt", P.x, P.y - 1, 1); // the left input: a belt
    rig.put("arm", P.x, P.y + 1, 3); // the right input: an arm facing the combiner
    rig.put("chest", P.x, P.y + 2, 0);
    must(rig.chestAt(P.x, P.y + 2)).splice(
      0,
      3,
      { item: "plank", n: 20 },
      { item: "plank", n: 20 },
      { item: "plank", n: 20 },
    );
    chain(rig, P.x + 1, P.y, 0, 4);
    for (let i = 0; i < 600; i++) {
      feed(rig, P.x, P.y - 1, "coal");
      rig.step();
    }
    const left = must(rig.chestAt(P.x, P.y + 2)).reduce((n, s) => n + (s?.n ?? 0), 0);
    const held = must(rig.armAt(P.x, P.y + 1)).i ? 1 : 0;
    const sold = 60 - left - held; // planks that reached the pit
    // One plank per swing and back (30 ticks): the arm never waits behind the belt.
    expect(sold).toBeGreaterThanOrEqual(18);
    // The belt kept its share of the rest: money = 100 a coal and 200 a plank.
    expect((rig.state.money - 200 * sold) / 100).toBeGreaterThan(80);
  });

  it("a combiner fed by a belt and a mine alternates to within one", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    const mine = rig.put("mine", at.x, at.y, 0);
    const O = outputTile(mine);
    rig.put("combiner", O.x, O.y, 3); // facing north: the mine is on its left
    rig.put("belt", O.x + 1, O.y, 2); // the right input: a belt pointing at it
    const out = chain(rig, O.x, O.y - 1, 3, 10);
    for (let i = 0; i < 150; i++) {
      topUp(rig, at.x, at.y, "iron-ore");
      feed(rig, O.x + 1, O.y, "stone");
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
    rig.put("arm", X0 + 2, Y, 0); // its back is the splitter
    rig.put("chest", X0 + 3, Y, 0);
    rig.fill(X0, Y, [["coal", 1]]);
    rig.run(1);
    expect(must(rig.splitAt(X0 + 1, Y)).q).toHaveLength(1); // arrived this tick
    expect(must(rig.armAt(X0 + 2, Y))).toEqual({ p: 0, t: 0 }); // and not taken
    rig.run(1);
    expect(must(rig.armAt(X0 + 2, Y))).toMatchObject({ i: "coal", p: 1 });
  });
});
