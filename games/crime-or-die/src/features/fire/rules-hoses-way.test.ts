/** The way of firefighters into a building: its doors, its stairs and what is in between. See `rules-hoses.test.ts`. */
import { beforeEach, describe, expect, test } from "vitest";
import type { House } from "../../map/finder";
import { between } from "../../play/between";
import type { Floor } from "../../play/floor";
import type { Unit } from "../../shops/unit";
import type { Run } from "../../traffic/brigade";
import type { Walker } from "../../traffic/walker";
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
