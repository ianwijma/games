import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { canPlay, type Engine, KIND, type Kit, loadEngine, POSE, type Table } from "./engine";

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
  });

  it("gives nothing away to who does nothing", { timeout: 90_000 }, () => {
    // One swing of the shelf, on a machine with other parts than it was played on. `check start` waits longer.
    const prizes = [{ width: 4, height: 3, long: 6, weight: 40 }];
    const kit: Kit = { tray: true, pins: 4, dispensers: ["left", "right"], prizes };
    const table = engine.openPlayed({ seed: 3, chips: [0], cards: [1, 2], kit, lighter: true });
    let fell = 0;
    run(table, 240, () => {
      fell += table.fallen.length;
    });
    expect(fell).toBe(0);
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

  // CI is ten times slower than a desktop, so this may take long there. The long games are in `engine/`.
  const LONG = 90_000;
  it("tells about every piece that falls once, and uses its place again", { timeout: LONG }, () => {
    const table = engine.openPlayed({ seed: 8, chips: [0], cards: [99], lighter: true });
    const start = table.onTable;
    const seen = new Set<number>();
    let [told, dropped] = [0, 0];
    // Nothing falls until a dozen chips went in.
    run(table, 360, (i) => {
      for (const piece of table.fallen) {
        told++;
        seen.add(piece.serial);
        expect(piece.kind === "card" ? [99] : [0, 1, 2, 3, 4]).toContain(piece.tag);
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
      const table = engine.openPlayed({ seed, chips: [0], lighter: true });
      run(table, 70, (i) => i % 20 === 0 && table.drop(3, 0));
      return table.hash();
    };
    const five = play(5);
    expect(play(5)).toBe(five);
    expect(play(6)).not.toBe(five);
  });

  it("goes on where it was saved", () => {
    const kit: Kit = { tray: true, pins: 5, dispensers: ["left"] };
    const table = engine.openPlayed({ seed: 2, chips: [3, 4], cards: [11], kit });
    run(table, 100, (i) => i % 15 === 0 && table.drop(0, 2));
    const bytes = table.save();
    expect(bytes.length).toBeLessThan(16_000);
    const [a, b] = [engine.load(bytes, { kit }), engine.load(bytes, { kit })] as [Table, Table];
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

  it("has only the parts of its kit", () => {
    const bare = engine.open({ seed: 1, chips: [] });
    expect(bare.facts).toMatchObject({ tray: null, pins: null, dispensers: [], prizes: [] });
    expect(bare.dispense({ from: "left", kind: "card", tag: 1 })).toBe(false);

    const prize = { width: 4, long: 5, height: 0.8, weight: 14 };
    const kit: Kit = { tray: true, pins: 3, dispensers: ["right"], prizes: [prize] };
    const { facts, ...table } = engine.open({ seed: 1, chips: [], kit });
    expect(facts.tray?.floor).toBeLessThan(0);
    expect(new Set(facts.pins?.at.map(({ up }) => up)).size).toBe(3);
    expect(facts.dispensers).toHaveLength(1);
    expect(facts.dispensers[0]?.side).toBe("right");
    // Beside the table, not over it.
    expect(facts.dispensers[0]?.foot[0]).toBeGreaterThan(facts.halfWidth);
    expect(facts.prizes).toEqual([prize]);
    expect(table.dispense({ from: "left", kind: "card", tag: 1 })).toBe(false);
    expect(table.dispense({ from: "right", kind: 1, tag: 1 })).toBe(false);
  });

  it("lets a chip bounce down the pins, and says where it came out", () => {
    const table = engine.open({ seed: 5, chips: [], kit: { pins: 5 } });
    const out: number[] = [];
    let ticks = 0;
    for (const tag of [11, 12, 13, 14]) {
      table.drop(0, tag);
      run(table, 200, () => {
        ticks += table.knocks.filter(({ on }) => on === "pin").length;
        for (const chip of table.through) {
          expect(chip.tag).toBe(tag);
          out.push(chip.x);
        }
      });
    }
    // The same place in the slot, and every time another place on the shelf.
    expect(out).toHaveLength(4);
    expect(new Set(out.map(Math.round)).size).toBeGreaterThan(2);
    expect(ticks).toBeGreaterThan(8);
    expect(table.onTable).toBe(4);
  });

  it("throws cards and prizes onto the table from the sides", () => {
    const prizes = [{ width: 4, long: 5, height: 0.8, weight: 14 }];
    const kit: Kit = { dispensers: ["left", "right"], prizes };
    const table = engine.open({ seed: 5, chips: Array(300).fill(0), kit });
    table.moving = false;
    // Two on one side: the second waits for the first.
    expect(table.dispense({ from: "left", kind: "card", tag: 41 })).toBe(true);
    expect(table.dispense({ from: "left", kind: 0, tag: 42 })).toBe(true);
    expect(table.dispense({ from: "right", kind: "card", tag: 43, faceDown: true })).toBe(true);
    const at = () => {
      const poses = table.poses();
      const found = new Map<number, { x: number; y: number; kind: number }>();
      for (let i = 0; i < poses.length; i += POSE) {
        const [x, y, , , , , tag, kind] = poses.subarray(i, i + POSE) as unknown as number[];
        if ((kind as number) > KIND.chip) {
          found.set(tag as number, { x: x as number, y: y as number, kind: kind as number });
        }
      }
      return found;
    };
    // They start outside the walls, each on its own side.
    const { halfWidth } = table.facts;
    expect(at().get(41)?.x).toBeLessThan(-halfWidth);
    expect(at().get(43)?.x).toBeGreaterThan(halfWidth);
    run(table, 4);
    expect(at().get(42)?.x).toBeLessThan(-halfWidth);
    run(table, 150);
    const lies = at();
    expect(lies.get(42)).toMatchObject({ kind: KIND.prize });
    for (const { x, y } of lies.values()) {
      expect(Math.abs(x)).toBeLessThan(halfWidth);
      expect(y).toBeLessThan(6);
    }
  });

  it("has thick prizes that lie on a side as a box does", () => {
    const crate = { width: 4, height: 3, long: 6, weight: 40 };
    const kit: Kit = { dispensers: ["left", "right"], prizes: [crate] };
    const table = engine.open({ seed: 5, chips: [], kit });
    table.moving = false;
    table.dispense({ from: "left", kind: 0, tag: 1 });
    table.dispense({ from: "right", kind: 0, tag: 2 });
    run(table, 240);
    const { shelfTop } = table.facts;
    const poses = table.poses();
    const high: number[] = [];
    for (let i = 0; i < poses.length; i += POSE) {
      if (poses[i + 7] === KIND.prize) high.push(poses[i + 1] as number);
    }
    // On the bare shelf or on the table: its middle is half of one of its sizes above that.
    expect(high).toHaveLength(2);
    for (const y of high) {
      const halves = [0, shelfTop].flatMap((ground) => [2, 1.5, 3].map((h) => ground + h));
      expect(Math.min(...halves.map((h) => Math.abs(h - y)))).toBeLessThan(0.03);
    }
    expect(engine.load(table.save(), { kit })?.onTable).toBe(2);
  });

  it("goes on with other parts than it was saved with", () => {
    const old = engine.openPlayed({ seed: 2, chips: [3, 4], cards: [11] });
    const bytes = old.save();
    const kit: Kit = { tray: true, pins: 5, dispensers: ["left", "right"] };
    const now = engine.load(bytes, { kit }) as Table;
    expect(now.onTable).toBe(old.onTable);
    expect(now.facts.pins).not.toBeNull();
    now.drop(0, 1);
    run(now, 20);
    // And back again, with a chip on its way: it falls on the shelf.
    expect(engine.load(now.save())?.onTable).toBe(now.onTable);
  });

  it("keeps two tables apart", () => {
    const [a, b] = [1, 1].map((seed) => engine.open({ seed, chips: [0, 0] })) as [Table, Table];
    a.drop(0, 0);
    run(a, 10);
    expect(a.onTable).toBe(3);
    expect(b.onTable).toBe(2);
  });
});
