/**
 * An officer in a shop or a station, one look at a time: after who they see in there, looking for who they do not, and out again. The place is
 * made up, with what `Premises` says of it: how a real one answers is in `floor.ts` and `stationfloor.ts`, and `raid.test.ts` of the police plays both.
 */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { Walker } from "../traffic/walker";
import { shooterFor } from "./army";
import type { Hero } from "./guest";
import { ARM, WAR } from "./law";
import type { Officer } from "./officer";
import { Patrol } from "./patrol";
import { TICK } from "./patroltick";
import type { File } from "./policefile";
import type { Premises, Spot } from "./premises";
import { type Player, policeLooks } from "./testlooks";
import { PLAIN, testSpot } from "./testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const start = policeLooks(city, HERE);
const SHOP = 5_000_000;
/** A sprint, who is out of breath, and who walks out again: in there a fifth slower than on the street. */
const [SPRINT, TIRED, JOG] = [7.6 * 0.8, 5.3 * 0.8, 4.2];
const on = (x: number, y = 0): { x: number; y: number } => ({ x: HERE.x + x, y: HERE.y + y });
const DOOR = { ...on(-20), in: on(-19), out: on(-21) };
/** Straight on to where they want to be. */
const straight = (_from: Spot, to: Spot): Spot[] => [to];

/** An officer in there, so many metres from the spot, after who plays on that spot. */
function inside(
  x: number,
  {
    heat = 1,
    is = {} as Partial<Player>,
    body = {} as Partial<Hero>,
    file = {} as Partial<File>,
    place = {} as Partial<Premises>,
    kind = "officer",
    officer = {} as Partial<Officer>,
  } = {},
) {
  const own = start();
  vi.mocked(Patrol.prototype.tick).mockRestore();
  vi.spyOn(own.police, "clear").mockReturnValue(true);
  const way = vi.fn(straight);
  const floor = own.shop(SHOP, { way, door: () => DOOR, ...place });
  const w = own.someone(x, 0, {}, kind as "officer");
  const unit = own.unit(w);
  const [o] = unit.officers as [Officer, ...Officer[]];
  const who = own.player(0, 0, { shop: SHOP, away: true, ...is }, body);
  own.police.accuse(who, heat);
  const about = Object.assign(own.police.fileOf(who), { inside: floor, ...file });
  own.town.now += 50;
  unit.chase(about);
  Object.assign(o, { floor, ...officer });
  w.indoors = floor;
  const look = (times = 1) => {
    for (let k = 0; k < times; k++) {
      own.town.now += TICK;
      unit.tick();
    }
  };
  /** Metres to the left in one look. */
  const goes = () => {
    const before = w.x;
    look();
    return before - w.x;
  };
  return {
    ...own,
    floor,
    way: (place.way as typeof way | undefined) ?? way,
    w,
    unit,
    o,
    who,
    file: about,
    look,
    goes,
  };
}

describe("who sees them in there", () => {
  test("runs to them, a fifth slower than outside, and out of breath slower still", () => {
    const own = inside(9);
    expect(own.goes()).toBeCloseTo(SPRINT * TICK, 6);
    expect([own.w.dx, own.w.v, own.w.steps]).toEqual([
      ...[-1, expect.closeTo(SPRINT, 6), expect.closeTo(SPRINT * TICK, 6)],
    ]);
    expect(own.o.puff).toBeCloseTo(3.2 - TICK, 9);
    const tired = inside(9, { officer: { tired: true, puff: 1 } });
    expect(tired.goes()).toBeCloseTo(TIRED * TICK, 6);
    expect(tired.o.puff).toBeCloseTo(0.9, 9);
    const last = inside(9, { officer: { puff: 0.05 } });
    last.look();
    expect(last.o.tired).toBe(true);
    const more = inside(9, { officer: { puff: 0.15 } });
    more.look();
    expect(more.o.tired).toBe(false);
  });
  test("until they can hold on to them, or from heat 3 on until six metres, where nothing is in between", () => {
    const stands = (x: number, heat = 1, clear = true, kind = "officer") => {
      const own = inside(x, { heat, kind, place: { clear: () => clear } });
      vi.spyOn(own.police, "targetFor").mockReturnValue(null);
      own.o.puff = 1;
      const still = own.goes() === 0;
      if (still) {
        expect([own.w.v, own.w.dx]).toEqual([0, -1]);
        expect(own.o.puff).toBeCloseTo(1 + 0.45 * TICK, 9);
      }
      return still;
    };
    expect([stands(ARM * 0.68 - 0.01), stands(ARM * 0.68 + 0.01)]).toEqual([true, false]);
    expect(stands(0.5, 1, false)).toBe(false);
    const { keeps } = shooterFor("officer");
    expect([stands(keeps - 0.1, WAR), stands(keeps + 0.1, WAR)]).toEqual([true, false]);
    // A rifle stays further away on the street, but not between four walls.
    expect([stands(5.9, WAR, true, "soldier"), stands(6.1, WAR, true, "soldier")]).toEqual([
      ...[true, false],
    ]);
  });
  test("forgets where they were looking before", () => {
    const own = inside(3, {
      officer: { looked: 2, leaves: true, to: on(5), waits: 1, wrong: true },
    });
    own.look();
    expect(own.o).toMatchObject({ looked: 0, leaves: false, to: null, waits: 0, wrong: false });
  });
  test("on the wrong stairs they go up again, unless they are close to them by now", () => {
    /** They are at the end of a way that does not lead to who they see. */
    const wrong = (x: number, path: Spot[] = []) => {
      const own = inside(x, { officer: { end: { ...on(0), h: 0 }, path } });
      own.look();
      return own.o.wrong;
    };
    expect([wrong(4.1), wrong(3.9), wrong(9, [on(0)])]).toEqual([true, false, false]);
    const crosses = (x: number) => {
      const own = inside(x, { officer: { wrong: true } });
      own.look();
      return [own.w.dx, own.o.leaves, own.o.wrong];
    };
    expect([crosses(4.1), crosses(3.9)]).toEqual([
      [-1, true, true],
      [-1, false, false],
    ]);
  });
});

describe("who does not see them any more", () => {
  const lost = (x: number, more: Parameters<typeof inside>[1] = {}) =>
    inside(x, { ...more, file: { seen: false, hidden: 1, ...more.file } });

  test("goes to where they saw them last, if that is in there, and else somewhere by the dice", () => {
    const own = lost(9, { file: { last: { ...on(2), h: 0.5, vx: 0, vy: 0 } } });
    const dice = vi.spyOn(own.police, "dice");
    expect(own.goes()).toBeCloseTo(SPRINT * TICK, 6);
    expect(own.o.to).toEqual({ ...on(2), h: 0.5 });
    expect(dice).not.toHaveBeenCalled();
    const corner = vi.fn(() => on(5));
    const holds = ({ x }: Spot) => x > HERE.x + 3;
    const other = lost(9, { place: { corner, holds } });
    vi.spyOn(other.police, "dice").mockReturnValue(0.42);
    other.look();
    expect([other.o.to, corner.mock.calls]).toEqual([on(5), [[0.42]]]);
    other.look(2);
    expect(corner).toHaveBeenCalledTimes(1);
    const second = lost(9, { place: { corner }, officer: { looked: 1 } });
    second.look();
    expect(second.o.to).toEqual(on(5));
  });
  test("looks all round there for nearly a second, and then at the next spot", () => {
    const corner = vi.fn(() => on(5));
    const own = lost(0.2, { place: { corner } });
    Object.assign(own.o, { to: on(0.2), end: { ...on(0.2), h: 0 } });
    own.look();
    expect([own.o.waits, own.o.looked]).toEqual([0.9, 0]);
    Object.assign(own.w, { dx: 1, dy: 0 });
    own.look();
    expect([own.w.v, Math.atan2(own.w.dy, own.w.dx)]).toEqual([0, expect.closeTo(0.45, 9)]);
    own.look(7);
    expect([own.o.looked, own.o.to]).toEqual([0, on(0.2)]);
    own.look(2);
    expect([own.o.looked, corner.mock.calls.length]).toEqual([1, expect.any(Number)]);
    own.look();
    expect(own.o.to).toEqual(on(5));
  });
  test("after as many spots as there are in there, tells the others that there is nobody", () => {
    const gives = (looked: number) => {
      const own = lost(3, { officer: { looked, waits: 0.05, to: on(3) } });
      own.look();
      return [own.o.looked, own.file.inside === null];
    };
    expect([gives(1), gives(2)]).toEqual([
      [2, false],
      [3, true],
    ]);
  });
  test("goes out when that one is somewhere else, when the others looked, or when they were on their way out", () => {
    const out = (more: Parameters<typeof inside>[1]) => {
      const own = lost(9, more);
      const went = own.goes();
      expect([own.o.leaves, own.w.dx]).toEqual([true, -1]);
      return went / TICK;
    };
    expect(out({ file: { inside: null } })).toBeCloseTo(SPRINT, 6);
    expect(out({ officer: { leaves: true } })).toBeCloseTo(SPRINT, 6);
    expect(out({ file: { heat: 0 } })).toBeCloseTo(JOG, 6);
    for (const is of [{ shop: 0, away: false }, { gone: true }, { helpless: true }]) {
      const own = inside(9, { is, file: { inside: null } });
      own.look();
      expect(own.o.leaves).toBe(true);
    }
    // While they look nobody is out of breath for long.
    const own = lost(9, { file: { inside: null }, officer: { puff: 1 } });
    own.look();
    expect(own.o.puff).toBeCloseTo(1 + 0.45 * TICK, 9);
  });
  test("goes to the door that is closest to where they are by now", () => {
    const other = { ...on(30), in: on(29), out: on(31) };
    const door = vi.fn(({ x }: Spot) => (x < HERE.x + 5 ? DOOR : other));
    const own = lost(9, { file: { inside: null }, place: { door } });
    own.look();
    expect(own.w.dx).toBe(1);
    own.w.x = HERE.x;
    own.town.now += 1;
    own.look();
    expect(own.w.dx).toBe(-1);
  });
  test("steps out of the door on the street when they are at it, or when there is no way to it", () => {
    const at = (x: number, place: Partial<Premises> = {}, officer: Partial<Officer> = {}) => {
      const own = lost(x, { file: { inside: null }, place, officer });
      own.look();
      const isOut = own.w.indoors === null;
      if (isOut) {
        expect(own.w).toMatchObject({ x: DOOR.out.x, y: DOOR.out.y, low: 0 });
        expect(own.o).toMatchObject({ floor: null, to: null, end: null, leaves: false, looked: 0 });
      }
      return isOut;
    };
    expect([at(-18.31), at(-18.29)]).toEqual([true, false]);
    expect(at(0, { holds: () => false })).toBe(true);
    const end = { ...DOOR.in, h: 0 };
    expect(at(0, { way: () => [] }, { end })).toBe(true);
    expect(at(0, { way: () => [] })).toBe(false);
  });
});

/** In each of these one of them has something that the other one has not: once the first of them, and once the second. */
describe("two of them in there, and only one is", () => {
  /** What both of them come to, when `one` is so and the other one is not. The door is on the other side of them than who they are after. */
  const both = (one: Partial<Officer>, more: Parameters<typeof inside>[1] = {}) => {
    const away = { ...on(30), in: on(29), out: on(31) };
    return [0, 1].map((k) => {
      const own = inside(9, { ...more, place: { door: () => away, corner: () => on(40) } });
      const second = own.someone(9, 1);
      own.unit.enlist(second.look, Object.assign(second, { duty: true, indoors: own.floor }));
      for (const [n, o] of own.unit.officers.entries()) {
        Object.assign(o, { floor: own.floor, ...(n === k ? one : {}) });
      }
      own.look();
      const all = own.unit.officers.map(({ w, tired, wrong, leaves }) => {
        return { v: w?.v, way: Math.sign(w?.dx ?? 0), tired, wrong, leaves };
      });
      return k === 0 ? all : all.reverse();
    });
  };
  const fast = expect.closeTo(SPRINT, 6);
  const runs = { v: fast, way: -1, tired: false, wrong: false, leaves: false };
  const twice = (one: object, other: object) => [
    [one, other],
    [one, other],
  ];
  const LOST = { file: { seen: false, hidden: 1 } };

  test("out of breath: the other one still sprints", () => {
    const slow = { ...runs, v: expect.closeTo(TIRED, 6), tired: true };
    expect(both({ tired: true, puff: 1 })).toEqual(twice(slow, runs));
    expect(both({ puff: 0.05 })).toEqual(twice({ ...slow, v: fast }, runs));
  });
  test("on the wrong side of a station: the other one still tries their own", () => {
    const back = { ...runs, way: 1, wrong: true, leaves: true };
    expect(both({ wrong: true })).toEqual(twice(back, runs));
    // And in the look in which one of them finds that out.
    const ends = { ...runs, v: 0, way: 1, wrong: true };
    expect(both({ end: { ...on(0), h: 0 }, path: [] })).toEqual(twice(ends, runs));
  });
  test("on the way out: the other one still looks for who was there", () => {
    const back = { ...runs, way: 1, leaves: true };
    expect(both({ leaves: true }, LOST)).toEqual(twice(back, runs));
  });
  test("at a spot to look round, or past the first of them: the other one still goes where they were last", () => {
    expect(both({ waits: 0.5, to: on(40) }, LOST)).toEqual(twice({ ...runs, v: 0, way: 1 }, runs));
    expect(both({ looked: 1 }, LOST)).toEqual(twice({ ...runs, way: 1 }, runs));
  });
});

describe("the way through it", () => {
  test("they think about it again when that one is somewhere else, but not more than twice in a second", () => {
    const own = inside(25);
    own.look();
    expect(own.way).toHaveBeenCalledTimes(1);
    expect(own.o).toMatchObject({ end: { ...on(0), h: 0 }, thought: own.town.now });
    own.who.hero.x += 0.69;
    own.look(6);
    expect(own.way).toHaveBeenCalledTimes(1);
    own.who.hero.x += 0.02;
    own.look();
    expect(own.way).toHaveBeenCalledTimes(2);
    own.who.hero.x += 2;
    own.look(4);
    expect(own.way).toHaveBeenCalledTimes(2);
    own.look(2);
    expect(own.way).toHaveBeenCalledTimes(3);
  });
  test("also when they are on another floor right below where they were", () => {
    const again = (h: number) => {
      const own = inside(9, { body: { h: 1 } });
      own.look(7);
      const before = own.way.mock.calls.length;
      own.who.hero.h = 1 + h;
      own.look();
      return own.way.mock.calls.length - before;
    };
    expect([again(0.69), again(0.71), again(-0.71)]).toEqual([0, 1, 1]);
  });
  test("they go from corner to corner, more than one in a look", () => {
    const corners = [on(8.9), on(8.9, 0.1), on(8.9, 9)];
    const own = inside(9, { place: { way: vi.fn(() => corners.map((c) => ({ ...c }))) } });
    own.look();
    expect([own.w.x, own.w.y]).toEqual([
      HERE.x + 8.9,
      expect.closeTo(HERE.y + SPRINT * TICK - 0.1, 6),
    ]);
    expect(own.o.path).toHaveLength(1);
    expect([own.w.dx, own.w.dy]).toEqual([expect.closeTo(0, 6), 1]);
    // As the crow flies, and not along the corners.
    expect(own.w.v).toBeCloseTo(Math.hypot(0.1, SPRINT * TICK - 0.1) / TICK, 6);
  });
  test("over stairs a bit at a time, and they feel each of them", () => {
    const felt: number[] = [];
    const lands = vi.fn(({ x }: { x: number }) => {
      felt.push(Math.round((HERE.x + 9 - x) * 1e3) / 1e3);
      return -(HERE.x + 9 - x) / 2;
    });
    const own = inside(9, { place: { lands } as Partial<Premises> });
    expect(own.goes()).toBeCloseTo(SPRINT * TICK, 6);
    expect(felt).toEqual([0.3, 0.6, 0.608]);
    expect(own.w.low).toBeCloseTo(-0.304, 6);
    const flat = inside(9);
    flat.w.low = 0.7;
    flat.look();
    expect(flat.w.low).toBe(0.7);
  });
  test("an officer who walked a beat is out of a shop first, and then walks on", () => {
    const own = inside(9);
    own.unit.foot = true;
    own.unit.done();
    Object.assign(own.w, { state: "walk" } satisfies Partial<Walker>);
    own.look();
    expect([own.w.state, own.o.leaves, own.w.v]).toEqual(["work", true, expect.closeTo(JOG, 6)]);
    Object.assign(own.w, DOOR.in);
    own.look();
    expect([own.w.indoors, own.o.floor, own.w.state]).toEqual([null, null, "work"]);
    own.look();
    expect(own.w.state).toBe("back");
  });
});
