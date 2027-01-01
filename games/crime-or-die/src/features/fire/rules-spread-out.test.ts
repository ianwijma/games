/** How a fire ends: what is left, water, and nobody there. And what the street sees of it. See `rules-spread.test.ts`. */
import { beforeEach, describe, expect, test } from "vitest";
import { STEP } from "../../drive/car";
import type { Unit } from "../../shops/unit";
import pins from "./rules-spread.json";
import { type PaperFire, paperFire, someone } from "./testfire";


let p: PaperFire;
let units: PaperFire["units"];
const me = someone("me");
beforeEach(() => {
  p = paperFire();
  ({ units } = p);
});
/** Seconds between two looks. The clock goes in steps, so it is one step more than half a second. */
const LOOK = 31 * STEP;
const centi = (n: number) => Math.round(n * 100) / 100 || 0;

const light = (u: Unit, a: number, b: number, reach: number, odds: number, by = me) =>
  p.spread.light(...p.at(u, a, b), 0, p.numberOf(u), reach, odds, by);
const catches = (u: Unit, a: number, b: number, reach = 1, by = me, h = 0) =>
  p.spread.catches(...p.at(u, a, b), h, p.numberOf(u), reach, by);
/** The flame on the square with this name. */
function flame(name: string) {
  const f = p.spread.all.find((o) => p.called(o.at.key) === name);
  if (!f) throw new Error(`${name} does not burn`);
  return f;
}
/** Every square of a floor, and the key of each. */
const squares = (u: Unit) => {
  const { all } = p.spread;
  const before = all.length;
  const own = (p.spread as unknown as { hot(u: Unit): { key: string }[] }).hot(u);
  expect(all.length).toBe(before);
  return own;
};
/** All of this floor is black already, but for these. So the fire can only go there. */
function only(u: Unit, ...free: string[]) {
  for (const { key } of squares(u)) {
    if (!free.includes(p.called(key))) p.stands.take(key, 0, 0);
  }
  p.news();
}
/** This one burns for as long as the test needs. */
const forEver = (name: string) => Object.assign(flame(name), { left: 1e6 });
/** What happened without the throws, and how many of those there were. */
function told() {
  const all = p.news();
  return { throws: all.filter((o) => o === "throw").length, did: all.filter((o) => o !== "throw") };
}

// --- What is left ---

describe("when the last flame of a shop is out", () => {
  /** So many of its twenty squares are black. */
  const leaves = (many: number) => {
    const all = squares(units.A);
    for (const s of all.slice(0, many - 1)) p.stands.take(s.key, 0, 0);
    p.dice(0);
    const last = all[many - 1] as unknown as { mid: { a: number; b: number } };
    catches(units.A, last.mid.a, last.mid.b, 0.5);
    p.news();
    p.spread.quench(() => true);
    return told().did;
  };
  test("and eleven of twenty squares are black, it is a ruin without windows that is open to the street", () => {
    expect(leaves(11)).toEqual([
      ...["tear front of A as ash by me", "gone front of A"],
      "gone A glass 2,0.1",
    ]);
  });
  test("and with ten of them it is not", () => {
    expect(leaves(10)).toEqual([]);
  });
  test("one that is open already only loses its windows", () => {
    p.stands.take("front:0:0:0", 0, 0);
    expect(leaves(15)).toEqual(["gone A glass 2,0.1"]);
  });
  test("it opens where that last flame stood", () => {
    p.spots.length = 0;
    leaves(11);
    // The first square of the third row: its middle is at 0.96,5.
    const at = p.spots.at(-4)?.split(" at ")[1];
    expect(at?.split(",").map((v) => Math.round(Number(v)))).toEqual([1, 5]);
    expect(p.spots.slice(-3)).toEqual([
      ...[`tear front of A at ${at}`, `gone front of A at ${at}`, `gone A glass 2,0.1 at ${at}`],
    ]);
  });
  test("not as long as something burns in there, and what burns in another shop does not count", () => {
    p.dice(0);
    only(units.A, "A 0_0", "A 4_3");
    catches(units.A, 1, 1);
    catches(units.A, 8.6, 7);
    catches(units.B, 5, 5);
    p.news();
    const [first, second] = p.spread.all;
    p.spread.quench((x) => x === first?.x);
    expect(p.news()).toEqual([]);
    p.spread.quench((x) => x === second?.x);
    expect(told().did[0]).toBe("tear front of A as ash by me");
  });
  test("an upper floor stays as it is", () => {
    only(units.M1, "M1 0_0");
    catches(units.M1, 1, 1);
    p.news();
    p.spread.quench(() => true);
    expect(p.news()).toEqual([]);
  });
});

test("a floor is looked up again when its room was thrown away meanwhile", () => {
  only(units.A, "A 1_1", "A 2_1", "A 2_2");
  p.dice(0);
  catches(units.A, 2.88, 3);
  forEver("A 1_1");
  const wallsOf = (name: string) => flame(name).at.next.map(({ walls }) => walls.length);
  expect(wallsOf("A 1_1")).toEqual([0, 0, 1, 0]);
  const own = p.rooms.get(units.A.key);
  if (!own) throw new Error("No room");
  // The same room, made again: in this one the wall in the middle is not there.
  p.rooms.set(units.A.key, { room: own.room, pieces: own.pieces.filter((o) => o.b0 !== 3.92) });
  p.news();
  catches(units.A, 4.8, 5);
  forEver("A 2_2");
  // On the floor of before there is a wall between this one and the square before it.
  expect(wallsOf("A 2_2")).toEqual([0, 0, 0, 0]);
  const { x: gone } = flame("A 1_1");
  p.spread.quench((x) => x === gone);
  p.run(LOOK);
  expect(p.burning()).toEqual(["A 2_2", "A 2_1"]);
});

// --- Water, and nobody there ---

describe("water", () => {
  test("puts out a square after 2.2 seconds of it, however it is given", () => {
    p.dice(0);
    catches(units.A, 4.8, 1);
    const f = flame("A 2_0");
    for (let k = 0; k < 21; k++) p.spread.soak(f, 0.1);
    expect(p.burning()).toEqual(["A 2_0"]);
    p.spread.soak(f, 0.11);
    expect(p.burning()).toEqual([]);
    // Too late: there is nothing any more.
    expect(() => p.spread.soak(f, 5)).not.toThrow();
  });

  test("keeps the whole building wet for three seconds: nothing breaks, and it goes on at 0.009", () => {
    only(units.C, "C 2_2", "C 1_2", "C 3_2");
    only(units.A, "A 0_0");
    p.dice(0);
    catches(units.C, 4.8, 4.7);
    catches(units.A, 1, 1);
    for (const name of ["C 2_2", "A 0_0"]) forEver(name);
    p.news();
    // On the flame in one shop, and the other one is wet too.
    p.spread.soak(flame("C 2_2"), 0.1);
    p.dice(0.009, 0.0089, 0);
    p.run(LOOK);
    expect(p.news()).toEqual(["throw", "throw", "gone C 1_2", "throw"]);
    p.dice(0.5);
    for (let k = 0; k < 8; k++) {
      p.spread.soak(flame("C 2_2"), 0.01);
      p.run(2);
    }
    expect(told().did).toEqual([]);
    // From three seconds after the last drop it goes on.
    p.dice(0.01);
    const dry = p.run(5, () => p.news().includes("gone C 3_2"));
    expect(dry).toBeGreaterThan(0.99);
    expect(dry).toBeLessThan(1 + LOOK);
    p.run(13);
    expect(told().did.some((o) => o.startsWith("tear A glass"))).toBe(true);
  });

  test("stops it on the stairs and at the wall as well, in that building alone", () => {
    only(units.M0, "M0 2_2");
    only(units.A, "A 4_1");
    p.dice(0.9);
    catches(units.M0, 5, 5);
    catches(units.A, 8.64, 3);
    for (const name of ["M0 2_2", "A 4_1"]) forEver(name);
    p.run(20, () => {
      p.spread.soak(flame("M0 2_2"), 0.001);
    });
    expect(p.burning()).toEqual(["M0 2_2", "A 4_1", "B 0_1"]);
  });

  test("of a cannon puts out all that gets wet, in any building, and nothing else", () => {
    p.dice(0);
    light(units.A, 4.8, 1, 0.97, 1);
    catches(units.F, 9, 9);
    const asked: string[] = [];
    const before = p.burning();
    p.spread.quench((x, y) => {
      const f = p.spread.all.find((o) => o.x === x && o.y === y);
      asked.push(f ? p.called(f.at.key) : "?");
      return x > 1000 || asked.length === 2;
    });
    expect(asked).toEqual(before);
    expect(p.burning()).toEqual(["A 1_0", "A 3_0"]);
    expect(p.spread.blazes).toHaveLength(1);
  });
});

describe("with nobody around", () => {
  /** Four flames in the row, and everybody so many metres from its door. */
  const left = (metres: number, already = 121) => {
    only(units.A, "A 0_0", "A 1_0", "A 2_0", "A 0_3");
    p.dice(0);
    // The closest one to the door is neither the first nor the last.
    for (const [a, b] of [
      [1, 7],
      [4.8, 1],
      [1, 1],
      [2.9, 1],
    ] as const) {
      catches(units.A, a, b, 0.5);
    }
    for (const f of p.spread.all) f.left = 1e6;
    const [blaze] = p.spread.blazes;
    if (!blaze) throw new Error("No fire");
    Object.assign(p.town.guests[0]?.hero ?? {}, {
      x: blaze.x + metres * 0.6,
      y: blaze.y - metres * 0.8,
    });
    p.flow.now += already;
    p.news();
  };
  test("it goes out one square after the other, each 1.6 seconds, the one closest to the door first", () => {
    left(261);
    p.run(1.55);
    expect(p.burning()).toHaveLength(4);
    p.run(0.1);
    expect(p.burning()).toEqual(["A 0_3", "A 0_0", "A 1_0"]);
    p.run(1.6);
    expect(p.burning()).toEqual(["A 0_3", "A 0_0"]);
    p.run(1.6);
    expect(p.burning()).toEqual(["A 0_3"]);
    p.run(1.6);
    expect(p.burning()).toEqual([]);
  });
  test("not as long as one of them is within 260 metres", () => {
    left(261);
    p.town.guests.push(someone("close", p.town.guests[0]?.hero.x ?? 0, 60));
    const [blaze] = p.spread.blazes;
    Object.assign(p.town.guests[1]?.hero ?? {}, { x: (blaze?.x ?? 0) + 259, y: blaze?.y });
    p.run(10);
    expect(p.burning()).toHaveLength(4);
    p.town.guests.pop();
    p.run(1.7);
    expect(p.burning()).toHaveLength(3);
  });
  test("not in the first two minutes, by the clock of the street", () => {
    left(300, 110);
    p.run(9.9);
    expect(p.burning()).toHaveLength(4);
    p.run(1.8);
    expect(p.burning()).toHaveLength(3);
  });
  test("it is wet meanwhile, so it does not go on", () => {
    left(261);
    p.stands.taken.delete(squares(units.A)[3]?.key ?? "");
    p.dice(0.01);
    p.run(1.55);
    expect(p.burning()).toHaveLength(4);
  });
  test("only what burns in that building goes out, and nothing when that was the last of it", () => {
    left(261);
    catches(units.F, 9, 9);
    // As if it stood right before the door of the row.
    const { x, y } = p.spread.blazes[0] ?? { x: 0, y: 0 };
    Object.assign(p.spread.all.at(-1) ?? {}, { left: 1e6, x, y });
    // Somebody stands at that one.
    p.town.guests.push(someone("there", 1500, 70));
    const begun = p.spread.blazes[1];
    if (begun) begun.since -= 500;
    p.dice(0.9);
    p.run(12);
    expect(p.burning()).toEqual(["F 4_4"]);
  });
  test("of two fires that end in the same step the one that began first goes first", () => {
    const ends = (order: readonly ("A" | "D")[]) => {
      p = paperFire();
      ({ units } = p);
      const free = { A: "A 0_0", D: "D 1_0" };
      for (const name of order) only(units[name], free[name]);
      p.dice(0);
      for (const name of order) catches(units[name], name === "A" ? 1 : 3, 1, 0.5);
      for (const f of p.spread.all) f.left = 1e6;
      Object.assign(p.town.guests[0]?.hero ?? {}, { x: 9000, y: 9000 });
      p.flow.now += 200;
      p.news();
      // Nothing happens before that one step, and nothing is left after it.
      p.run(2, () => p.told.length > 0);
      expect(p.burning()).toEqual([]);
      return told().did.filter((o) => o.startsWith("tear"));
    };
    const [row, mall] = ["tear front of A as ash by me", "tear front of D as ash by me"];
    expect(ends(["A", "D"])).toEqual([row, mall]);
    expect(ends(["D", "A"])).toEqual([mall, row]);
  });
  test("two minutes are those of the street, and three wet seconds those of the town: on the owner's device they do not go alike", () => {
    left(261, 0);
    // The street is a tick ahead in all six steps of the town, so it begins a tick sooner than after two minutes of the town.
    const begins = p.ticks(130, () => p.burning().length < 4);
    expect(begins).toBeCloseTo(121.6, 5);
    // As long as the street stands still they stay where they are, and what is wet dries.
    p = paperFire();
    ({ units } = p);
    only(units.C, "C 2_2", "C 1_2");
    p.dice(0);
    catches(units.C, 4.8, 4.7);
    forEver("C 2_2");
    p.spread.soak(flame("C 2_2"), 0.1);
    p.dice(0.02);
    const street = p.flow.now;
    const dry = p.run(6, () => {
      p.flow.now = street;
      return p.burning().length > 1;
    });
    expect(dry).toBeGreaterThan(3);
    expect(dry).toBeLessThan(3 + LOOK);
  });
  test("a clock that jumps puts out more than one in a step", () => {
    left(261);
    p.spread.step(3.3);
    expect(p.burning()).toEqual(["A 0_3", "A 0_0"]);
    p.spread.step(60);
    expect(p.burning()).toEqual([]);
  });
});

test("more than twenty squares take two engines, and when it gets smaller one is enough again", () => {
  p.dice(0);
  for (let k = 0; k < 20; k++) catches(units.H, 16, 15, 20);
  for (const f of p.spread.all) f.left = 1e6;
  p.dice(0.9);
  const engines = () => {
    p.step();
    return p.spread.blazes[0]?.engines;
  };
  expect(engines()).toBe(1);
  catches(units.H, 16, 15, 20);
  Object.assign(p.spread.all.at(-1) ?? {}, { left: 1e6 });
  expect(engines()).toBe(2);
  const last = p.spread.all.at(-1);
  p.spread.quench((x, y) => x === last?.x && y === last?.y);
  expect(engines()).toBe(1);
});

// --- What the street sees of it ---

describe("smoke", () => {
  const burns = (u: Unit, many: number) => {
    p.dice(0);
    for (let k = 0; k < many; k++) catches(u, 16, 15, 20);
    expect(p.spread.all).toHaveLength(many);
  };
  test("comes out of a building from ten squares on, one column for every two", () => {
    burns(units.H, 9);
    expect(p.spread.smoke).toEqual([]);
    catches(units.H, 16, 15, 20);
    expect(p.spread.smoke).toHaveLength(5);
    catches(units.H, 16, 15, 20);
    expect(p.spread.smoke).toHaveLength(6);
  });
  test("first through the roof, then out of the front, the right, the back and the left, and round again", () => {
    burns(units.H, 24);
    const { x, y, ux, uy, width, depth, height } = units.H.house;
    const spots = p.spread.smoke.map((s) => {
      const [dx, dy] = [s.x - x, s.y - y];
      return { a: dx * ux + dy * uy, b: dy * ux - dx * uy, h: s.h };
    });
    expect(spots).toHaveLength(12);
    for (const [k, { a, b, h }] of spots.entries()) {
      if (k % 5 === 0) expect(h).toBe(height);
      else {
        expect(h).toBeGreaterThanOrEqual(2.5);
        expect(h).toBeLessThanOrEqual(2.5 + (height - 2.5) * 0.8);
      }
      expect(Math.abs(a)).toBeLessThanOrEqual(width / 2 + 0.700001);
      expect(Math.abs(b)).toBeLessThanOrEqual(depth / 2 + 0.700001);
      // 0.7 metres outside of the front, the right, the back and the left.
      const out = [0, -b - depth / 2, a - width / 2, b - depth / 2, -a - width / 2][k % 5];
      expect(out).toBeCloseTo(k % 5 === 0 ? 0 : 0.7, 6);
    }
    expect(spots.map(({ a, b, h }) => [a, b, h].map(centi))).toEqual(pins.smoke);
  });
});

describe("flames on a wall", () => {
  /** In the measures of the building, from its left front corner: where, how high, and which way the wall looks there. */
  const seen = (u: Unit) => {
    const { house: h } = u;
    const front = Math.atan2(h.uy, h.ux);
    return p.spread.walls.map((w) => {
      const [dx, dy] = [w.x - h.x, w.y - h.y];
      const turn = (((w.out ?? 0) - front) * 180) / Math.PI;
      const a = dx * h.ux + dy * h.uy + h.width / 2;
      const b = dy * h.ux - dx * h.uy + h.depth / 2;
      return [w.behind, centi(a), centi(b), centi(w.h), ((Math.round(turn) % 360) + 360) % 360];
    });
  };
  test("of a low building: against it and over its roof, on every side with a street", () => {
    p.dice(0);
    catches(units.A, 1, 1, 0.5);
    catches(units.A, 4.8, 3, 0.5);
    catches(units.B, 5, 1, 0.5);
    catches(units.C, 8.64, 14, 0.5);
    expect(seen(units.A)).toEqual(pins.walls);
    // At the back of this one there is only more of the building.
    catches(units.A, 2.88, 7, 0.5);
    expect(seen(units.A)).toEqual(pins.walls);
  });
  test("as high as the building where a shop sticks out of it", () => {
    p.dice(0);
    const [x, y] = p.inHouse(units.C.house, 20, -5);
    Object.assign(units.C, { x, y });
    catches(units.C, 4.8, 1, 0.5);
    expect(seen(units.C)).toEqual([
      ["wall", 24.8, -5, 0, 270],
      ["roof", 24.8, -5, 6, 270],
    ]);
  });
  test("of a high one only against it, until ten squares burn", () => {
    p.dice(0);
    catches(units.H, 1, 1, 0.5);
    expect(seen(units.H).map(([what]) => what)).toEqual(["wall", "wall"]);
    for (let k = 0; k < 8; k++) catches(units.H, 16, 15, 20);
    expect(seen(units.H)).toHaveLength(2);
    catches(units.H, 16, 15, 20);
    expect(seen(units.H)).toEqual(pins.high);
  });
  test("over the roof as it is a metre in from the wall, and not further in", () => {
    p.dice(0);
    catches(units.H, 1, 15, 0.5);
    for (let k = 0; k < 9; k++) catches(units.H, 16, 15, 20);
    // From 1.28 metres in this building is a metre higher there.
    expect(seen(units.H)).toEqual([
      ["wall", 0, 15, 0, 180],
      ["roof", 0, 15, 12, 180],
    ]);
  });
  test("higher up for every floor, and never over the roof", () => {
    p.dice(0);
    for (const u of [units.M0, units.M1, units.M2]) catches(u, 1, 3, 0.5);
    const high = () => seen(units.M0).flatMap(([what, , , h]) => (what === "wall" ? [h] : []));
    expect(high()).toEqual([0, 3.6, 7.2]);
    // Two metres below the roof at most. Each side is worked out once, so it takes a new one to see that.
    for (const [height, all] of [
      [5, [0, 3, 3]],
      [1.5, [0, 0, 0]],
    ] as const) {
      p = paperFire();
      ({ units } = p);
      p.dice(0);
      Object.assign(units.M0.house, { height });
      for (const u of [units.M0, units.M1, units.M2]) catches(u, 1, 3, 0.5);
      expect(high(), `${height}`).toEqual(all);
    }
  });
  test("go out with the flame behind them", () => {
    p.dice(0);
    catches(units.A, 1, 1, 0.5);
    expect(p.spread.walls.length).toBeGreaterThan(0);
    p.spread.quench(() => true);
    expect(p.spread.walls).toEqual([]);
  });
});

// --- All of it together ---

test("a whole fire, with the dice of the game: three shops, in the order in which it takes them", () => {
  catches(units.A, 5, 2, 3);
  const lines: string[] = [];
  // In which step, after how many throws since it began, and what. So one throw more or less is in every line that comes after it.
  let throws = 0;
  const write = (step: number) => {
    for (const line of p.news()) {
      if (line === "throw") throws++;
      else lines.push(`${step} ${throws}: ${line}`);
    }
  };
  write(0);
  const end = p.run(900, (after) => {
    write(Math.round(after / STEP));
    return p.spread.all.length === 0;
  });
  expect(end).toBeLessThan(900);
  lines.push(`${throws} in all`);
  expect(lines).toEqual(pins.whole);
});
