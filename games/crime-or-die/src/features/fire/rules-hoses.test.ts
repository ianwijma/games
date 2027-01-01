/**
 * Firefighters with a hose, rule by rule, in buildings of paper (`testhoses.ts`): who they pick, which door and which stairs they take, when
 * the water comes, and how they get back. The fire stands still in here, but for what they put out. In a real city: `inside.test.ts`.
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
import { stairs } from "./testfire";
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
/** Nobody can stand between these two rows of half metres. */
const blocks = (u: Unit, from: number, to: number) => {
  const grid = gridOf(u);
  grid.fill(0, grid.row(from), grid.cols, grid.row(to), 1);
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

// --- The way ---

describe("on the way in", () => {
  test("they run at 4.7 metres a second, and walk back at 3.6", () => {
    lights(units.C, 5, 13);
    const run = engine(units.C, 1);
    p.works(run, 1);
    const { w } = team(0);
    expect(w.v).toBeCloseTo(4.7, 6);
    expect(w.steps).toBeCloseTo(4.7, 6);
    expect(Math.hypot(w.dx, w.dy)).toBeCloseTo(1, 6);
    p.tick();
    p.hoses.back(run);
    expect(w.v).toBeCloseTo(3.6, 6);
  });

  test("0.9 metres from the spot before a door they are through, a metre behind it, with the hose", () => {
    const { C } = units;
    lights(C, 5, 13);
    const run = engine(C, 1);
    p.hoses.works(run);
    const t = team(0);
    const at = (a: number, b: number) => {
      const [x, y] = p.inHouse(C.house, a, b);
      Object.assign(t.w, { x, y });
      p.tick();
      p.hoses.works(run);
      return p.where(t.w, C.house);
    };
    // The door is in the middle of its front, and that spot 1.1 metres before it.
    expect(at(24.8, -2.02)).toBe("street 24.8,-1.6");
    expect(t.line).toHaveLength(1);
    expect(at(24.8, -1.98)).toBe("C 4.8,1");
    expect(t.w.indoors).toBe(t.floor);
    expect(t.line.map((o) => [street(o.x, o.y, C.house), o.floor?.unit.key ?? null])).toEqual([
      ["street 4.3,-9.3", null],
      ["street 24.8,-1.1", null],
      ["street 24.8,1", C.key],
    ]);
  });

  test("the best door is the closest one for the way there and on, and round a corner costs 14 metres", () => {
    const { H } = units;
    /** One door in the front, so many metres to the right of them, and one in the left side. */
    const takes = (a: number) => {
      p = paperHoses();
      ({ units } = p);
      doors(units.H, [a, 0, 0, -1], [0, 3, -1, 0]);
      lights(units.H, 3, 9);
      const run = engine(units.H, 1);
      const [x, y] = p.inHouse(units.H.house, 5, -4);
      Object.assign(run.crew?.[0] ?? {}, { x, y });
      p.works(run, 20, () => team(0).floor !== null);
      const [, last] = team(0).line.slice(-2);
      return last && street(last.x, last.y, H.house);
    };
    // Through the side it is 15.6 metres and those 14. Through the front 19.6, 28.5 and 30.3.
    expect(takes(12)).toBe("street 12,1");
    expect(takes(17)).toBe("street 17,1");
    expect(takes(18)).toBe("street 1,3");
  });

  test("a door from which nobody gets there does not count", () => {
    const { H } = units;
    doors(H, [16, 0, 0, -1], [16, 30, 0, 1]);
    blocks(H, 14, 16);
    lights(H, 16, 25);
    const run = engine(H, 1);
    // Round the left side of the building, 2.4 metres from its walls.
    expect(corners(run, H)).toEqual([
      ...["0.1: to street -2.4,-2.4", "2.6: to street -2.4,32.4", "10.1: to street 16,31.1"],
      "13.9: H 16,29",
    ]);
  });
  /** Where they are each time they look for another corner, and where they get in. */
  function corners(run: Run, { house }: Unit) {
    const all: string[] = [];
    let last: unknown = null;
    p.works(run, 60, (after) => {
      const { floor, via, w } = team(0);
      const now = via && street(via.x, via.y, house);
      if (floor) all.push(`${after.toFixed(1)}: ${p.where(w, house)}`);
      else if (now && now !== last) all.push(`${after.toFixed(1)}: to ${now}`);
      last = now;
      return floor !== null;
    });
    return all;
  }

  test("the other way round when that is shorter", () => {
    const { H } = units;
    doors(H, [16, 0, 0, -1], [30, 30, 0, 1]);
    blocks(H, 14, 16);
    lights(H, 28, 25);
    const run = engine(H, 1);
    const [x, y] = p.inHouse(H.house, 30, -5);
    Object.assign(run.crew?.[0] ?? {}, { x, y });
    expect(corners(run, H)).toEqual([
      ...["0.1: to street 34.4,-2.4", "0.6: to street 34.4,32.4", "7.6: to street 30,31.1"],
      "8.5: H 30,29",
    ]);
  });

  // An old bug, issue #617: who repairs it changes the number at the end.
  test("the hose does not go round a building: it is pulled straight at once", () => {
    const { H } = units;
    doors(H, [16, 0, 0, -1], [16, 30, 0, 1]);
    blocks(H, 14, 16);
    lights(H, 16, 25);
    const run = engine(H, 1);
    let most = 0;
    p.works(run, 60, () => {
      if (!team(0).floor) most = Math.max(most, team(0).line.length);
      return team(0).floor !== null;
    });
    expect(most).toBe(1);
  });

  test("from a room that does not lead there they go out again, and in by the other door", () => {
    const { H } = units;
    doors(H, [16, 0, 0, -1], [16, 30, 0, 1]);
    blocks(H, 14, 16);
    lights(H, 16, 19);
    const run = engine(H, 1);
    p.hoses.works(run);
    put(0, H, 16, 5);
    const places: string[] = [];
    p.works(run, 60, () => {
      const now = team(0).floor ? "inside" : "street";
      if (places.at(-1) !== now) places.push(now);
      return team(0).sprays;
    });
    // From the back door they walk on to it: what was shut from the other side is not from here.
    expect(places).toEqual(["inside", "street", "inside"]);
    expect(p.where(team(0).w, H.house)).toMatch(/^H 1\d(\.\d)?,2[3-5]/);
  });

  test("what a door leads to is known for each floor by itself", () => {
    const { M0, M1 } = units;
    const f = flameAt(M0, 17, 11);
    const [low, high] = [inside().floorOf(M0), inside().floorOf(M1)];
    gridOf(M1).cells.fill(1);
    expect(inside().doorsTo(low, f, true)).toHaveLength(1);
    expect(inside().doorsTo(high, f, true)).toHaveLength(0);
  });

  test("when there is no way at all they spray from where they are", () => {
    const { H } = units;
    blocks(H, 14, 16);
    lights(H, 16, 25);
    const run = engine(H, 1);
    p.hoses.works(run);
    put(0, H, 16, 3);
    p.works(run, 20, () => team(0).sprays);
    expect(p.where(team(0).w, H.house)).toBe("H 16,3");
    expect(team(0).sprays).toBe(true);
  });
  test("when nobody can see it from anywhere they walk up to what is in between, and spray from there", () => {
    const { A } = units;
    const f = lights(A, 2.88, 7);
    // It burns in the middle of something as high as a cupboard.
    const thing = p.rooms.get(A.key)?.pieces.find((o) => p.called(o.key) === "A stuff 2.9,6");
    Object.assign(thing ?? {}, { high: 2 });
    const [x, y] = p.at(A, 2.88, 6);
    Object.assign(f, { x, y });
    const run = engine(A, 1);
    p.hoses.works(run);
    put(0, A, 8, 6);
    const seconds = p.works(run, 20, () => team(0).sprays);
    expect(p.where(team(0).w, A.house)).toBe("A 1.8,4.8");
    expect(seconds).toBeGreaterThan(2.5);
  });

  test("the stairs that are closest, of those that lead there, and none that go past it", () => {
    const { M0, M1, M2 } = units;
    const goes = (from: Unit, a: number, b: number, to: Unit, x: number, y: number) => {
      p = paperHoses();
      ({ units } = p);
      const own = (u: Unit) => Object.values(units).find((o) => o.key === u.key) as Unit;
      // Another flight to the first floor, in the far corner. And down from the top.
      p.rooms.get(M0.key)?.room.halls?.lifts.push(stairs(1, { a: 3, b: 12 }, { a: 9, b: 11 }));
      p.rooms
        .get(M2.key)
        ?.room.halls?.lifts.push(
          ...[
            stairs(1, { a: 15, b: 3 }, { a: 11, b: 5 }),
            stairs(0, { a: 3, b: 3 }, { a: 15, b: 11 }),
          ],
        );
      lights(own(to), x, y);
      const run = engine(own(from), 1);
      p.hoses.works(run);
      put(0, own(from), a, b);
      p.works(run, 40, () => team(0).sprays);
      // Every flight of stairs leaves two bends in the hose.
      return team(0).line.flatMap((o) =>
        o.floor ? [p.where({ ...o, indoors: o.floor } as never, M0.house)] : [],
      );
    };
    expect(goes(M0, 5, 7, M1, 19, 11)).toEqual(["M0 5,5", "M1 13,3"]);
    expect(goes(M0, 5, 10, M1, 19, 11)).toEqual(["M0 3,12", "M1 9,11"]);
    // The ones to the top floor are right here, but it burns below that. On the way there is a bend round the first stairs.
    expect(goes(M0, 16, 4, M1, 19, 11)).toEqual(["M0 8.5,5.3", "M0 5,5", "M1 13,3"]);
    expect(goes(M0, 16, 4, M2, 17, 11)).toEqual(["M0 17,3", "M2 3,11"]);
    expect(goes(M2, 14, 5, M0, 19, 11)).toEqual(["M2 15,3", "M1 11,5", "M1 13,3", "M0 5,5"]);
    expect(goes(M2, 5, 5, M0, 19, 11)).toEqual(["M2 3,3", "M0 15,11"]);
    // In the middle there are stairs both ways, and each time the wrong ones are closer.
    expect(goes(M1, 13, 4, M2, 17, 5)).toEqual(["M1 7,9", "M2 15,9"]);
    expect(goes(M1, 7, 8, M0, 8, 11)).toEqual(["M1 13,3", "M0 5,5"]);
    expect(goes(M2, 4, 3, M1, 19, 11)).toEqual(["M2 15,3", "M1 11,5"]);
  });

  test("the door is the one that is closest to the stairs, and not to the flame upstairs", () => {
    const { M0 } = units;
    const enters = (change: () => void = () => {}) => {
      p = paperHoses();
      ({ units } = p);
      doors(units.M0, [4, 0, 0, -1], [17, 0, 0, -1]);
      change();
      lights(units.M1, 19, 3);
      const run = engine(units.M0, 1);
      const [x, y] = p.inHouse(M0.house, 11, -4);
      Object.assign(run.crew?.[0] ?? {}, { x, y });
      p.works(run, 20, () => team(0).floor !== null);
      // Which door that was: how far along the front.
      return Number(p.where(team(0).w, M0.house).split(/[ ,]/)[1]);
    };
    // The stairs up are at 5,5.
    expect(enters()).toBe(4);
    // Behind that door somebody only sees them, and does not get there.
    const shuts = () => {
      const grid = gridOf(units.M0);
      grid.fill(0, grid.row(2), grid.col(9), grid.row(3), 1);
      grid.fill(grid.col(8.5), 0, grid.col(9), grid.row(3), 1);
    };
    expect(enters(shuts)).toBe(17);
    // No stairs at all: then the closest door.
    const halls = () => p.rooms.get(M0.key)?.room.halls;
    expect(enters(() => halls()?.lifts.splice(0))).toBe(17);
  });

  test("they look where they go, on the street and inside, and go on looking there when they stand still", () => {
    const { A } = units;
    lights(A, 1, 7);
    const run = engine(A, 1);
    p.hoses.works(run);
    const { w } = team(0);
    let [x, y] = [w.x, w.y];
    let [street_, indoors] = [0, 0];
    p.works(run, 20, () => {
      const [ex, ey] = [w.x - x, w.y - y];
      const far = Math.hypot(ex, ey);
      // Not the step through the door, nor one round a corner.
      if (far > 0.46 && far < 0.48) {
        expect(w.dx).toBeCloseTo(ex / far, 5);
        expect(w.dy).toBeCloseTo(ey / far, 5);
        if (w.indoors) indoors++;
        else street_++;
      }
      [x, y] = [w.x, w.y];
      return team(0).sprays;
    });
    expect([street_ > 5, indoors > 3]).toEqual([true, true]);
    // Nowhere to go: they do not lose where they looked.
    p = paperHoses();
    ({ units } = p);
    lights(units.C, 5, 13);
    const other = engine(units.C, 1);
    p.works(other, 1);
    const { w: still } = team(0);
    const looked = [still.dx, still.dy];
    p.town.wayRound = (o) => ({ x: o.x, y: o.y });
    p.tick();
    p.hoses.works(other);
    expect([still.dx, still.dy]).toEqual(looked);
  });

  test("out of one shop and into the one beside it", () => {
    const { A, B } = units;
    lights(B, 5, 5);
    const run = engine(A, 1);
    p.hoses.works(run);
    put(0, A, 5, 2);
    const way: string[] = [];
    p.works(run, 20, () => {
      const now = p.nameOf(team(0).floor?.unit ?? { key: "" });
      if (way.at(-1) !== now) way.push(now);
      return team(0).sprays;
    });
    expect(way).toEqual(["A", "?", "B"]);
  });

  test("round a car that stands in between, and never through one", () => {
    const { C } = units;
    lights(C, 5, 13);
    const run = engine(C, 1);
    const car = p.car(C.house, 17, -5, 1.3);
    let least = Number.POSITIVE_INFINITY;
    const seconds = p.works(run, 20, () => {
      least = Math.min(least, between(team(0).w, car));
      return team(0).floor !== null;
    });
    expect(seconds).toBeLessThan(7);
    expect(least).toBeGreaterThan(car.wide / 2);
  });

  test("out of a wall, a parked car and a loose one that they were pushed into", () => {
    /** How far they come in one tick out of something that stands right on top of them. A step alone is 0.47 metres. */
    const comes = (puts: (x: number, y: number) => void) => {
      p = paperHoses();
      ({ units } = p);
      lights(units.C, 5, 13);
      const run = engine(units.C, 1);
      p.hoses.works(run);
      const { w } = team(0);
      const [x, y] = [w.x, w.y];
      puts(x, y);
      p.tick();
      p.hoses.works(run);
      return Math.hypot(w.x - x, w.y - y);
    };
    expect(comes(() => {})).toBeCloseTo(0.47, 6);
    const wall = comes((x, y) => {
      p.near.wallsAt = () => [{ x, y, dir: 0, long: 2, wide: 2 }];
    });
    const parked = comes((x, y) => {
      const own = { key: "car:1", what: "car", x, y, dx: 1, dy: 0, h: 0, name: "merrow" };
      p.near.kerbs.push(own as never);
    });
    const loose = comes((x, y) => {
      Object.assign(p.car(units.C.house, 0, 0), { x, y });
    });
    for (const far of [wall, parked, loose]) expect(far).toBeGreaterThan(1);
  });

  test("what a door leads to is known for that one spot: another one on the same line of the map has its own", () => {
    const { H } = units;
    doors(H, [16, 0, 0, -1]);
    blocks(H, 10, 12);
    // The hall lies at a slant. Of the first two the `x` is the same, of the others the `y`. Of each pair the second is behind the wall.
    const spots = [
      [5, 5],
      [21, 17],
      [17, 5],
      [5, 21],
    ] as const;
    const all = spots.map(([a, b]) => flameAt(H, a, b));
    const [one, two, three, four] = all.map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) }));
    expect([one?.x, three?.y]).toEqual([two?.x, four?.y]);
    const floor = inside().floorOf(H);
    expect(all.map((f) => inside().doorsTo(floor, f, true).length)).toEqual([1, 0, 1, 0]);
  });

  test("a building with the same number on another island has floors of its own", () => {
    const { M0, F } = units;
    const other = { ...F, key: M0.key.replace("mall:0:", "mall:1:") };
    const [here, there] = [inside().floorOf(M0), inside().floorOf(other)];
    expect([here.unit, there.unit]).toEqual([M0, other]);
    expect(here.id).not.toBe(there.id);
  });
});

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
