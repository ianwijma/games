/** What a fire does to what stands beside it, and how it gets to another floor and another shop. See `rules-spread.test.ts`. */
import { beforeEach, describe, expect, test } from "vitest";
import { STEP } from "../../drive/car";
import type { Unit } from "../../shops/unit";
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
