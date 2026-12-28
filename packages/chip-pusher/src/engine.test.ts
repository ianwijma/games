import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { canPlay, type Engine, KIND, loadEngine, POSE, type Table } from "./engine";

let engine: Engine;
beforeAll(async () => {
  const file = readFileSync(new URL("./engine.wasm", import.meta.url));
  engine = await loadEngine(new Uint8Array(file));
});

const run = (table: Table, steps: number, each?: (step: number) => void) => {
  for (let i = 0; i < steps; i++) {
    table.step();
    each?.(i);
  }
};
/** The tags of all pieces, chips and cards apart. */
const tagsOf = (table: Table) => {
  const [chips, cards]: [number[], number[]] = [[], []];
  const poses = table.poses();
  for (let i = 0; i < poses.length; i += POSE) {
    const kind = poses[i + 7];
    if (kind === KIND.chip) chips.push(poses[i + 6] as number);
    if (kind === KIND.card) cards.push(poses[i + 6] as number);
  }
  return { chips, cards };
};

describe("the table", () => {
  it("runs here, and says so", () => {
    expect(canPlay()).toBe(true);
  });

  it("starts played in, with the tags of the game on its pieces", () => {
    const table = engine.openPlayed({ seed: 1, chips: [0, 1, 2, 3, 4], cards: [40, 41, 42] });
    const { chips, cards } = tagsOf(table);
    expect(chips.length).toBeGreaterThan(400);
    expect(new Set(chips)).toEqual(new Set([0, 1, 2, 3, 4]));
    expect([...cards].sort()).toEqual([40, 41, 42]);
    expect(table.onTable).toBe(chips.length + cards.length);
    expect(table.facts.tray).toBeNull();
    // It lies still: nothing falls by itself.
    table.moving = false;
    run(table, 60);
    expect(table.onTable).toBe(chips.length + cards.length);
  });

  it("fills a table of any size", () => {
    const table = engine.open({ seed: 3, size: 1.6, chips: Array(50).fill(9), cards: [7] });
    expect(table.onTable).toBe(51);
    expect(table.facts.halfWidth).toBeCloseTo(24);
    expect(tagsOf(table).cards).toEqual([7]);
  });

  it("drops a chip where you aim, and lets you hear it land", () => {
    const table = engine.open({ seed: 1, chips: [] });
    table.drop(-6, 1234);
    const loudest = { speed: 0, on: "", x: 0 };
    run(table, 60, () => {
      for (const knock of table.knocks)
        if (knock.speed > loudest.speed) Object.assign(loudest, knock);
    });
    expect(loudest).toMatchObject({ on: "floor", what: "chip" });
    // Out of the slot it falls 8 cm: the book says 128 cm/s.
    expect(loudest.speed).toBeGreaterThan(100);
    expect(loudest.speed).toBeLessThan(180);
    const poses = table.poses();
    expect(poses[6]).toBe(1234);
    expect(poses[0]).toBeGreaterThan(-9);
    expect(poses[0]).toBeLessThan(-3);
  });

  it("tells about every piece that falls once, and uses its place again", () => {
    // Short, because CI is ten times slower than a desktop. The long games are in `engine/`.
    const table = engine.openPlayed({ seed: 8, chips: [0], cards: [99] });
    const start = table.onTable;
    const seen = new Set<number>();
    let [told, dropped] = [0, 0];
    run(table, 300, (i) => {
      for (const piece of table.fallen) {
        told++;
        seen.add(piece.serial);
        expect(piece.card ? [99] : [0, 1, 2, 3, 4]).toContain(piece.tag);
        expect(["front", "side"]).toContain(piece.what);
        if (piece.what === "front") expect(piece.z).toBeGreaterThan(table.facts.front);
      }
      if (i % 10 === 0) table.drop(Math.sin(i) * 12, 1 + (dropped++ % 4));
    });
    expect(told).toBeGreaterThan(5);
    expect(seen.size).toBe(told);
    expect(start + dropped - told).toBe(table.onTable);
    // What fell made room for what came.
    expect(table.places).toBeLessThan(start + dropped);
  });

  it("gives the same game for the same seed, and another one for another seed", () => {
    const play = (seed: number) => {
      const table = engine.openPlayed({ seed, chips: [0] });
      run(table, 70, (i) => i % 20 === 0 && table.drop(3, 0));
      return table.hash();
    };
    const five = play(5);
    expect(play(5)).toBe(five);
    expect(play(6)).not.toBe(five);
  });

  it("goes on where it was saved", () => {
    const table = engine.openPlayed({ seed: 2, chips: [3, 4], cards: [11], tray: true });
    run(table, 100, (i) => i % 15 === 0 && table.drop(0, 2));
    const bytes = table.save();
    expect(bytes.length).toBeLessThan(16_000);
    const [a, b] = [engine.load(bytes), engine.load(bytes)] as [Table, Table];
    expect(a.onTable).toBe(table.onTable);
    expect(a.shelfZ).toBeCloseTo(table.shelfZ, 4);
    expect(a.moving).toBe(true);
    expect(a.facts).toEqual(table.facts);
    const sorted = (t: Table) => tagsOf(t).chips.sort();
    expect(sorted(a)).toEqual(sorted(table));
    for (const t of [a, b]) run(t, 40, (i) => i === 5 && t.drop(2, 1));
    expect(a.hash()).toBe(b.hash());
  });

  it("does not load what is not a table", () => {
    const bytes = engine.open({ seed: 1, chips: [1, 2, 3] }).save();
    const other = bytes.slice();
    other[0] = 200;
    expect(engine.load(other)).toBeNull();
    expect(engine.load(bytes.slice(0, 30))).toBeNull();
    expect(engine.load(new Uint8Array(0))).toBeNull();
    expect(engine.load(bytes)?.onTable).toBe(3);
  });

  it("builds towers, and says what had to make room", () => {
    const table = engine.openPlayed({ seed: 4, chips: [0], cards: [1] });
    const before = table.onTable;
    table.towers({ count: 1, layers: 10, tags: [2] });
    const taken = table.fallen.length;
    expect(taken).toBeGreaterThan(0);
    expect(table.fallen.every((piece) => piece.what === "taken")).toBe(true);
    expect(table.onTable).toBe(before - taken + 60);
    expect(tagsOf(table).chips.filter((tag) => tag === 2)).toHaveLength(60);
  });

  it("keeps two tables apart", () => {
    const [a, b] = [1, 1].map((seed) => engine.open({ seed, chips: [0, 0] })) as [Table, Table];
    a.drop(0, 0);
    run(a, 10);
    expect(a.onTable).toBe(3);
    expect(b.onTable).toBe(2);
  });
});
