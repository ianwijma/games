/**
 * Firefighters with a hose, rule by rule, in buildings of paper (`testhoses.ts`): three whole jobs, who can work, which flame they pick and
 * when the water comes. The fire stands still in here, but for what they put out. Which door and which stairs they take:
 * `rules-hoses-way.test.ts`. More than one engine, and how they get back: `rules-hoses-team.test.ts`. In a real city: `inside.test.ts`.
 */
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { House } from "../../map/finder";
import { between } from "../../play/between";
import type { Floor } from "../../play/floor";
import type { Unit } from "../../shops/unit";
import type { Run } from "../../traffic/brigade";
import type { Walker } from "../../traffic/walker";
import pins from "./rules-hoses.json";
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
/** The same, and the flame exactly there. */
function flameAt(u: Unit, a: number, b: number): Flame {
  const f = lights(u, a, b);
  const [x, y] = p.at(u, a, b);
  return Object.assign(f, { x, y });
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
const gridOf = (u: Unit) => {
  const grid = p.rooms.get(u.key)?.room.grid;
  if (!grid) throw new Error("No grid");
  return grid;
};
const street = (x: number, y: number, h: House) => p.where({ x, y, indoors: null } as never, h);

// --- All of it ---

/** Whenever something changes for one of them: when, who, where they are and what they do. */
function story(run: Run, all: string[], what: "works" | "back", seconds: number) {
  const last: string[] = [];
  p[what](run, seconds, (after) => {
    for (const [k, t] of inside().teams.entries()) {
      const does = t.home ? "home" : t.sprays ? "sprays" : "goes";
      const now = `${does} ${called(t.target) ?? "nowhere"}, ${t.line.length} bends`;
      const place = t.floor ? p.nameOf(t.floor.unit) : "street";
      if (last[k] === now + place) continue;
      last[k] = now + place;
      all.push(
        `${what} ${after.toFixed(1)} ${k}: ${p.where(t.w, run.b && (run.blaze.house as House))} ${now}`,
      );
    }
    return what === "works" && p.spread.all.length === 0;
  });
}
test("three jobs from the first step to the last: round a wall, up the stairs, and far to the back", () => {
  const told: Record<string, string[]> = {};
  for (const [name, all] of [
    [
      "round a wall",
      [
        ["A", 4.8, 1],
        ["A", 1, 7],
      ],
    ],
    [
      "up the stairs",
      [
        ["M1", 3, 3],
        ["M0", 15, 11],
      ],
    ],
    ["to the back", [["C", 5, 13]]],
  ] as const) {
    p = paperHoses();
    ({ units } = p);
    p.dice(0);
    for (const [u, a, b] of all) lights(units[u], a, b);
    const run = engine(units[all[0][0]]);
    const lines: string[] = [];
    told[name] = lines;
    story(run, lines, "works", 60);
    expect(p.burning()).toEqual([]);
    story(run, lines, "back", 60);
    expect(inside().teams).toEqual([]);
    expect(run.crew?.every((w) => !w.indoors && !w.duty && !w.hired)).toBe(true);
  }
  expect(told).toEqual(pins);
});

// --- Who can work ---

describe("whoever got out of the engine", () => {
  test("is on duty from the first moment, and takes a hose from their own side of it", () => {
    lights(units.A, 5, 1);
    const run = engine(units.A);
    expect(p.hoses.works(run)).toBe(true);
    expect(inside().teams).toHaveLength(2);
    expect(run.crew?.map((w) => [w.duty, w.hired])).toEqual([
      [true, true],
      [true, true],
    ]);
    // A fifth of its length behind the middle, and at its side.
    const reels = inside().teams.map(
      ({ line: [o] }) => o && street(o.x, o.y, run.blaze.house as House),
    );
    expect(reels).toEqual(["street 4.3,-9.3", "street 4.3,-6.7"]);
    expect(inside().teams.map(({ line }) => line[0]?.floor)).toEqual([null, null]);
    // The same hoses the next time.
    const [first] = inside().teams;
    p.tick();
    p.hoses.works(run);
    expect(inside().teams).toHaveLength(2);
    expect(team(0)).toBe(first);
  });

  test("right behind it takes the one on the right side", () => {
    lights(units.A, 5, 1);
    const run = engine(units.A, 1);
    Object.assign(run.crew?.[0] ?? {}, { x: run.b.x, y: run.b.y });
    p.hoses.works(run);
    const [o] = team(0).line;
    expect(o && street(o.x, o.y, units.A.house)).toBe("street 4.3,-6.7");
  });

  test("of two engines each goes to the fire of their own", () => {
    lights(units.A, 5, 1);
    lights(units.M0, 10, 3);
    const [row, mall] = [engine(units.A), engine(units.M0)];
    p.hoses.works(row);
    p.hoses.works(mall);
    expect(inside().teams.map((t) => called(t.target))).toEqual([
      ...["A 2_0", "A 2_0", "M0 4_1", "M0 4_1"],
    ]);
    expect(inside().teams.map((t) => t.run === row)).toEqual([true, true, false, false]);
  });

  test("nobody got out: then nobody can do anything", () => {
    lights(units.A, 5, 1);
    expect(p.hoses.works({ ...engine(units.A), crew: null })).toBe(false);
    expect(p.hoses.works({ ...engine(units.A), crew: [] })).toBe(false);
  });

  test("goes on after a blow, and not while they fly, lie or are dazed", () => {
    lights(units.A, 5, 1);
    const run = engine(units.A, 1);
    const [w] = run.crew as [Walker];
    p.hoses.works(run);
    const goes = (state: string, more: object = {}) => {
      const { x } = w;
      Object.assign(w, { state, foe: "somebody", dazed: 0, ...more });
      p.tick();
      expect(p.hoses.works(run)).toBe(true);
      return [w.x !== x, w.state, w.foe];
    };
    for (const state of ["back", "walk", "stand"]) {
      expect(goes(state), state).toEqual([true, "work", null]);
      expect(goes(state, { dazed: 1 }), state).toEqual([false, state, "somebody"]);
    }
    for (const state of ["fly", "lie", "flee"]) {
      expect(goes(state), state).toEqual([false, state, "somebody"]);
    }
  });

  test("is out of it once they are hurt or gone. Nobody left: another engine has to come", () => {
    lights(units.A, 5, 1);
    const run = engine(units.A);
    const [one, two] = run.crew as [Walker, Walker];
    // Nothing goes out, however long they are at it.
    vi.spyOn(p.spread, "soak").mockImplementation(() => {});
    p.works(run, 4);
    expect([team(0).sprays, team(1).sprays]).toEqual([true, true]);
    Object.assign(one, { hurt: true });
    expect(p.hoses.works(run)).toBe(true);
    expect([one.duty, one.hired, two.duty]).toEqual([false, false, true]);
    expect([team(0).sprays, team(1).sprays]).toEqual([false, true]);
    p.people.walkers.splice(p.people.walkers.indexOf(two), 1);
    expect(p.hoses.works(run)).toBe(false);
    expect(team(1).sprays).toBe(false);
  });
});

// --- Which flame ---

describe("a firefighter picks", () => {
  /** One of them in the big hall, with flames so many metres to their right and their left. */
  const between2 = (right: number, left: number) => {
    const run = engine(units.H, 1);
    const flames = [lights(units.H, 15 + right, 15), lights(units.H, 15 - left, 15)];
    Object.assign(flames[0] ?? {}, {
      x: p.at(units.H, 15 + right, 15)[0],
      y: p.at(units.H, 15 + right, 15)[1],
    });
    Object.assign(flames[1] ?? {}, {
      x: p.at(units.H, 15 - left, 15)[0],
      y: p.at(units.H, 15 - left, 15)[1],
    });
    run.blaze = p.spread.blazes[0] as never;
    p.hoses.works(run);
    put(0, units.H, 15, 15);
    Object.assign(team(0), { target: null, picked: 0 });
    return { run, right: flames[0] as Flame, left: flames[1] as Flame };
  };
  test("the closest flame", () => {
    const { run, right, left } = between2(8, 9);
    p.tick();
    p.hoses.works(run);
    expect(team(0).target).toBe(right);
    p = paperHoses();
    ({ units } = p);
    const other = between2(9, 8);
    p.tick();
    p.hoses.works(other.run);
    expect(team(0).target).toBe(other.left);
    expect(left).not.toBe(other.left);
  });

  test("and thinks again after 1.2 seconds, but does not turn round for less than four metres", () => {
    const { run, right, left } = between2(8, 9);
    p.tick();
    p.hoses.works(run);
    const stands = (off: number, seconds: number) => {
      // They stand still, and the other flame comes closer.
      Object.assign(team(0).w, {
        x: p.at(units.H, 15 - off, 15)[0],
        y: p.at(units.H, 15 - off, 15)[1],
      });
      p.flow.now += seconds;
      p.hoses.works(run);
      return team(0).target;
    };
    // 8 and 9 metres. At 1.4 to the left it is 9.4 and 7.6, at 2.6 it is 10.6 and 6.4.
    expect(stands(1.4, 1.3)).toBe(right);
    expect(stands(2.6, 1)).toBe(right);
    expect(stands(2.6, 0.3)).toBe(left);
  });

  test("another one than their colleague, as long as there is another one", () => {
    const { H } = units;
    const run = engine(H);
    for (const [a, b] of [
      [16, 5],
      [16, 20],
    ] as const) {
      lights(H, a, b);
    }
    run.blaze = p.spread.blazes[0] as never;
    p.hoses.works(run);
    expect(inside().teams.map((t) => called(t.target))).toEqual(["H 8_2", "H 8_9"]);
    // The first one is hurt. Then its flame is free, for who looks again.
    Object.assign(team(0).w, { hurt: true });
    p.flow.now += 1.3;
    p.hoses.works(run);
    expect(called(team(1).target)).toBe("H 8_2");
  });

  test("the same one when only one is left", () => {
    lights(units.H, 16, 5);
    const run = engine(units.H);
    p.hoses.works(run);
    expect(inside().teams.map((t) => called(t.target))).toEqual(["H 8_2", "H 8_2"]);
  });

  test("on their own floor first: another one is worth 22 metres, and 22 more for every flight of stairs", () => {
    const { M0, M1, M2 } = units;
    const run = { ...engine(M0, 1) };
    const own = lights(M0, 19, 13);
    const above = lights(M1, 1, 1);
    run.blaze = p.spread.blazes[0] as never;
    p.hoses.works(run);
    const picks = (u: Unit, a: number, b: number) => {
      put(0, u, a, b);
      Object.assign(team(0), { target: null, picked: 0 });
      p.hoses.works(run);
      return team(0).target;
    };
    // Right below the one upstairs: 21.6 metres to the other corner of this floor.
    expect(picks(M0, 1, 1)).toBe(own);
    expect(picks(M1, 19, 13)).toBe(above);
    // From two floors up the one in between is closer.
    expect(picks(M2, 10, 7)).toBe(above);
  });

  /** What one of them picks who stands there. */
  const from = (run: Run, w: { x: number; y: number }, u: Unit | null) => {
    Object.assign(team(0), { floor: u && inside().floorOf(u), target: null, picked: 0 });
    Object.assign(team(0).w, { x: w.x, y: w.y, indoors: team(0).floor });
    p.hoses.works(run);
    return team(0).target;
  };
  test("rather 23 metres away on their own floor than right above their head", () => {
    const { M0, M1 } = units;
    const own = flameAt(M0, 19.7, 13.7);
    flameAt(M1, 0.5, 0.5);
    const run = engine(M0, 1);
    p.hoses.works(run);
    const [x, y] = p.at(M0, 0.5, 0.5);
    expect(from(run, { x, y }, M0)).toBe(own);
  });
  test("in their own shop rather than behind the wall of the one beside it", () => {
    const { A, B } = units;
    const own = flameAt(A, 1, 1);
    flameAt(B, 1, 3);
    const run = engine(A, 1);
    p.hoses.works(run);
    const [x, y] = p.at(A, 9, 3);
    expect(from(run, { x, y }, A)).toBe(own);
  });
  test("from the street a ground floor costs nothing extra, and one upstairs does", () => {
    const { M0, M1 } = units;
    // 6.1 metres, and the stairs. And 30.1 metres on the ground.
    flameAt(M1, 0.2, 0.2);
    const ground = flameAt(M0, 19.9, 13.9);
    const run = engine(M0, 1);
    p.hoses.works(run);
    const [x, y] = p.inHouse(M0.house, -5, -3);
    expect(from(run, { x, y }, null)).toBe(ground);
  });

  test("nothing in another building: then they stand still", () => {
    lights(units.A, 5, 1);
    const run = engine(units.A, 1);
    p.works(run, 1);
    expect(team(0).w.v).toBeGreaterThan(4);
    p.spread.quench(() => true);
    lights(units.M0, 5, 5);
    p.tick();
    p.hoses.works(run);
    expect([team(0).w.v, team(0).target, team(0).sprays]).toEqual([0, null, false]);
    expect(p.hoses.works(run)).toBe(true);
    // The other island has a building with the same number.
    lights(units.F, 9, 9);
    p.flow.now += 2;
    p.hoses.works(run);
    expect(team(0).target).toBeNull();
  });
});

// --- Water ---

describe("the water", () => {
  /** One of them in the big hall before a flame, so many metres away. */
  const facing = (off: number) => {
    const f = lights(units.H, 17, 15);
    const run = engine(units.H, 1);
    p.hoses.works(run);
    const [x, y] = p.at(units.H, 17, 15);
    Object.assign(f, { x, y });
    put(0, units.H, 17 - off, 15);
    const soak = vi.spyOn(p.spread, "soak");
    p.tick();
    p.hoses.works(run);
    return { f, run, soak, w: team(0).w };
  };
  test("comes from 5.2 metres on, a tenth of a second each time, and they stand still and look at it", () => {
    const { f, soak, w } = facing(5.19);
    expect(soak.mock.calls).toEqual([[f, 0.1]]);
    expect([team(0).sprays, w.v]).toEqual([true, 0]);
    // The hall lies at a slant.
    expect([w.dx, w.dy].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0.6, 0.8]);
    p = paperHoses();
    ({ units } = p);
    const far = facing(5.21);
    expect(far.soak).not.toHaveBeenCalled();
    expect([team(0).sprays, far.w.v > 4]).toEqual([false, true]);
  });

  test("not through a wall, and over what is low", () => {
    const { A } = units;
    const f = lights(A, 2.88, 5);
    const run = engine(A, 1);
    p.hoses.works(run);
    put(0, A, 2.88, 2);
    p.tick();
    p.hoses.works(run);
    expect([team(0).sprays, team(0).w.v > 4]).toEqual([false, true]);
    // The wall falls.
    for (const o of p.rooms.get(A.key)?.pieces ?? []) {
      if (o.b0 === 3.92) p.stands.take(o.key, 0, 0);
    }
    put(0, A, 2.88, 2);
    p.hoses.works(run);
    expect([team(0).sprays, team(0).target]).toEqual([true, f]);
  });

  test("keeps them at the same flame, but not when another one is more than four metres closer", () => {
    const { f, run } = facing(5);
    const close = lights(units.H, 11, 15);
    const stands = (a: number) => {
      const [x, y] = p.at(units.H, a, 15);
      Object.assign(close, { x, y });
      p.flow.now += 5;
      p.hoses.works(run);
      return called(team(0).target);
    };
    // They stand at 12, and the first one is at 17. An old bug, issue #618: `pick` asks whether they spray, but by then that is off for
    // this tick. Who repairs it changes the second line.
    expect(stands(10.9)).toBe(called(f));
    expect(stands(11.1)).toBe(called(close));
    Object.assign(team(0), { target: f });
    // Once it is out they go on to the next one at once.
    p.spread.quench((x, y) => x === f.x && y === f.y);
    p.hoses.works(run);
    expect(team(0).target).toBe(close);
  });

  test("does not come sooner because the way through a building is long", () => {
    const { H } = units;
    // A wall from the right side to two metres from the left one, and the flame right behind it.
    const room = p.rooms.get(H.key);
    const wall = { a0: 2, a1: 32, b0: 14.9, b1: 15.1, wall: true, high: 9, key: "a wall" };
    room?.pieces.push(wall as never);
    const grid = gridOf(H);
    grid.fill(grid.col(2), grid.row(14.9), grid.cols, grid.row(15.1) + 1, 1);
    lights(H, 29, 17);
    const run = engine(H, 1);
    p.hoses.works(run);
    put(0, H, 29, 12);
    const seconds = p.works(run, 30, () => team(0).sprays);
    expect(seconds).toBeGreaterThan(10);
    expect(between(team(0).w, team(0).target as Flame)).toBeLessThan(5.2);
  });

  test("a closer flame does not make them wait again: they stood still all the same", () => {
    const { A } = units;
    lights(A, 8.6, 7);
    const run = engine(A, 1);
    p.hoses.works(run);
    put(0, A, 2.88, 2);
    gridOf(A).cells.fill(1);
    p.works(run, 1.3);
    const close = lights(A, 2.88, 5);
    expect(p.works(run, 5, () => team(0).sprays)).toBeLessThan(1.5);
    expect(team(0).target).toBe(close);
  });

  test("comes through everything once they stood still for two and a half seconds", () => {
    const { A } = units;
    lights(A, 2.88, 5);
    const run = engine(A, 1);
    p.hoses.works(run);
    put(0, A, 2.88, 2);
    // No room to walk anywhere.
    gridOf(A).cells.fill(1);
    const seconds = p.works(run, 5, () => team(0).sprays);
    expect(seconds).toBeGreaterThan(2.45);
    expect(seconds).toBeLessThan(2.75);
  });

  test("who waited for a flame that is out now does not count as stuck for the next one", () => {
    const { A } = units;
    const first = lights(A, 2.88, 5);
    const run = engine(A, 1);
    p.hoses.works(run);
    put(0, A, 2.88, 2);
    gridOf(A).cells.fill(1);
    p.works(run, 2);
    lights(A, 1, 7);
    p.spread.quench((x, y) => x === first.x && y === first.y);
    expect(p.works(run, 5, () => team(0).sprays)).toBeGreaterThan(2.5);
  });
});
