/** Two engines at one fire, how firefighters get back, and who sees them. See `rules-hoses.test.ts`. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { House } from "../../map/finder";
import type { Floor } from "../../play/floor";
import type { Unit } from "../../shops/unit";
import type { Run } from "../../traffic/brigade";
import type { Walker } from "../../traffic/walker";
import type { Flame } from "./rules-spread";
import { type PaperHoses, paperHoses } from "./testhoses";


/** What one of them has to do: a hose knows more than anybody else may see. */
interface Team {
  run: Run;
  w: Walker;
  floor: Floor | null;
  line: { x: number; y: number; floor: Floor | null }[];
  target: Flame | null;
  sprays: boolean;
  home: boolean;
  via: { x: number; y: number } | null;
}
interface Inside {
  teams: Team[];
  floorOf(u: Unit): Floor;
  doorsTo(floor: Floor, to: { x: number; y: number }, burns: boolean): readonly unknown[];
}
let p: PaperHoses;
let units: PaperHoses["units"];
beforeEach(() => {
  p = paperHoses();
  ({ units } = p);
  p.dice(0);
});
const inside = () => p.hoses as unknown as Inside;
const team = (k: number) => inside().teams[k] as Team;
/** Sets the square at this spot on fire. */
function lights(u: Unit, a: number, b: number): Flame {
  p.spread.catches(...p.at(u, a, b), 0, p.numberOf(u), 1, null);
  return p.spread.all.at(-1) as Flame;
}
const called = (f: Flame | null) => f && p.called(f.at.key);
/** An engine before the building of this shop. It stands left of the middle. */
const engine = (u: Unit, many = 2) => p.engine(u.house, 6, -8, many);
/** Puts one of them somewhere in a shop, as if they just came in there. */
function put(k: number, u: Unit, a: number, b: number) {
  const t = team(k);
  const [x, y] = p.at(u, a, b);
  const floor = inside().floorOf(u);
  Object.assign(t, {
    floor,
    path: [],
    end: null,
    thought: 0,
    moved: p.flow.now,
    since: p.flow.now,
  });
  Object.assign(t.w, { x, y, indoors: floor });
  return t;
}
/** The doors of a room, in place of the one in its front. */
function doors(u: Unit, ...exits: [a: number, b: number, da: number, db: number][]) {
  const room = p.rooms.get(u.key)?.room as { halls?: object } | undefined;
  if (!room) throw new Error("No room");
  room.halls = {
    ...{ stalls: [], dark: [], lifts: [], ...room.halls },
    exits: exits.map(([a, b, da, db]) => ({ a, b, da, db, half: 0.8 })),
  };
}
const gridOf = (u: Unit) => {
  const grid = p.rooms.get(u.key)?.room.grid;
  if (!grid) throw new Error("No grid");
  return grid;
};
const street = (x: number, y: number, h: House) => p.where({ x, y, indoors: null } as never, h);

// --- More than one engine ---

/** For more than twenty squares two of them come. */
describe("two engines at one fire", () => {
  const two = (u: Unit, many = 1) => [
    p.engine(u.house, 6, -8, many),
    p.engine(u.house, 14, -8, many),
  ];
  test("know of each other who is busy with what", () => {
    const { H } = units;
    for (const b of [5, 20]) lights(H, 16, b);
    const [one, other] = two(H) as [Run, Run];
    p.both(
      [
        [one, "works"],
        [other, "works"],
      ],
      0.1,
    );
    expect(inside().teams.map((t) => t.run === one)).toEqual([true, false]);
    expect(inside().teams.map((t) => called(t.target))).toEqual(["H 8_2", "H 8_9"]);
  });

  test("the first one drives off while it still burns: its people come out, and those of the other one put it out", () => {
    const { H } = units;
    for (const b of [5, 14]) lights(H, 16, b);
    const [one, other] = two(H, 2) as [Run, Run];
    const soak = vi.spyOn(p.spread, "soak").mockImplementation(() => {});
    p.both(
      [
        [one, "works"],
        [other, "works"],
      ],
      6,
    );
    expect(inside().teams.map((t) => t.sprays)).toEqual([true, true, true, true]);
    soak.mockRestore();
    const theirs = inside().teams.filter((t) => t.run === other);
    let gone = 0;
    p.both(
      [
        [one, "back"],
        [other, "works"],
      ],
      20,
      (after) => {
        // Whoever is called back has no water any more.
        expect(inside().teams.some((t) => t.run === one && t.sprays)).toBe(false);
        if (gone === 0 && !inside().teams.some((t) => t.run === one)) gone = after;
        return gone > 0 && p.spread.all.length === 0;
      },
    );
    expect(gone).toBeGreaterThan(1);
    expect(p.burning()).toEqual([]);
    // The same ones, still with their own hose, and on duty.
    expect(inside().teams).toEqual(theirs);
    expect(other.crew?.map((w) => w.duty)).toEqual([true, true]);
    expect(one.crew?.map((w) => [w.duty, w.indoors])).toEqual([
      [false, null],
      [false, null],
    ]);
  });

  test("each waits forty seconds of its own for who cannot get back", () => {
    const { H } = units;
    lights(H, 16, 5);
    const [one, other] = two(H) as [Run, Run];
    p.both(
      [
        [one, "works"],
        [other, "works"],
      ],
      3,
    );
    for (const { w } of inside().teams) Object.assign(w, { state: "fly" });
    expect(p.back(one, 30)).toBe(30);
    expect(p.back(other, 60)).toBeCloseTo(40.1, 5);
    // The first one was called back long before.
    expect(p.back(one, 60)).toBeCloseTo(0.1, 5);
  });

  test("everybody sees the hoses of both", () => {
    const { H } = units;
    lights(H, 16, 5);
    const [one, other] = two(H, 2) as [Run, Run];
    p.both(
      [
        [one, "works"],
        [other, "works"],
      ],
      1,
    );
    const from = p.hoses
      .seenBy(p.looksAt(null))
      .map(({ line: [o] }) => o && street(o.x, o.y, H.house));
    expect(from).toEqual([
      ...["street 4.3,-9.3", "street 4.3,-6.7"],
      ...["street 12.3,-9.3", "street 12.3,-6.7"],
    ]);
  });
});

describe("nobody stands still for ever on the street", () => {
  const begins = () => {
    lights(units.C, 5, 13);
    const run = engine(units.C, 1);
    p.hoses.works(run);
    return { run, w: team(0).w };
  };
  test("pushed back after every step they are through the door after eight seconds", () => {
    const { run, w } = begins();
    const [x, y] = [w.x, w.y];
    const seconds = p.works(run, 20, () => {
      if (!team(0).floor) Object.assign(w, { x, y });
      return team(0).floor !== null;
    });
    expect(seconds).toBeGreaterThan(7.9);
    expect(seconds).toBeLessThan(8.4);
  });
  test("and after eight seconds without coming any closer, also when they do walk", () => {
    const { run, w } = begins();
    const turns = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ] as const;
    let k = 0;
    p.town.wayRound = () => {
      const [dx, dy] = turns[Math.floor(k++ / 5) % 4] as readonly [number, number];
      return { x: w.x + dx * 5, y: w.y + dy * 5 };
    };
    const seconds = p.works(run, 20, () => team(0).floor !== null);
    expect(seconds).toBeGreaterThan(8);
    expect(seconds).toBeLessThan(10);
  });
  test("stuck against something they stand there for 2.5 seconds", () => {
    const { run } = begins();
    p.town.wayRound = (w) => ({ x: w.x, y: w.y });
    const seconds = p.works(run, 20, () => team(0).floor !== null);
    expect(seconds).toBeGreaterThan(2.45);
    expect(seconds).toBeLessThan(2.75);
  });
});

// --- Back ---

describe("when it is out", () => {
  test("they walk back along the hose, through the same door, and only then the engine may go", () => {
    lights(units.M1, 3, 3);
    const run = engine(units.M0);
    p.works(run, 30, () => p.spread.all.length === 0);
    const [one, two] = run.crew as [Walker, Walker];
    const seen: string[] = [];
    const seconds = p.back(run, 60, () => {
      const at = one.indoors ? p.nameOf((one.indoors as unknown as Floor).unit) : "street";
      if (seen.at(-1) !== at) seen.push(at);
      expect(inside().teams.some((t) => t.sprays)).toBe(false);
    });
    expect(seen).toEqual(["M1", "M0", "street"]);
    expect(seconds).toBeGreaterThan(4);
    for (const w of [one, two]) {
      expect(p.where(w, units.M0.house)).toMatch(/^street 4\.\d,-(9|6)/);
      expect([w.v, w.indoors, w.duty, w.hired]).toEqual([0, null, false, false]);
    }
    expect(inside().teams).toEqual([]);
    // Nobody is there any more.
    expect(p.hoses.back(run)).toBe(true);
  });

  test("who is down is not waited for, and comes out of the building all the same", () => {
    lights(units.C, 5, 13);
    const run = engine(units.C);
    p.works(run, 6);
    const [one] = run.crew as [Walker];
    Object.assign(one, { hurt: true });
    const seconds = p.back(run, 60);
    expect(seconds).toBeLessThan(10);
    expect([one.indoors, one.duty]).toEqual([null, false]);
  });

  test("who cannot get back holds them up for forty seconds at most, counted from the first moment of it", () => {
    lights(units.C, 5, 13);
    const run = engine(units.C);
    p.works(run, 6);
    Object.assign(run.crew?.[0] ?? {}, { state: "fly" });
    expect(p.back(run, 60)).toBeCloseTo(40.1, 5);
    // And from the start again when they had to work in between.
    p = paperHoses();
    ({ units } = p);
    p.dice(0);
    lights(units.C, 5, 13);
    const other = engine(units.C);
    p.works(other, 3);
    Object.assign(other.crew?.[0] ?? {}, { state: "fly" });
    p.back(other, 30);
    p.works(other, 1);
    expect(p.back(other, 60)).toBeCloseTo(40.1, 5);
  });

  test("of two engines only the one that is called back goes", () => {
    lights(units.A, 5, 1);
    lights(units.M0, 10, 3);
    const [row, mall] = [engine(units.A), engine(units.M0)];
    for (const run of [row, mall]) p.works(run, 2);
    p.back(row, 30);
    expect(inside().teams.map((t) => t.run === mall)).toEqual([true, true]);
  });

  test("what a door leads to is looked up again for the next fire", () => {
    const { H } = units;
    doors(H, [16, 0, 0, -1], [0, 3, -1, 0]);
    lights(H, 16, 9);
    const run = engine(H, 1);
    p.works(run, 3);
    p.back(run, 30);
    // Meanwhile nobody gets through any more behind the front door.
    const grid = gridOf(H);
    grid.fill(grid.col(12), 0, grid.col(20), grid.row(1.5) + 1, 1);
    grid.fill(grid.col(12), 0, grid.col(20), grid.row(6), 1);
    const again = engine(H, 1);
    again.blaze = run.blaze;
    p.works(again, 30, () => team(0).floor !== null);
    // Through the one in the side.
    expect(p.where(team(0).w, H.house)).toMatch(/^H 1,/);
  });
});

// --- Who sees it ---

describe("somebody who looks", () => {
  const spots = (
    all: readonly { line: readonly { x: number; y: number }[] }[],
    u: Unit | null,
    h: House,
  ) =>
    all.map(({ line }) =>
      line.map((o) =>
        u ? p.where({ ...o, indoors: { unit: u } } as never, h) : street(o.x, o.y, h),
      ),
    );
  /** One of them sprays on the first floor, and the hose goes through the ground floor. */
  const upstairs = () => {
    const f = lights(units.M1, 3, 3);
    const run = engine(units.M0, 1);
    p.works(run, 20, () => team(0).sprays);
    return { f, run };
  };
  test("at the street sees what lies there and on the ground floor, as one hose", () => {
    upstairs();
    const { M0, D } = units;
    const all = p.hoses.seenBy(p.looksAt(null));
    expect(spots(all, null, M0.house)).toEqual([
      ["street 4.3,-9.3", "street 10,-1.1", "street 10,1", "street 5,5"],
    ]);
    expect(all.map((o) => o.spray)).toEqual([null]);
    expect(p.hoses.seenBy(p.looksAt(M0))).toEqual(all);
    expect(p.hoses.seenBy(p.looksAt(D))).toEqual(all);
  });
  test("upstairs sees only that part, up to their hands, and the water", () => {
    const { f } = upstairs();
    const { M0, M1, M2 } = units;
    const all = p.hoses.seenBy(p.looksAt(M1));
    expect(spots(all, M1, M0.house)).toEqual([["M1 13,3", p.where(team(0).w, M0.house)]]);
    expect(all.map((o) => o.spray)).toEqual([{ x: f.x, y: f.y }]);
    expect(p.hoses.seenBy(p.looksAt(M2))).toEqual([]);
  });
  test("sees no water as long as they are on their way, and a hose that goes up and down again in two parts", () => {
    const { M0, M1 } = units;
    const { run } = upstairs();
    p.hoses.back(run);
    expect(p.hoses.seenBy(p.looksAt(M1)).map((o) => o.spray)).toEqual([null]);
    // Back on the ground by other stairs.
    const t = team(0);
    const knot = (u: Unit, a: number, b: number) => {
      const [x, y] = p.at(u, a, b);
      return { x, y, floor: inside().floorOf(u) };
    };
    t.line.push(knot(M1, 7, 7), knot(M0, 9, 9));
    put(0, M0, 11, 11);
    expect(p.hoses.seenBy(p.looksAt(null)).map(({ line }) => line.length)).toEqual([4, 2]);
  });
  test("one bend alone is no hose, but for who sprays there", () => {
    const { M1 } = units;
    upstairs();
    const t = team(0);
    t.line.splice(t.line.findIndex((o) => o.floor?.unit.key === M1.key));
    expect(p.hoses.seenBy(p.looksAt(M1)).map(({ line }) => line.length)).toEqual([1]);
    t.sprays = false;
    expect(p.hoses.seenBy(p.looksAt(M1))).toEqual([]);
  });
  test("is upstairs on any floor but the ground floor, and never in a safehouse", () => {
    const up = (u: Unit | null) => p.hoses.isUp(p.looksAt(u));
    const { A, M0, M1, M2 } = units;
    expect([null, A, M0, M1, M2].map(up)).toEqual([false, false, false, true, true]);
    expect(p.hoses.isUp({ shop: 123_456_789, hero: { x: 0, y: 0 } as never })).toBe(false);
    vi.spyOn(p.stands, "unitOf").mockReturnValue({ ...M1, mall: { ...M1.mall, den: {} } } as never);
    expect(up(M1)).toBe(false);
  });
  test("sees nothing when nobody is at work", () => {
    expect(p.hoses.seenBy(p.looksAt(null))).toEqual([]);
  });
});

test("the hose has a bend where something is in the way, and none where nothing is", () => {
  const { A } = units;
  lights(A, 1, 7);
  const run = engine(A, 1);
  let most = 0;
  p.works(run, 20, () => {
    most = Math.max(most, team(0).line.length);
    return team(0).sprays;
  });
  // The engine, before and behind the door, and the corner of the wall.
  expect(team(0).line).toHaveLength(4);
  expect(most).toBe(4);
  const last = team(0).line.at(-1);
  expect(p.where({ ...last, indoors: team(0).floor } as never, A.house)).toBe("A 6.3,3.8");
});
