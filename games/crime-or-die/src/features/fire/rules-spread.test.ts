/**
 * How a fire begins in a building and goes on there, rule by rule and throw by throw, in buildings of paper (`testfire.ts`). Everybody sees
 * the fire that the owner's device worked out, and a save goes on with it. So one throw of the dice more, or two that change places, is
 * another fire. What it does to what stands beside it, and to other floors: `rules-spread-across.test.ts`. How it ends, and what the street
 * sees of it: `rules-spread-out.test.ts`. In a real city: `building.test.ts`.
 */
import { beforeEach, describe, expect, test } from "vitest";
import { STEP } from "../../drive/car";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import pins from "./rules-spread.json";
import { type PaperFire, paperFire, someone } from "./testfire";


let p: PaperFire;
let units: PaperFire["units"];
const me = someone("me");
const friend = someone("friend");
beforeEach(() => {
  p = paperFire();
  ({ units } = p);
});
/** Seconds between two looks. The clock goes in steps, so it is one step more than half a second. */
const LOOK = 31 * STEP;
const near = (n: number) => expect.closeTo(n, 6);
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
/** Takes one piece of a building away, by its name. */
function breaks(u: Unit, name: string) {
  const piece = p.rooms.get(u.key)?.pieces.find((o) => p.called(o.key) === name);
  if (!piece) throw new Error(`There is no ${name}`);
  p.stands.take(piece.key, 0, 0);
  p.news();
}
/** This one burns for as long as the test needs. */
const forEver = (name: string) => Object.assign(flame(name), { left: 1e6 });
/** What happened without the throws, and how many of those there were. */
function told() {
  const all = p.news();
  return { throws: all.filter((o) => o === "throw").length, did: all.filter((o) => o !== "throw") };
}

// --- How it begins ---

describe("something lights the floor", () => {
  test("every square in reach throws once, in the order of the floor, and one that burns throws again for how long", () => {
    p.dice(0.4, 0.5, 0.5, 0.6, 0.49, 0);
    // A metre from the middle of the third square: the two beside it are 0.96 away, and the one behind it exactly that metre.
    light(units.A, 4.8, 1, 1.0000001, 0.5);
    expect(p.news()).toEqual([
      ...["throw", "crime wreck 82.9,66.2 by me", "gone A 1_0", "throw"],
      ...["throw", "throw"],
      ...["throw", "gone A 2_1", "throw"],
    ]);
    expect(p.spread.all.map((f) => f.left)).toEqual([23, 18]);
    // What burns already does not throw any more.
    p.dice(0.9);
    light(units.A, 4.8, 1, 1.0000001, 0.5);
    expect(p.news()).toEqual(["throw", "throw"]);
  });

  test("how far it reaches counts from the side of a square", () => {
    p.dice(0.9);
    for (const [reach, many] of [
      [0.5, 1],
      [0.95, 1],
      [0.97, 3],
      [0.99, 3],
      [1.01, 4],
    ] as const) {
      light(units.A, 4.8, 1, reach, 0.5);
      expect(p.news(), `${reach}`).toHaveLength(many);
    }
  });

  test("a wall in between stops it, but the throw is gone all the same", () => {
    p.dice(0);
    light(units.A, 2.88, 3, 1.1, 1);
    // Both squares beside it, the one before it, and its own. The one behind the wall threw too.
    expect(p.burning()).toEqual(["A 1_0", "A 0_1", "A 1_1", "A 2_1"]);
    expect(told().throws).toBe(5 + 4);
    breaks(units.A, "A wall 2.3,4");
    light(units.A, 2.88, 3, 1.1, 1);
    expect(p.burning().at(-1)).toBe("A 1_2");
  });

  test("a bottle that broke against a wall lies in it, so it lights both sides", () => {
    p.dice(0);
    // 0.22 from the wall, and then 0.19.
    light(units.A, 2.88, 3.7, 0.4, 1);
    expect(p.burning()).toEqual(["A 1_1"]);
    light(units.A, 2.88, 3.73, 0.4, 1);
    expect(p.burning()).toEqual(["A 1_1", "A 1_2"]);
  });

  test("what stands in the room is not in the way, a window is", () => {
    p.dice(0);
    only(units.A, "A 1_3", "A 1_0");
    catches(units.A, 2.88, 5, 2);
    expect(p.burning()).toEqual(["A 1_3"]);
    // From the street, before the window.
    p.stands.take("front:0:0:0", 0, 0);
    p.spread.catches(...p.at(units.A, 2.88, -1), 0, 0, 3, me);
    expect(p.burning()).toEqual(["A 1_3"]);
    breaks(units.A, "A glass 2,0.1");
    p.spread.catches(...p.at(units.A, 2.88, -1), 0, 0, 3, me);
    expect(p.burning()).toEqual(["A 1_3", "A 1_0"]);
  });

  test("from the street only a shop that is open to it, as far as it reaches", () => {
    p.dice(0);
    const [x, y] = p.at(units.A, 7, 0.5);
    p.spread.light(x, y, 0, 0, 1, 1, me);
    p.spread.catches(x, y, 0, 0, 1, me);
    expect(p.news()).toEqual([]);
    p.stands.take("front:0:0:0", 0, 0);
    breaks(units.A, "A wall 7.4,0.1");
    p.spread.light(...p.at(units.A, 7, -0.9), 0, 0, 0.8, 1, me);
    expect(p.burning()).toEqual([]);
    p.spread.light(...p.at(units.A, 7, -0.9), 0, 0, 1, 1, me);
    expect(p.burning()).toEqual(["A 3_0"]);
    p.spread.catches(...p.at(units.A, 9, -0.9), 0, 0, 1, me);
    // There the wall still stands.
    expect(p.burning()).toEqual(["A 3_0"]);
  });

  test("never in a safehouse, and not in a shop that is not there", () => {
    const { A } = units;
    const [x, y] = p.at(A, 5, 1);
    p.spread.light(x, y, 0, 123_456_789, 3, 1, me);
    p.spread.catches(x, y, 0, 123_456_789, 3, me);
    Object.assign(p.stands, { dens: new Set([p.numberOf(A)]) });
    light(A, 5, 1, 3, 1);
    catches(A, 5, 1, 3);
    expect(p.news()).toEqual([]);
    expect(p.spread.blazes).toEqual([]);
  });

  test("the closest square that did not burn yet catches it for sure, and only that one", () => {
    p.dice(0.999);
    catches(units.A, 5, 2.9, 3);
    expect(p.news()).toEqual(["crime wreck 82.9,66.2 by me", "gone A 2_1", "throw"]);
    // Next is the one on the right: 0.76 away. Then the front: 0.9. Then the left: 1.16.
    for (const name of ["A 3_1", "A 2_0", "A 1_1"]) {
      catches(units.A, 5, 2.9, 3);
      expect(p.news()).toEqual([`gone ${name}`, "throw"]);
    }
    expect(p.spread.all.map((f) => centi(f.left))).toEqual([27.99, 27.99, 27.99, 27.99]);
    catches(units.A, 5, 2.9, 1.1);
    expect(p.news()).toEqual([]);
  });

  test("behind a wall is not the closest: then the next one that it can get to", () => {
    only(units.A, "A 2_2", "A 0_1");
    catches(units.A, 4.8, 3.7, 4);
    expect(p.burning()).toEqual(["A 0_1"]);
  });
});

describe("a flame", () => {
  test("knows its square, its shop, how high it is, and who lit it", () => {
    p.dice(0.25);
    catches(units.M1, 9, 3, 1, friend, 3.6);
    const [f] = p.spread.all;
    expect(f).toMatchObject({ h: 3.6, left: 20.5, burnt: 0, soaked: 0, wide: 1.1 });
    expect([f?.shop, f?.by, f?.in.key]).toEqual([p.numberOf(units.M1), friend, units.M1.key]);
  });

  test("stands a bit beside the middle of its square, always at the same spot", () => {
    p.dice(0);
    light(units.A, 4.8, 3, 9, 1);
    const off = p.spread.all.map((f) => {
      const [x, y] = onMapOf(units.A, f.at.mid.a, f.at.mid.b);
      const [dx, dy] = [f.x - x, f.y - y];
      const { ux, uy } = units.A;
      return [dx * ux + dy * uy, dy * ux - dx * uy].map(centi);
    });
    expect(off.length).toBeGreaterThan(8);
    expect(off.flat().every((v) => Math.abs(v) <= 0.45)).toBe(true);
    expect(off).toEqual(pins.beside);
  });

  test("is the first of a fire only once: the police hear of it, and somebody will call", () => {
    p.dice(0);
    p.flow.now = 777;
    catches(units.M1, 9, 3, 1, friend);
    // Before the door of the ground floor, also when it begins upstairs.
    const [x, y] = onMapOf(units.M0, 10, -2);
    const at = `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;
    expect(p.news()[0]).toBe(`crime wreck ${at} by friend`);
    expect(p.spread.blazes).toEqual([
      {
        ...{ x: near(x), y: near(y), h: 0, high: 3, size: 4, since: 777 },
        ...{
          house: units.M0.house,
          left: Number.POSITIVE_INFINITY,
          water: 1,
          calls: 75,
          engines: 1,
        },
      },
    ]);
    const [blaze] = p.spread.blazes;
    p.flow.now = 800;
    catches(units.M0, 3, 3);
    expect(p.news().filter((o) => o.startsWith("crime"))).toEqual([]);
    expect(p.spread.blazes).toHaveLength(1);
    expect(p.spread.blazes[0]).toBe(blaze);
  });

  test("burns in its own building, and not in the one with the same number on another island", () => {
    catches(units.A, 5, 1);
    const all = [units.A, units.C, units.M0, units.F];
    expect(all.map((u) => p.spread.burnsIn(u.house))).toEqual([true, true, false, false]);
    catches(units.F, 9, 9);
    expect(p.spread.blazes.map((b) => b.house)).toEqual([units.A.house, units.F.house]);
    p.spread.quench((x) => x < 1000);
    expect(all.map((u) => p.spread.burnsIn(u.house))).toEqual([false, false, false, true]);
  });

  test("at most sixty in one building and a hundred in the city, and then nothing is thrown for how long", () => {
    p.dice(0);
    light(units.H, 16, 15, 99, 1);
    expect(p.spread.all).toHaveLength(60);
    expect(told().throws).toBe(240 + 60);
    light(units.F, 15, 16, 99, 1);
    expect(p.spread.all).toHaveLength(100);
    expect(told().throws).toBe(240 + 40);
    // No room: then there is no fire there at all, and nobody hears of one.
    catches(units.A, 5, 1);
    expect(p.news()).toEqual([]);
    expect(p.spread.burnsIn(units.A.house)).toBe(false);
    // One of the big building goes out. The other building is not full yet, and the first one could go on too.
    const [first] = p.spread.all;
    p.spread.quench((x, y) => x === first?.x && y === first?.y);
    catches(units.A, 5, 1);
    expect(p.spread.all).toHaveLength(100);
    expect(p.burning().at(-1)).toBe("A 2_0");
  });
});

// --- How it goes on ---

describe("every half second a flame", () => {
  test("throws for the square on its right, its left, behind it and before it, and lights it at less than 0.03", () => {
    p.dice(0, 0.03, 0.029, 0.5, 0.03, 0.0299, 0.5);
    catches(units.C, 4.8, 4.7);
    forEver("C 2_2");
    p.news();
    p.run(LOOK - STEP);
    expect(p.news()).toEqual([]);
    p.step();
    expect(p.news()).toEqual([
      ...["throw", "throw", "gone C 1_2", "throw"],
      ...["throw", "throw", "gone C 2_1", "throw"],
    ]);
    // What began in this look does not go on in the same one.
    expect(p.spread.all.map((f) => f.burnt > 0)).toEqual([true, false, false]);
  });

  test("the half second stands still as long as nothing burns anywhere", () => {
    only(units.C, "C 2_2", "C 1_2");
    p.dice(0);
    catches(units.C, 4.8, 4.7);
    p.run(0.3);
    p.spread.quench(() => true);
    p.run(5);
    p.stands.taken.delete(squares(units.C)[12]?.key ?? "");
    catches(units.C, 4.8, 4.7);
    p.news();
    const seconds = p.run(1, () => p.news().length > 0);
    expect(seconds).toBeCloseTo(LOOK - 0.3, 6);
  });

  test("also in the first second of a town", () => {
    p.town.now = 0;
    only(units.C, "C 2_2", "C 1_2");
    p.dice(0.02);
    catches(units.C, 4.8, 4.7);
    p.run(LOOK);
    expect(p.burning()).toEqual(["C 2_2", "C 1_2"]);
  });

  test("not through a wall that still stands: then it does not throw for that one either", () => {
    only(units.A, "A 1_1", "A 1_2");
    p.dice(0);
    catches(units.A, 2.88, 3);
    forEver("A 1_1");
    p.news();
    p.run(LOOK * 3);
    expect(p.news()).toEqual([]);
    breaks(units.A, "A wall 2.3,4");
    p.run(LOOK);
    expect(p.news()).toEqual(["throw", "gone A 1_2", "throw"]);
  });

  test("throws for a whole fire in one order: first who burned first", () => {
    only(units.C, "C 1_2", "C 3_2", "C 1_3", "C 3_3");
    p.dice(0);
    catches(units.C, 6.72, 4.7);
    catches(units.C, 2.88, 4.7);
    for (const name of ["C 3_2", "C 1_2"]) forEver(name);
    p.news();
    p.dice(0, 0, 0.9);
    p.run(LOOK);
    expect(p.news()).toEqual(["throw", "gone C 3_3", "throw", "throw"]);
  });

  test("burns for 18 to 28 seconds, and then its square stays black", () => {
    for (const [dice, seconds] of [
      [0, 18],
      [0.5, 23],
      [0.99, 27.9],
    ] as const) {
      p = paperFire();
      ({ units } = p);
      only(units.A, "A 2_0");
      p.dice(dice);
      catches(units.A, 4.8, 1);
      const gone = p.run(60, () => p.spread.all.length === 0);
      expect(gone).toBeGreaterThan(seconds - 0.001);
      expect(gone).toBeLessThan(seconds + 3 * STEP);
      expect(p.stands.taken.has(squares(units.A)[2]?.key ?? "")).toBe(true);
      expect(p.spread.blazes).toEqual([]);
    }
  });
});

describe("the last flame of a floor", () => {
  const lit = (free: string, before?: () => void) => {
    // Or it goes through the wall before its time is up.
    only(units.B);
    only(units.C, "C 0_0", free);
    p.dice(0);
    catches(units.C, 1, 1);
    p.dice(0.9);
    before?.();
    p.run(18.1);
    return p.burning();
  };
  test("lights the closest square up to six metres away before it is out", () => {
    // 4.7 metres to the side of this one, and 6.6 to that of the next.
    expect(lit("C 0_3")).toEqual(["C 0_3"]);
  });
  test("but not further", () => {
    expect(lit("C 0_4")).toEqual([]);
  });
  test("not through a wall, and not on another floor or in the shop beside it", () => {
    only(units.B, "B 0_0", "B 1_0");
    only(units.A, "A 1_1", "A 1_2");
    p.dice(0);
    catches(units.A, 2.88, 3);
    p.run(18.1);
    expect(p.burning()).toEqual([]);
  });
  test("not as long as it is wet", () => {
    expect(
      lit("C 0_3", () => {
        p.run(16);
        p.spread.soak(flame("C 0_0"), 0.1);
      }),
    ).toEqual([]);
  });
  test("and only the last one: as long as another one burns there it just goes out", () => {
    only(units.B);
    only(units.C, "C 0_0", "C 4_7", "C 0_2");
    p.dice(0);
    catches(units.C, 1, 1);
    catches(units.C, 8.6, 14);
    forEver("C 4_7");
    p.dice(0.9);
    p.run(18.1);
    expect(p.burning()).toEqual(["C 4_7"]);
  });
  test("a flame in the shop beside it does not count as one of this floor", () => {
    expect(
      lit("C 0_3", () => {
        // Black already, but for this test it burns once more.
        p.stands.taken.delete(squares(units.B)[12]?.key ?? "");
        catches(units.B, 5, 5);
        forEver("B 2_2");
      }),
    ).toEqual(["B 2_2", "C 0_3"]);
    expect(p.burning()).toHaveLength(2);
  });

  test("waits when too much burns already, a second each time, until there is room", () => {
    only(units.B);
    only(units.C, "C 0_0", "C 0_1");
    p.dice(0);
    catches(units.C, 1, 1);
    light(units.H, 16, 15, 99, 1);
    light(units.F, 15, 16, 99, 1);
    expect(p.spread.all).toHaveLength(100);
    for (const f of p.spread.all.slice(1)) f.left = 1e6;
    p.dice(0.9);
    p.run(18.1);
    expect(flame("C 0_0").left).toBeCloseTo(0.92, 1);
    p.run(1);
    expect(flame("C 0_0").left).toBeGreaterThan(0.85);
    // One of another building goes out. Then it finds its next one.
    const last = p.spread.all.at(-1);
    p.spread.quench((x, y) => x === last?.x && y === last?.y);
    p.run(1);
    expect(p.burning()).toContain("C 0_1");
    expect(p.burning()).not.toContain("C 0_0");
  });
  test("waits as well when only its own building is full", () => {
    const { M0, M1, M2, D } = units;
    only(M1, "M1 0_0");
    // Nothing up the stairs or next door, or that takes the room that comes free.
    for (const u of [M2, D]) only(u);
    p.dice(0);
    catches(M1, 1, 1);
    light(M0, 10, 7, 99, 1);
    expect(p.spread.all).toHaveLength(60);
    for (const f of p.spread.all.slice(1)) f.left = 1e6;
    p.dice(0.9);
    p.run(18.5);
    // There is nothing left that it could light. It waits all the same.
    expect(p.burning()[0]).toBe("M1 0_0");
    const last = p.spread.all.at(-1);
    p.spread.quench((x, y) => x === last?.x && y === last?.y);
    p.run(1);
    expect(p.burning()).not.toContain("M1 0_0");
  });
});
