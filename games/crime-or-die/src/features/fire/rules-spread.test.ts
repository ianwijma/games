/**
 * How fire goes through a building, rule by rule and throw by throw, in buildings of paper (`testfire.ts`). Everybody sees the fire that the
 * owner's device worked out, and a save goes on with it. So one throw of the dice more, or two that change places, is another fire. In a real
 * city: `building.test.ts`.
 */
import { beforeEach, describe, expect, test } from "vitest";
import { STEP } from "../../drive/car";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import pins from "./rules-spread.json";
import { type PaperFire, paperFire, someone, stairs } from "./testfire";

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

// --- What stands beside it ---

/** In how many looks each thing round one square breaks that burns for ever. */
function wears(u: Unit, name: string, seconds: number): Record<string, number> {
  // It may not go to the shop beside it, or what breaks there counts too.
  for (const other of [units.A, units.B, units.C]) if (other !== u) only(other);
  only(u, name);
  const [col = 0, row = 0] = (name.split(" ")[1] ?? "").split("_").map(Number);
  const cols = Math.max(1, Math.round(u.wide / 2));
  const rows = Math.max(1, Math.round(u.deep / 2));
  p.dice(0);
  catches(u, ((col + 0.5) * u.wide) / cols, ((row + 0.5) * u.deep) / rows);
  forEver(name);
  p.news();
  const out: Record<string, number> = {};
  p.run(seconds, (after) => {
    for (const line of p.news()) {
      const [, what] = /^tear (.*) as \w+ by/.exec(line) ?? [];
      if (what) out[what] = Math.round(after / LOOK);
    }
  });
  return out;
}

describe("what stands beside a flame", () => {
  test("breaks each at its own moment: things soon, glass soon, a wall between rooms later, and one on the street last", () => {
    const all: Record<string, Record<string, number>> = {};
    for (const [u, name] of [
      ["A", "A 1_0"],
      ["A", "A 1_1"],
      ["A", "A 1_3"],
      ["A", "A 3_3"],
      ["A", "A 4_1"],
      ["C", "C 4_7"],
    ] as const) {
      p = paperFire();
      ({ units } = p);
      all[name] = wears(units[u], name, 140);
    }
    // In looks. What is not in there stands for ever, such as the oven beside `A 4_1`.
    expect(all).toEqual(pins.wears);
  });

  test("breaks where it stood, and the front where its first piece did: the town throws the splinters there", () => {
    const spots = (square: string, a: number, b: number, seconds: number) => {
      p = paperFire();
      ({ units } = p);
      only(units.A, square);
      p.dice(0);
      catches(units.A, a, b);
      forEver(square);
      p.spots.length = 0;
      p.run(seconds);
      return p.spots;
    };
    // The pane is 3.69 metres long and 0.15 thick, and begins where the wall on the left ends.
    expect(spots("A 0_0", 1, 1, 13)).toEqual([
      ...["tear A glass 2,0.1 at 2,0.08", "gone A glass 2,0.1 at 2,0.08"],
    ]);
    expect(spots("A 1_3", 2.88, 7, 60)).toEqual([
      ...[
        "gone A ash 2.9,6 at 2.88,6",
        "tear A stuff 2.9,6 at 2.88,6",
        "gone A stuff 2.9,6 at 2.88,6",
      ],
      ...["tear front of A at 4,7.93", "gone front of A at 4,7.93"],
      ...["tear A wall 4,7.9 at 4,7.93", "gone A wall 4,7.9 at 4,7.93"],
    ]);
  });

  test("turns to ash, and a wall falls: the first hole in the outside opens the shop to the street", () => {
    only(units.A, "A 1_3");
    p.dice(0);
    catches(units.A, 2.88, 7);
    forEver("A 1_3");
    p.news();
    p.run(140);
    expect(told().did).toEqual(pins.holes);
  });

  test("glass is no hole: the shop stays shut", () => {
    only(units.A, "A 0_0");
    p.dice(0);
    catches(units.A, 1, 1);
    forEver("A 0_0");
    p.news();
    p.run(13);
    expect(told().did).toEqual(["tear A glass 2,0.1 as glass by me", "gone A glass 2,0.1"]);
    expect(p.stands.isOpen(units.A)).toBe(false);
  });

  test("in a shop that is open already nobody opens it again", () => {
    p.stands.take("front:0:0:0", 0, 0);
    only(units.A, "A 1_3");
    p.dice(0);
    catches(units.A, 2.88, 7);
    forEver("A 1_3");
    p.run(140);
    expect(told().did.filter((o) => o.includes("front"))).toEqual([]);
  });

  test("two flames beside it wear it down twice as fast", () => {
    const alone = wears(units.A, "A 1_1", 30)["A wall 3.7,4"] ?? 0;
    p = paperFire();
    ({ units } = p);
    only(units.A, "A 1_1", "A 2_1");
    p.dice(0);
    catches(units.A, 2.88, 3);
    catches(units.A, 4.8, 3);
    for (const name of ["A 1_1", "A 2_1"]) forEver(name);
    const seconds = p.run(30, () => p.news().some((o) => o.startsWith("tear A wall 3.7,4")));
    expect(Math.round(seconds / LOOK)).toBe(Math.ceil(alone / 2));
  });

  test("a vault of steel stands, and so do the stairs and the outside of an upper floor", () => {
    const names = (floor: "M0" | "M1", square: string) => {
      p = paperFire();
      ({ units } = p);
      return Object.keys(wears(units[floor], `${floor} ${square}`, 140));
    };
    expect(names("M0", "6_5")).toEqual([]);
    expect(names("M0", "3_2")).toEqual([]);
    expect(names("M1", "0_6")).toEqual([]);
    // The same corner on the ground does fall.
    expect(names("M0", "0_6").length).toBeGreaterThan(2);
    // Upstairs a window breaks, and a wall between two rooms falls.
    expect(names("M1", "0_0")).toEqual(["M1 glass 2,0.1"]);
    expect(names("M1", "2_5")).toEqual([
      ...["M1 wall 4.1,13", "M1 wall 4.1,11.4", "M1 wall 4.1,9.8"],
    ]);
  });

  test("the heat of a fire is forgotten once nothing burns anywhere, and not before", () => {
    const { A, F } = units;
    const again = (elsewhere: boolean) => {
      p = paperFire();
      ({ units } = p);
      const full = wears(units.A, "A 1_1", 0.1);
      expect(full).toEqual({});
      if (elsewhere) catches(units.F, 9, 9);
      if (elsewhere) Object.assign(p.spread.all.at(-1) ?? {}, { left: 1e6 });
      p.dice(0.9);
      p.run(10);
      const [key = ""] = squares(units.A).flatMap((s) =>
        p.called(s.key) === "A 1_1" ? [s.key] : [],
      );
      p.spread.quench((x) => x < 1000);
      p.stands.taken.delete(key);
      catches(units.A, 2.88, 3);
      forEver("A 1_1");
      p.news();
      const first = p.run(30, () => p.news().some((o) => o.startsWith("tear A wall")));
      return Math.round(first / LOOK);
    };
    expect([A.key, F.key]).toEqual(["0:0:0", "mall:1:0:0"]);
    const [fresh, warm] = [again(false), again(true)];
    expect(fresh - warm).toBe(19);
  });

  test("is for whoever lit the flame beside it, and not for who began the fire", () => {
    only(units.A, "A 1_3", "A 3_3");
    p.dice(0);
    catches(units.A, 2.88, 7);
    catches(units.A, 6.72, 7, 1, friend);
    for (const name of ["A 1_3", "A 3_3"]) forEver(name);
    p.news();
    p.run(10);
    const tears = told().did.filter((o) => o.startsWith("tear"));
    expect(tears.sort()).toEqual([
      ...["tear A stuff 2.9,6 as ash by me", "tear A stuff 6.7,7 as ash by friend"],
    ]);
  });

  test("pays who lit that flame, but only for the first forty things of one fire", () => {
    p.dice(0);
    for (let a = 1; a < 32; a += 2) {
      catches(units.H, a, 1, 0.5, friend);
      catches(units.H, a, 29, 0.5, friend);
    }
    for (let b = 3; b < 29; b += 2) catches(units.H, 1, b, 0.5, friend);
    for (const f of p.spread.all) f.left = 1e6;
    p.dice(0.9);
    p.news();
    p.run(140);
    const tears = told().did.filter((o) => o.startsWith("tear"));
    // What stands there goes first, and counts as much as a wall.
    expect(tears.slice(0, 4).every((o) => o.includes("as ash by friend"))).toBe(true);
    // The front opens together with the first piece of it, and counts as one.
    expect(tears[4]).toBe("tear front of H as wall by friend");
    const pieces = tears.filter((_, k) => k !== 4).map((o) => o.split(" by ")[1]);
    expect(pieces.length).toBeGreaterThan(45);
    expect(pieces.slice(0, 40).every((o) => o === "friend")).toBe(true);
    expect(pieces.slice(40).every((o) => o === "nobody")).toBe(true);
    // All of it goes out. Another fire in the same building pays again, from the first thing on.
    p.spread.quench(() => true);
    p.dice(0);
    for (let b = 5; b < 27; b += 2) catches(units.H, 31, b, 0.5, me);
    for (const f of p.spread.all) f.left = 1e6;
    p.dice(0.9);
    p.news();
    p.run(140);
    const again = told().did.filter((o) => o.startsWith("tear"));
    expect(again.length).toBeGreaterThan(8);
    expect(again.every((o) => o.endsWith("by me"))).toBe(true);
  });
});

describe("to another floor and another shop", () => {
  /** When something lights, in looks since the first flame. */
  const when = (seconds: number, what: string) =>
    Math.round(p.run(seconds, () => p.news().includes(`gone ${what}`)) / LOOK);

  test("up the stairs after eight seconds at their foot, to where they come out", () => {
    only(units.M0, "M0 2_2");
    p.dice(0.9);
    catches(units.M0, 5, 5, 1, friend, 2);
    forEver("M0 2_2");
    p.news();
    expect(when(30, "M1 6_1")).toBe(Math.ceil(8 / LOOK));
    expect(flame("M1 6_1")).toMatchObject({ by: friend, h: 2, shop: p.numberOf(units.M1) });
    // Once: it burns there now.
    p.run(10);
    expect(p.burning().filter((o) => o.startsWith("M1"))).toHaveLength(1);
  });
  test("also past a floor, and never down", () => {
    only(units.M0, "M0 8_1");
    only(units.M1, "M1 6_1");
    p.dice(0.9);
    catches(units.M0, 17, 3);
    catches(units.M1, 13, 3);
    for (const name of ["M0 8_1", "M1 6_1"]) forEver(name);
    p.news();
    expect(when(30, "M2 1_5")).toBe(Math.ceil(8 / LOOK));
    p.stands.taken.delete(squares(units.M0)[22]?.key ?? "");
    p.run(20);
    expect(p.burning().filter((o) => o.startsWith("M0"))).toEqual(["M0 8_1"]);
  });

  test("in one look first the squares beside it, then the stairs, and then the shop next door", () => {
    const { M0, D } = units;
    p.rooms.get(M0.key)?.room.halls?.lifts.push(stairs(2, { a: 19, b: 7 }, { a: 7, b: 7 }));
    const [x, y] = p.inHouse(D.house, 20, 4);
    Object.assign(D, { x: x - M0.ux * 1.5, y: y - M0.uy * 1.5 });
    only(M0, "M0 9_3", "M0 8_3");
    p.dice(0.9);
    catches(M0, 19, 7);
    forEver("M0 9_3");
    // It stays wet until it has burned long enough for both.
    for (let k = 0; k < 8; k++) {
      p.spread.soak(flame("M0 9_3"), 0.01);
      p.run(2);
    }
    expect(p.burning()).toEqual(["M0 9_3"]);
    p.run(0.9);
    p.news();
    p.dice(0);
    p.run(1, () => p.burning().length > 1);
    expect(p.news()).toEqual([
      ...["throw", "gone M0 8_3", "throw"],
      ...["gone M2 3_3", "throw"],
      ...["gone D 1_1", "throw"],
    ]);
  });
  test("and stairs to a floor that is not there lead nowhere", () => {
    only(units.M2, "M2 4_2");
    p.dice(0.9);
    catches(units.M2, 9, 5);
    forEver("M2 4_2");
    p.news();
    p.run(12);
    expect(p.news()).toEqual([]);
  });

  test("through the wall to the shop beside it after fifteen seconds, where that is closest", () => {
    for (const [name, b, other] of [
      ["A 4_0", 1, "B 0_0"],
      ["A 4_1", 3, "B 0_1"],
      ["A 4_3", 7, "B 0_3"],
    ] as const) {
      p = paperFire();
      ({ units } = p);
      only(units.A, name);
      p.dice(0.9);
      catches(units.A, 8.64, b, 0.5, friend);
      forEver(name);
      p.news();
      expect(when(30, other), name).toBe(Math.ceil(15 / LOOK));
      expect(flame(other)).toMatchObject({ by: friend, shop: p.numberOf(units.B) });
    }
  });
  test("when that square is black already it does not look for another one", () => {
    only(units.A, "A 4_1");
    only(units.B, "B 0_0", "B 0_2", "B 1_1");
    p.dice(0.9);
    catches(units.A, 8.64, 3);
    forEver("A 4_1");
    p.run(30);
    expect(p.burning()).toEqual(["A 4_1"]);
  });
  test("only when the spot a metre past its side is in that shop, and floor of it is within a metre and a half", () => {
    /** Whether it lights that shop, when the spot a metre past this flame lies there in it. */
    const lights = (a: number, b: number, from: "M0" | "M1" = "M0") => {
      p = paperFire();
      ({ units } = p);
      const { D } = units;
      // That spot is 21 metres along the front and 7 in.
      const [x, y] = p.inHouse(D.house, 21 - a, 7 - b);
      Object.assign(D, { x, y });
      only(units[from], `${from} 9_3`);
      p.dice(0.9);
      catches(units[from], 19, 7);
      forEver(`${from} 9_3`);
      p.news();
      p.run(16);
      return p.burning().length > 1;
    };
    // Its floor begins at two metres.
    expect([0.55, 0.45, 0.3, 0.1].map((a) => lights(a, 3))).toEqual([true, false, false, false]);
    expect([5.9, 6.1, 7].map((a) => lights(a, 3))).toEqual([true, false, false]);
    expect([-0.1, 0.1, 5.9, 6.1].map((b) => lights(4, b))).toEqual([false, true, true, false]);
    // And only from the ground floor.
    expect(lights(4, 3, "M1")).toBe(false);
  });
  test("not to a shop that only begins behind that spot, however close its floor is", () => {
    for (const [from, all] of [
      [10.5, ["A 4_1", "B 0_1"]],
      [10.7, ["A 4_1"]],
    ] as const) {
      p = paperFire();
      ({ units } = p);
      const [x, y] = p.inHouse(units.B.house, from, 0.48);
      Object.assign(units.B, { x, y });
      only(units.A, "A 4_1");
      p.dice(0.9);
      catches(units.A, 8.64, 3);
      forEver("A 4_1");
      p.run(16);
      expect(p.burning(), `${from}`).toEqual(all);
    }
  });
  test("not over a hole in the floor to another part of the same shop", () => {
    const { D } = units;
    const halls = p.rooms.get(D.key)?.room.halls;
    // Of the three squares in a row the middle one is not there.
    Object.assign(halls ?? {}, {
      floor: [
        { a0: 0, a1: 2, b0: 0, b1: 6 },
        { a0: 4, a1: 6, b0: 0, b1: 6 },
      ],
    });
    expect(squares(D).map((s) => p.called(s.key))).toEqual([
      ...["D 0_0", "D 2_0", "D 0_1", "D 2_1", "D 0_2", "D 2_2"],
    ]);
    only(units.M0);
    p.dice(0.9);
    catches(D, 5, 3);
    forEver("D 2_1");
    p.run(20);
    expect(p.burning()).toEqual(["D 2_1"]);
  });
  test("both ways, and out of a shop in the middle to both sides", () => {
    only(units.B, "B 0_1", "B 4_1");
    p.dice(0.9);
    catches(units.B, 1, 3);
    catches(units.B, 9.4, 3);
    for (const name of ["B 0_1", "B 4_1"]) forEver(name);
    p.run(16);
    expect(p.burning()).toEqual(["B 0_1", "B 4_1", "A 4_1", "C 0_1"]);
  });
});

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
