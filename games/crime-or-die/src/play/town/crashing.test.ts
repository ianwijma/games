/**
 * Driving into things, on the town alone: what one car touches, what that does to it, to the other one and to whoever sits in it. All that
 * stands around is made by hand, so everything is right before or right behind the point where it begins to count. How two boxes push each
 * other away is in `drive/car.test.ts`: here the same sum is made on a copy, and the town has to come to the same.
 */
import { expect, test, vi } from "vitest";
import {
  type Box,
  collide,
  collideTrailer,
  hang,
  harm,
  harmAfloat,
  ON_WATER,
} from "../../drive/car";
import { crashTips } from "../../drive/heft";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Hauler } from "../../traffic/atwork";
import type { Rounder } from "../../traffic/rounds";
import { boxesOf, boxOfTractor } from "../boxes";
import type { Dropped, Loose } from "../loose";
import type { Nearby } from "../nearby";
import { policeTown } from "../testpolice";
import { PLAIN, testSpot } from "../testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const RED: Rgb = [200, 60, 50];
/** Nothing looks along the map, or half of the sums would be about nothing. */
const TURNS = [0.6, 2.2, -1.9];
const STILL = { vx: 0, vy: 0, spin: 0, mass: 0 } as const;
const near6 = (n: number) => expect.closeTo(n, 6);

/** Somebody else who plays, for a car that they pushed before. */
const OTHER = { id: "other" } as never;

/** On the map: so many metres to the front of something, and to its right. */
const beside = (o: { x: number; y: number; dir: number }, a: number, b = 0) => ({
  x: o.x + Math.cos(o.dir) * a - Math.sin(o.dir) * b,
  y: o.y + Math.sin(o.dir) * a + Math.cos(o.dir) * b,
});
const copy = (c: Loose): Loose => ({ ...c, trailer: c.trailer && { ...c.trailer } });
/** Where something is and how it moves. */
const moves = ({ x, y, dir, vx, vy, spin }: Box) => ({ x, y, dir, vx, vy, spin });

/** One for all tests: with a new one for each, the spies on them keep more alive than there is room for. */
const TOWN = policeTown(city, HERE);

function around() {
  const walls: object[] = [];
  const wallsAt = vi.fn((_h: number) => walls);
  const near = { carts: [] as object[], kerbs: [] as object[], wallsAt };
  return { ...near, walls, nearby: near as unknown as Nearby };
}
/** Nobody around, and a town that writes down what it is asked. It is as new every time. */
function start() {
  vi.restoreAllMocks();
  const { town, me, flow, police } = TOWN;
  Object.assign(town, { now: 50, friendlyFire: true, trains: null });
  town.loose.length = 0;
  town.trailers.length = 0;
  flow.bodies = [];
  flow.people.walkers.length = 0;
  police.units.length = 0;
  /** What stands round who drives, and round a car that nobody drives. */
  const [mine, street] = [around(), around()];
  me.shake = 0;
  me.hero.car = null;
  Object.assign(me, { near: mine.nearby });
  const nothing = () => {};
  const spies = {
    nearTo: vi.spyOn(town, "nearTo").mockReturnValue(street.nearby),
    breakIn: vi.spyOn(town.systems.drivein, "breakIn").mockImplementation(nothing),
    ram: vi.spyOn(town.systems.drivein, "ram").mockImplementation(nothing),
    over: vi.spyOn(town.systems.drivein, "over").mockReturnValue(false),
    trample: vi.spyOn(town, "trample").mockImplementation(nothing),
    smash: vi.spyOn(town, "smash").mockImplementation(nothing),
    flash: vi.spyOn(town, "flash").mockImplementation(nothing),
    show: vi.spyOn(town, "show").mockImplementation(nothing),
    splash: vi.spyOn(town, "splash").mockImplementation(nothing),
    harms: vi.spyOn(town, "harms").mockImplementation(nothing),
    fallsIn: vi.spyOn(town, "fallsIn").mockImplementation(nothing),
    batter: vi.spyOn(town, "batter").mockImplementation(nothing),
    haulers: vi.spyOn(town, "haulers").mockReturnValue([]),
    tractors: vi.spyOn(town, "tractors").mockReturnValue([]),
    planes: vi.spyOn(town, "planes").mockReturnValue([]),
    outOfYard: vi.spyOn(town, "outOfYard").mockReturnValue(null as never),
    offField: vi.spyOn(town, "offField").mockReturnValue(null as never),
    outOfTraffic: vi.spyOn(town, "outOfTraffic").mockReturnValue(null),
    unpark: vi.spyOn(town, "unpark").mockReturnValue(null as never),
    runDown: vi.spyOn(town, "runDown").mockReturnValue(true),
    letOut: vi.spyOn(town, "letOut").mockReturnValue(null),
    provoked: vi.spyOn(police, "provoked").mockImplementation(nothing),
    owns: vi.spyOn(police, "owns").mockReturnValue(false),
    has: vi.spyOn(police, "has").mockReturnValue(false),
    upset: vi.spyOn(town.drivers, "upset").mockImplementation(nothing),
    bumped: vi.spyOn(me, "bumped").mockImplementation(nothing),
    cracks: vi.spyOn(me, "cracks").mockReturnValue(0),
  };
  /** A car without anybody in it, that drives straight on. */
  const make = (name: string, dir = 0.6, v = 0, more: Partial<Loose> = {}): Loose => {
    const car = town.free(vehicleOf(name), RED, 0.5, HERE.x, HERE.y, dir);
    const drives = { vx: Math.cos(dir) * v, vy: Math.sin(dir) * v };
    return Object.assign(car, { driven: false, aboard: [], by: null }, drives, more);
  };
  /** The same with the player at the wheel. */
  const drives = (name: string, dir = 0.6, v = 0, more: Partial<Loose> = {}): Loose => {
    const car = make(name, dir, v, more);
    me.hero.car = car;
    return car;
  };
  return { ...TOWN, ...spies, mine, street, make, drives };
}
/** A wall right across its nose, so it goes into that as fast as it drives. Below zero: behind it. */
const across = (car: Loose, deep = 0.1): Box => {
  const way = Math.sign(deep);
  const at = beside(car, way * (car.long / 2 + 0.5) - deep);
  return { ...at, dir: car.dir, long: 1, wide: 30, ...STILL };
};

// --- What one blow does ---

/** One blow, as hard as the test says and by something of that weight. What it touches comes after the walls, so it is a car. */
function blow(all: ReturnType<typeof start>, car: Loose, hard: number, other: number) {
  const spy = vi.spyOn(all.town, "meet").mockImplementation((_a, _b, hurt) => hurt(hard, other));
  const second = all.make("merrow", 0.6);
  all.town.crash(car);
  all.town.loose.splice(all.town.loose.indexOf(second), 1);
  spy.mockRestore();
}

test("what a blow costs a car: by how hard it is and how heavy the other one, and never more than all", () => {
  const all = start();
  for (const [name, before, hard, other, costs] of [
    ["merrow", 10, 12, 0, harm(12, 1450, 0)],
    ["merrow", 10, 12, 2000, harm(12, 1450, 2000)],
    ["army-tank", 10, 12, 2000, harm(12, 42000, 2000) * 0.2],
    ["army-tank", 10, 12, 0, harm(12, 42000, 0) * 0.2],
    ["splashback", 10, 9, 2000, harmAfloat(9, 1800, 2000)],
    ["splashback", 10, 9, 0, harm(9, 1800, 0)],
    ["merrow", 95, 12, 0, 5],
  ] as const) {
    const car = all.make(name, 0.6, 0, { damage: before });
    car.mass = { merrow: 1450, "army-tank": 42000, splashback: 1800 }[name];
    blow(all, car, hard, other);
    expect(costs).toBeGreaterThan(0.1);
    expect(car.damage).toBeCloseTo(before + costs, 9);
    all.town.loose.length = 0;
  }
});

test("below two metres per second it costs nothing, and the picture shakes more the harder it is", () => {
  const all = start();
  const { me, bumped } = all;
  const car = all.drives("splashback");
  for (const [hard, before, after] of [
    [1.9, 0.1, 0.1],
    [2.1, 0.1, 0.1 + 2.1 * 0.018],
    [5, 0.1, 0.19],
    [5, 0.3, 0.35],
    [5, 0, 0.09],
  ] as const) {
    me.shake = before;
    blow(all, car, hard, 0);
    expect(me.shake).toBeCloseTo(after, 9);
    // They feel every one of them, also the smallest.
    expect(bumped).toHaveBeenLastCalledWith(hard);
  }
});

test("glass flies from six metres per second on, also when nobody drives", () => {
  const all = start();
  const { flash } = all;
  const car = all.make("merrow");
  blow(all, car, 5.9, 0);
  expect(flash).not.toHaveBeenCalled();
  blow(all, car, 6.1, 0);
  expect(flash.mock.calls).toEqual([["glass", car.x, car.y]]);
});

test("up in something heavy they hardly feel a light one, but a wall and a heavier one they do", () => {
  const all = start();
  const car = all.drives("merrow");
  for (const [mass, other, part] of [
    [4900, 1450, 1],
    [5100, 1450, 2900 / 6550],
    [5100, 9000, 1],
    [5100, 0, 1],
  ] as const) {
    car.mass = mass;
    blow(all, car, 3, other);
    expect(all.bumped.mock.lastCall?.[0]).toBeCloseTo(3 * part, 9);
  }
});

// --- Walls ---

test("where nobody knows what stands around, it runs into nothing", () => {
  const { town, make, nearTo, breakIn } = start();
  const car = make("merrow", 0.6, 9);
  make("merrow", 0.6);
  const meet = vi.spyOn(town, "meet").mockImplementation(() => {});
  nearTo.mockReturnValue(null);
  town.crash(car);
  expect(nearTo).toHaveBeenCalledWith(car.x, car.y);
  expect([breakIn.mock.calls, meet.mock.calls]).toEqual([[], []]);
});

test("into a wall: as hard as it drives, and what stands round the driver counts, or else round the car", () => {
  for (const dir of TURNS) {
    for (const seated of [true, false]) {
      const { town, make, drives, mine, street, bumped } = start();
      const car = (seated ? drives : make)("merrow", dir, 9, { h: 0.7 });
      const wall = across(car);
      (seated ? mine : street).walls.push(wall);
      const own = copy(car);
      expect(collide(own, wall)).toBeCloseTo(9, 9);
      town.crash(car);
      expect(moves(car)).toEqual(moves(own));
      expect(car.damage).toBeCloseTo(harm(9, car.mass, 0), 9);
      expect((seated ? mine : street).wallsAt).toHaveBeenCalledWith(0.7);
      expect((seated ? street : mine).wallsAt).not.toHaveBeenCalled();
      expect(bumped.mock.calls).toEqual(seated ? [[near6(9)]] : []);
    }
  }
});

test("two walls in one step both cost it something, and not only the hardest of the two", () => {
  for (const dir of TURNS) {
    const { town, drives, mine } = start();
    // Into a corner: one wall before it and one to its right.
    const car = drives("merrow", dir, 9);
    car.vx -= Math.sin(dir) * 8;
    car.vy += Math.cos(dir) * 8;
    const side = { ...beside(car, 0, car.wide / 2 + 0.4), dir, long: 30, wide: 1, ...STILL };
    mine.walls.push(across(car), side);
    const own = copy(car);
    const costs = mine.walls.map((w) => harm(collide(own, w as Box), car.mass, 0));
    expect(Math.min(...costs)).toBeGreaterThan(1);
    town.crash(car);
    expect(car.damage).toBeCloseTo((costs[0] as number) + (costs[1] as number), 9);
  }
});

test("a bar over the road only stops what is high, a low wall may give way, and a panel is not a wall", () => {
  const { town, drives, mine, over } = start();
  const car = drives("merrow", 0.6, 9);
  const own = moves(car);
  /** Whether it hits the first of these. The second one is behind it, and what lies in the way of nobody. */
  const stops = (what: object) => {
    Object.assign(car, own, { damage: 0 });
    mine.walls.splice(0, 9, { ...across(car), ...what });
    town.crash(car);
    const hit = car.damage > 0;
    // Whatever becomes of that one, the next one is asked too.
    Object.assign(car, own, { damage: 0 });
    mine.walls.push(across(car));
    town.crash(car);
    expect(car.damage).toBeGreaterThan(0);
    return hit;
  };
  const high = (metres: number) => {
    car.vehicle = { ...vehicleOf("merrow"), high: metres };
  };
  high(2.7);
  expect([stops({ bar: true }), stops({})]).toEqual([false, true]);
  high(2.8);
  expect(stops({ bar: true })).toBe(true);
  high(1.45);
  expect(stops({ piece: true })).toBe(false);
  expect(over).not.toHaveBeenCalled();
  expect(stops({ low: true })).toBe(true);
  expect(over).toHaveBeenLastCalledWith(
    car,
    expect.objectContaining({ low: true }),
    town.guests[0],
  );
  over.mockReturnValue(true);
  expect(stops({ low: true })).toBe(false);
});

test("the end that hits a shop window cracks it, from four metres per second on", () => {
  for (const dir of TURNS) {
    const { town, drives, make, mine, street, cracks } = start();
    for (const [v, many, aside] of [
      [3.9, 0, 0],
      [4.1, 1, 0],
      [-3.9, 0, 0],
      [-4.1, 1, 0],
      // It slides more than it drives, and still it is the end that goes first.
      [4.1, 1, -8.2],
      [-4.1, 1, 8.2],
    ] as const) {
      town.loose.length = 0;
      const car = drives("merrow", dir, v);
      car.vx -= Math.sin(dir) * aside;
      car.vy += Math.cos(dir) * aside;
      const { vx, vy } = car;
      mine.walls.splice(0, 9, across(car, v > 0 ? 0.1 : -0.1));
      cracks.mockClear();
      town.crash(car);
      expect(cracks).toHaveBeenCalledTimes(many);
      if (!many) continue;
      const end = beside(car, (Math.sign(v) * car.long) / 2);
      const way = [near6(vx * 0.5), near6(vy * 0.5)];
      expect(cracks).toHaveBeenCalledWith(near6(end.x), near6(end.y), 1.3, ...way);
    }
    // Nobody at the wheel, so nobody's page has to know.
    town.loose.length = 0;
    const empty = make("merrow", dir, 9);
    street.walls.push(across(empty));
    cracks.mockClear();
    town.crash(empty);
    expect(empty.damage).toBeGreaterThan(0);
    expect(cracks).not.toHaveBeenCalled();
  }
});

test("something high that slides sideways into a wall tips over, as much as its speed changed", () => {
  for (const dir of TURNS) {
    const { town, make, street } = start();
    const slides = { vx: -Math.sin(dir) * 9, vy: Math.cos(dir) * 9 };
    const car = make("oxbow", dir, 0, slides);
    const wall = { ...beside(car, 0.4, car.wide / 2 + 0.4), dir, long: 30, wide: 1, ...STILL };
    street.walls.push(wall);
    const own = copy(car);
    collide(own, wall);
    crashTips(own, own.vx - slides.vx, own.vy - slides.vy);
    expect(own.heft).not.toBeNull();
    town.crash(car);
    expect(car.heft).toEqual(own.heft);
    expect([car.vx, car.vy, car.vh]).toEqual([own.vx, own.vy, own.vh]);
  }
});

test("a trailer in a wall pulls at the lorry, and that costs it half as much", () => {
  for (const dir of TURNS) {
    const { town, drives, mine, bumped } = start();
    const car = drives("goliard", dir);
    hang(car, "box", dir);
    const trailer = car.trailer as Box;
    // It swings out to its right, into a wall along the road.
    Object.assign(trailer, { vx: -Math.sin(dir) * 12, vy: Math.cos(dir) * 12 });
    const wall = {
      ...beside(trailer, -5, trailer.wide / 2 + 0.4),
      dir,
      long: 3,
      wide: 1,
      ...STILL,
    };
    mine.walls.push(wall);
    const own = copy(car);
    expect(collide(own, wall)).toBe(0);
    const hard = collideTrailer(own, wall) * 0.5;
    expect(hard).toBeGreaterThan(4.2);
    town.crash(car);
    expect([moves(car), moves(trailer)]).toEqual([moves(own), moves(own.trailer as Box)]);
    expect(car.damage).toBeCloseTo(harm(hard, car.mass, 0), 9);
    expect(bumped.mock.calls).toEqual([[0], [near6(hard)]]);
  }
});

test("shops and fences are for what drives, with the same blow, and not for a boat", () => {
  const all = start();
  const { town, me, make, drives, mine, street, breakIn, ram, bumped } = all;
  const car = drives("merrow", 0.6, 5);
  ram.mockImplementation((_car, _near, _driver, hurt) => hurt(5, 0));
  town.crash(car);
  expect(breakIn.mock.calls).toEqual([[car, mine.nearby, me]]);
  expect(ram.mock.calls).toEqual([[car, mine.nearby, me, expect.any(Function)]]);
  expect(bumped.mock.calls).toEqual([[5]]);
  const empty = make("merrow", 0.6, 5, { x: HERE.x + 90 });
  town.crash(empty);
  expect(breakIn).toHaveBeenLastCalledWith(empty, street.nearby, null);
  expect(ram).toHaveBeenLastCalledWith(empty, street.nearby, null, expect.any(Function));
  town.crash(make("splashback", 0.6, 5, { x: HERE.x + 180 }));
  expect([breakIn.mock.calls.length, ram.mock.calls.length]).toEqual([2, 2]);
});

// --- Things on the street ---

test("lunch is over: a cart at its bumper from two metres per second on, and each one takes some of its speed", () => {
  for (const dir of TURNS) {
    const { town, me, make, drives, mine, street, trample } = start();
    const car = drives("merrow", dir);
    const tries = (v: number, mass: number, ...ahead: number[]) => {
      Object.assign(car, { mass, vx: Math.cos(dir) * v, vy: Math.sin(dir) * v });
      const carts = ahead.map((a) => beside(car, car.long / 2 + a));
      mine.carts.splice(0, 9, ...carts);
      trample.mockClear();
      town.crash(car);
      return carts;
    };
    tries(1.9, 1450, 0.5);
    expect(trample).not.toHaveBeenCalled();
    tries(9, 1450, 1);
    expect(trample).not.toHaveBeenCalled();
    expect([me.shake, Math.hypot(car.vx, car.vy)]).toEqual([0, near6(9)]);
    tries(2.1, 1450, 0.85);
    expect(trample).toHaveBeenCalledTimes(1);
    expect(me.shake).toBeCloseTo(0.12, 9);
    for (const [mass, keep] of [
      [4900, 0.85],
      [5100, 0.97],
    ] as const) {
      me.shake = 0.2;
      // One out of reach before them ends nothing.
      const [, one, two] = tries(10, mass, 3, 0.2, 0.4);
      const at = (v: number) => [near6(Math.cos(dir) * v), near6(Math.sin(dir) * v), me];
      expect(trample.mock.calls).toEqual([
        [one, ...at(10)],
        [two, ...at(10 * keep)],
      ]);
      expect([car.vx, car.vy]).toEqual(at(10 * keep * keep).slice(0, 2));
      expect(me.shake).toBe(0.35);
    }
    const empty = make("merrow", dir, 9);
    street.carts.push(beside(empty, 0));
    town.crash(empty);
    expect(trample).toHaveBeenLastCalledWith(
      street.carts[0],
      expect.any(Number),
      expect.any(Number),
      null,
    );
  }
});

const kerb = (at: object, more: object = {}) => ({
  ...{ key: "thing:1", dx: 1, dy: 0, h: 0, what: "loose" },
  ...at,
  ...more,
});

test("a small thing breaks right at its bumper, from two metres per second on, and takes a bit of its speed", () => {
  for (const dir of TURNS) {
    const { town, me, drives, mine, smash, bumped } = start();
    const car = drives("merrow", dir);
    const tries = (v: number, mass: number, ...ahead: number[]) => {
      Object.assign(car, { mass, vx: Math.cos(dir) * v, vy: Math.sin(dir) * v });
      const all = ahead.map((a) => kerb(beside(car, car.long / 2 + a)));
      mine.kerbs.splice(0, 9, ...all);
      smash.mockClear();
      town.crash(car);
      return all;
    };
    tries(1.9, 1450, 0);
    expect(smash).not.toHaveBeenCalled();
    tries(9, 1450, 0.17);
    expect(smash).not.toHaveBeenCalled();
    expect(Math.hypot(car.vx, car.vy)).toBeCloseTo(9, 9);
    tries(2.1, 1450, 0.13);
    expect(smash).toHaveBeenCalledTimes(1);
    for (const [mass, keep] of [
      [4900, 0.93],
      [5100, 0.985],
    ] as const) {
      const [, one, two] = tries(10, mass, 1, 0, -0.5);
      const at = (v: number) => [near6(Math.cos(dir) * v), near6(Math.sin(dir) * v), me];
      expect(smash.mock.calls).toEqual([
        [one, ...at(10)],
        [two, ...at(10 * keep)],
      ]);
      expect([car.vx, car.vy]).toEqual(at(10 * keep * keep).slice(0, 2));
    }
    // They hear it break, and it does not hurt.
    expect([bumped.mock.calls, car.damage, me.shake]).toEqual([[], 0, 0]);
  }
});

test("how fast it was when it came counts for all of them, and not what the first one left of that", () => {
  const { town, drives, mine, smash, trample, runDown, flow } = start();
  const car = drives("merrow", 0.6, 3.05);
  const at = beside(car, 1);
  mine.carts.push(...Array.from({ length: 4 }, () => ({ ...at })));
  mine.kerbs.push(kerb(at));
  flow.people.walkers.push({ ...at, low: 0 } as never);
  town.crash(car);
  const many = [trample, smash, runDown].map((spy) => spy.mock.calls.length);
  expect(many).toEqual([4, 1, 1]);
  expect(Math.hypot(car.vx, car.vy)).toBeLessThan(1.9);
});

test("a tree stops it, at any speed, and only when the bumper is at the trunk", () => {
  for (const dir of TURNS) {
    for (const [ahead, v, hits] of [
      [0.28, 9, true],
      [0.33, 9, false],
      [0.28, 1.5, true],
    ] as const) {
      const { town, drives, mine, smash, bumped } = start();
      const car = drives("merrow", dir, v);
      // Not in the middle, so it turns too.
      const tree = kerb(beside(car, car.long / 2 + ahead, 0.4), { what: "tree" });
      mine.kerbs.push(tree);
      const own = copy(car);
      const { x, y } = tree as unknown as Box;
      const hard = hits ? collide(own, { x, y, long: 0.7, wide: 0.7, dir: 0, ...STILL }) : 0;
      expect(hard > 1).toBe(hits);
      town.crash(car);
      expect(moves(car)).toEqual(moves(own));
      expect(car.damage).toBeCloseTo(harm(hard, car.mass, 0), 9);
      expect(bumped.mock.calls).toEqual(hits ? [[hard]] : []);
      expect(smash).not.toHaveBeenCalled();
    }
  }
});

test("a parked car only comes loose when it is really touched, and then the two run into each other", () => {
  for (const dir of TURNS) {
    const { town, drives, mine, unpark, smash } = start();
    const meet = vi.spyOn(town, "meet").mockImplementation(() => {});
    vi.spyOn(town.stands, "vehicleAt").mockReturnValue(vehicleOf("merrow"));
    const car = drives("merrow", dir, 9);
    const own = moves(car);
    const loose = { id: 77 } as Loose;
    unpark.mockReturnValue(loose);
    const way = { dx: Math.cos(dir), dy: Math.sin(dir), what: "car" };
    const [far, close, next] = [4.8, 4.6, -4.6].map((a) => kerb(beside(car, a), way));
    // Behind it stands another one, that it slides into as well.
    Object.assign(next as object, beside(car, 0, 1.8));
    Object.assign(car, { vx: car.vx - Math.sin(dir), vy: car.vy + Math.cos(dir) });
    Object.assign(own, { vx: car.vx, vy: car.vy });
    mine.kerbs.push(far as object, close as object, next as object);
    town.crash(car);
    expect(unpark.mock.calls).toEqual([[close], [next]]);
    const met = [car, loose, expect.any(Function)];
    expect(meet.mock.calls).toEqual([met, met]);
    // To try it does not move the car, and a car is not a thing that breaks.
    expect([moves(car), smash.mock.calls]).toEqual([own, []]);
  }
});

test("only what is close by and as high as the car is asked, on every side", () => {
  const { town, drives, mine, unpark } = start();
  vi.spyOn(town, "meet").mockImplementation(() => {});
  // So big that it touches everything. Then only how far away it is counts.
  vi.spyOn(town.stands, "vehicleAt").mockReturnValue({ long: 60, wide: 60 } as never);
  const car = drives("merrow", 0.6, 0, { h: 1 });
  const tries = (dx: number, dy: number, h = 1) => {
    Object.assign(car, { vx: dx, vy: dy });
    const asked = kerb({ x: car.x + dx, y: car.y + dy }, { what: "car", h });
    // Whatever becomes of that one, the next one is asked too.
    const next = kerb({ x: car.x + dx / 9, y: car.y + dy / 9 }, { what: "car", h: 1 });
    mine.kerbs.splice(0, 9, asked, next);
    unpark.mockClear();
    town.crash(car);
    const all = unpark.mock.calls.map(([k]) => k as object);
    expect(all.at(-1)).toBe(next);
    return all[0] === asked;
  };
  const edge = (car.long + 7) / 2;
  for (const [sx, sy] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    expect(tries(sx * (edge - 0.1), sy * (edge - 0.2))).toBe(true);
    expect(tries(sx * (edge + 0.1), sy * (edge + 0.2))).toBe(false);
  }
  expect([-0.55, -0.45, 2.45, 2.55].map((h) => tries(4, 3, h))).toEqual([false, true, true, false]);
});

test("on a bridge it does not hit a tree or a lamp that stands below it", () => {
  const { town, drives, mine, smash, bumped } = start();
  const tries = (what: string, h: number) => {
    for (const spy of [smash, bumped]) spy.mockClear();
    town.loose.length = 0;
    const car = drives("merrow", 0.6, 9);
    mine.kerbs.splice(0, 9, kerb(beside(car, car.long / 2), { what, h }));
    town.crash(car);
    return smash.mock.calls.length + bumped.mock.calls.length > 0;
  };
  for (const what of ["tree", "loose"]) {
    expect([-1.55, -1.45, 1.45, 1.55].map((h) => tries(what, h))).toEqual([
      ...[false, true, true, false],
    ]);
  }
});

test("a block is one of the walls already, so it does nothing here, and what comes after it does", () => {
  const { town, drives, mine, smash, bumped } = start();
  const car = drives("merrow", 0.6, 9);
  const lamp = kerb(car);
  mine.kerbs.push(kerb(car, { what: "block" }), lamp);
  town.crash(car);
  expect(smash.mock.calls.map(([k]) => k)).toEqual([lamp]);
  expect(bumped).not.toHaveBeenCalled();
});

// --- What drives ---

test("every other loose car, but not itself and not one on a hook, also when the first one disappears", () => {
  const { town, make } = start();
  // Two in a row, so the second one takes the place of the first.
  const all = [0, 1, 2, 3, 4].map(() => make("merrow", 0.6, 5));
  const [, , car, held] = all as [Loose, Loose, Loose, Loose];
  vi.spyOn(town, "isHeld").mockImplementation((c) => c === held);
  const meet = vi.spyOn(town, "meet").mockImplementation((_a, b) => {
    town.loose.splice(town.loose.indexOf(b), 1);
  });
  town.crash(car);
  expect(meet.mock.calls.map(([a, b]) => [a === car, all.indexOf(b)])).toEqual([
    [true, 0],
    [true, 1],
    [true, 4],
  ]);
  // Also one that is gone already, because of the first one.
  town.loose.splice(0, 9, ...all);
  meet.mockReset().mockImplementation(() => {
    town.loose.length = 0;
  });
  town.crash(car);
  expect(meet.mock.calls.map(([, b]) => all.indexOf(b))).toEqual([0, 1, 4]);
});

test("who drives a car is asked of the town, because a page knows that in another way", () => {
  const { town, me, make, mine, street, bumped, harms } = start();
  const drivers = new Map<Loose, typeof me>();
  vi.spyOn(town, "driverOf").mockImplementation((c) => drivers.get(c) ?? null);
  const [a, b] = [make("merrow", 0.6, 9), make("merrow", 0.6)];
  Object.assign(b, beside(a, 4.5));
  drivers.set(a, me);
  town.crash(a);
  // Once for itself, and once for the one that it pushes: both times what stands round who drives.
  expect([mine.wallsAt.mock.calls.length, street.wallsAt.mock.calls.length]).toEqual([2, 0]);
  expect(bumped).toHaveBeenCalled();
  expect(harms).toHaveBeenCalledWith(me, expect.anything(), b.x, b.y);
  // One with somebody in it is not held by a wall, and keeps who did something to it before.
  drivers.clear();
  drivers.set(b, me);
  const before = b.by;
  Object.assign(a, { ...HERE, vx: Math.cos(0.6) * 9, vy: Math.sin(0.6) * 9, by: { id: "other" } });
  Object.assign(b, beside(a, 4.5), { vx: 0, vy: 0 });
  street.walls.push(across(b, 0.01));
  street.wallsAt.mockClear();
  town.meet(a, b, () => {});
  expect(street.wallsAt).not.toHaveBeenCalled();
  expect(b.by).toBe(before);
});

test("a machine in a yard comes loose when it is touched, or its trailer, at the same height", () => {
  for (const dir of TURNS) {
    const { town, make, haulers, outOfYard } = start();
    // A nudge is enough.
    const car = make("merrow", dir, 0.5, { h: 1 });
    const own = moves(car);
    const way = { dx: Math.cos(dir), dy: Math.sin(dir) };
    const yard = (ahead: number, h: number, trailer: number | null): Hauler => ({
      ...{ id: `${ahead}`, vehicle: "merrow", v: 0, dice: 0, load: false, h, ...way },
      ...beside(car, ahead),
      trailer: trailer === null ? null : { ...beside(car, trailer), ...way, load: null },
    });
    const all = [
      ...[yard(4.8, 1, null), yard(4.6, 1, null), yard(30, 1, 8.3), yard(30, 1, 8.6)],
      ...[
        yard(4.6, 2.55, null),
        yard(4.6, 2.45, null),
        yard(4.6, -0.55, null),
        yard(4.6, -0.45, null),
      ],
    ];
    haulers.mockReturnValue(all);
    town.crash(car);
    expect(haulers).toHaveBeenCalledWith(own.x, own.y);
    expect(outOfYard.mock.calls.map(([r]) => all.indexOf(r))).toEqual([1, 2, 5, 7]);
    expect(moves(car)).toEqual(own);
  }
});

/** Something in the traffic. `seems`: how far from there the town thinks its middle is. */
function traffic(at: { x: number; y: number }, dir: number, more: object = {}, seems = [0, 0]) {
  const [dx, dy] = [Math.cos(dir), Math.sin(dir)];
  const [x, y] = [at.x + (seems[0] ?? 0), at.y + (seems[1] ?? 0)];
  return {
    ...{ kind: "car", long: 4.6, wide: 1.8, h: 0, v: 0, s: 0, trailer: null, x, y, dx, dy },
    vehicle: vehicleOf("merrow"),
    locate: (s: number, out: object) => Object.assign(out, { x: at.x + dx * s, y: at.y + dy * s }),
    ...more,
  } as never;
}

test("a car in the traffic comes loose when it is touched, also by one that stands still, and then they meet", () => {
  for (const dir of TURNS) {
    const { town, flow, make, outOfTraffic } = start();
    const meet = vi.spyOn(town, "meet").mockImplementation(() => {});
    const car = make("merrow", dir, 6, { h: 1 });
    const own = moves(car);
    const all = [
      ...[traffic(beside(car, 4.7), dir, { h: 1 }), traffic(beside(car, 4.6), dir, { h: 1 })],
      ...[traffic(beside(car, 4.6), dir, { h: 2.45 }), traffic(beside(car, 4.6), dir, { h: 2.55 })],
      ...[
        traffic(beside(car, 4.6), dir, { h: -0.45 }),
        traffic(beside(car, 4.6), dir, { h: -0.55 }),
      ],
    ];
    flow.bodies = [...all];
    const loose = { id: 77 } as Loose;
    outOfTraffic.mockImplementation((b) => {
      // As it goes in the game: it is no part of the traffic any more. One of them turns out to be gone already.
      flow.bodies.splice(flow.bodies.indexOf(b), 1);
      return b === all[2] ? null : loose;
    });
    town.crash(car);
    expect(outOfTraffic.mock.calls.map(([b]) => all.indexOf(b as never))).toEqual([1, 2, 4]);
    expect(meet.mock.calls).toEqual([
      [car, loose, expect.any(Function)],
      [car, loose, expect.any(Function)],
    ]);
    expect(moves(car)).toEqual(own);
    Object.assign(car, { vx: 0, vy: 0, h: 0 });
    flow.bodies = [traffic(beside(car, 4.6), dir)];
    outOfTraffic.mockClear();
    town.crash(car);
    expect(outOfTraffic).toHaveBeenCalledTimes(1);
  }
});

test("a lorry in the traffic comes loose too when only its trailer is touched, or only the lorry", () => {
  const { town, flow, make, outOfTraffic } = start();
  const car = make("merrow", 0.6, 6);
  for (const way of [0.6, 0.6 + Math.PI]) {
    outOfTraffic.mockClear();
    const lorry = traffic(beside(car, car.long / 2 + 9.9), way, { long: 20, trailer: "box" });
    flow.bodies = [lorry];
    town.crash(car);
    expect(outOfTraffic.mock.calls).toEqual([[lorry]]);
  }
});

test("only the traffic close by is asked, on every side", () => {
  const { town, flow, make, outOfTraffic } = start();
  const car = make("merrow", 0.6, 6);
  const edge = ((4.6 + car.long) * 0.8 + 4) / 2;
  const tries = (dx: number, dy: number) => {
    const seems = [dx - Math.cos(0.6) * 4, dy - Math.sin(0.6) * 4];
    const [asked, next] = [traffic(beside(car, 4), 0.6, {}, seems), traffic(beside(car, 4), 0.6)];
    flow.bodies = [asked, next];
    outOfTraffic.mockClear();
    town.crash(car);
    const all = outOfTraffic.mock.calls.map(([b]) => b);
    expect(all.at(-1)).toBe(next);
    return all[0] === asked;
  };
  for (const [sx, sy] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    expect(tries(sx * (edge - 0.1), sy * (edge - 0.2))).toBe(true);
    expect(tries(sx * (edge + 0.1), sy * (edge + 0.2))).toBe(false);
  }
});

test("up the ramp of a truck in the traffic it touches nothing, and beside that ramp it does", () => {
  const { town, flow, make, outOfTraffic } = start();
  const car = make("merrow", 0.6, 6);
  const truck = { vehicle: vehicleOf("ramptruck"), long: 16, wide: 2.6 };
  const [ramp, other] = [traffic(beside(car, 9), 0.6, truck), traffic(beside(car, 4), 0.6)];
  flow.bodies = [ramp, other];
  town.crash(car);
  expect(outOfTraffic.mock.calls.map(([b]) => b)).toEqual([other]);
  // Half beside it is not on it.
  const aside = traffic(beside(car, 9, 1.6), 0.6, truck);
  flow.bodies = [aside];
  town.crash(car);
  expect(outOfTraffic).toHaveBeenLastCalledWith(aside);
});

test("a tram does not give way: every part of it pushes, and the hardest blow is what it takes itself", () => {
  for (const dir of TURNS) {
    // From both ends, so once the first part is the hardest and once the last one.
    for (const way of [dir, dir + Math.PI]) {
      const { town, me, flow, drives, make, batter, bumped, outOfTraffic } = start();
      // Somebody else pushed it before: now it is who drives it.
      const car = drives("merrow", dir + 1.2, 11, { by: OTHER });
      const at = beside({ x: car.x, y: car.y, dir }, 5.3, 2.6);
      const tram = traffic(at, way, { kind: "tram", long: 30, wide: 2.4, v: 3 });
      flow.bodies = [tram];
      const own = copy(car);
      const hard = boxesOf(tram).map((box) => collide(own, { ...box, mass: 0 }));
      expect(Math.max(...hard)).toBeGreaterThan(6);
      expect(new Set(hard).size).toBeGreaterThan(1);
      town.crash(car);
      expect(moves(car)).toEqual(moves(own));
      expect(bumped.mock.calls).toEqual(hard.map((h) => [h]));
      const costs = hard.reduce((sum, h) => sum + harm(h, car.mass, 0), 0);
      expect(car.damage).toBeCloseTo(costs, 9);
      const much = harm(Math.max(...hard), 6000, car.mass);
      expect(batter.mock.calls).toEqual([[tram, much, me, car.x, car.y]]);
      expect(outOfTraffic).not.toHaveBeenCalled();
      // Whoever pushed a car into it did that.
      town.loose.length = 0;
      const empty = make("merrow", dir + 1.2, 11, { by: me });
      town.crash(empty);
      expect(batter).toHaveBeenLastCalledWith(tram, much, me, empty.x, empty.y);
      Object.assign(empty, moves(own), { x: HERE.x, y: HERE.y, vx: 0, vy: 0, dir: dir + 1.2 });
      batter.mockClear();
      // One that stands there without any speed is no blow.
      Object.assign(tram as object, { v: 0 });
      town.crash(empty);
      expect(batter).not.toHaveBeenCalled();
    }
  }
});

test("a nudge against a tram pushes the car away too, and does nothing to the tram", () => {
  for (const dir of TURNS) {
    const { town, flow, drives, batter, outOfTraffic } = start();
    const car = drives("merrow", dir, 0.5);
    const stands = (a: number) =>
      traffic(beside(car, a), dir, { kind: "tram", long: 5, wide: 2.4 });
    // The first one does not touch it, and behind the second one comes a car.
    const [far, tram, next] = [stands(7.2), stands(4.8), traffic(beside(car, 0), dir)];
    flow.bodies = [far, tram, next];
    const own = copy(car);
    const before = moves(car);
    for (const box of boxesOf(tram)) collide(own, { ...box, mass: 0 });
    town.crash(car);
    expect(moves(car)).toEqual(moves(own));
    expect(moves(car)).not.toEqual(before);
    expect(batter.mock.calls).toEqual([[tram, 0, town.guests[0], car.x, car.y]]);
    expect(outOfTraffic.mock.calls).toEqual([[next]]);
  }
});

test("on a bridge or below the street there are no tractors, planes, trailers and people", () => {
  const { town, flow, make, tractors, planes, runDown } = start();
  const car = make("merrow", 0.6, 6);
  const asks = (h: number) => {
    for (const spy of [tractors, planes, runDown]) spy.mockClear();
    car.h = h;
    flow.people.walkers.splice(0, 9, { x: car.x, y: car.y, low: h } as never);
    town.crash(car);
    return [tractors, planes, runDown].map((spy) => spy.mock.calls.length);
  };
  expect([1.45, 1.55, -1.45, -1.55].map(asks)).toEqual([
    [1, 1, 1],
    [0, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ]);
  asks(0);
  expect(tractors).toHaveBeenLastCalledWith(car.x, car.y);
  expect(planes).toHaveBeenLastCalledWith(car.x, car.y);
});

test("a tractor comes off its field when it is touched, and a plane is a wall", () => {
  for (const dir of TURNS) {
    const { town, drives, tractors, offField, planes, bumped } = start();
    const car = drives("merrow", dir, 0.5);
    const own = copy(car);
    const way = { dx: Math.cos(dir), dy: Math.sin(dir) };
    const size = boxOfTractor({ x: 0, y: 0, ...way } as Rounder).long;
    const reach = (car.long + size) / 2;
    const all = [reach + 0.1, reach - 0.1].map((a) => ({ ...beside(car, a), ...way }) as Rounder);
    tractors.mockReturnValue(all);
    town.crash(car);
    expect(offField.mock.calls).toEqual([[all[1]]]);
    expect(moves(car)).toEqual(moves(own));
    tractors.mockReturnValue([]);
    for (const one of [car, own]) Object.assign(one, { vx: way.dx * 9, vy: way.dy * 9 });
    const plane = across(car);
    planes.mockReturnValue([plane]);
    const hard = collide(own, plane);
    town.crash(car);
    expect(moves(car)).toEqual(moves(own));
    expect(bumped.mock.calls).toEqual([[hard]]);
    expect(car.damage).toBeCloseTo(harm(hard, car.mass, 0), 9);
  }
});

test("a trailer that nobody pulls: by its weight, not when it fits on the lorry, and against the own trailer too", () => {
  for (const dir of TURNS) {
    const { town, drives, bumped } = start();
    const car = drives("goliard", dir, 9);
    hang(car, "box", dir);
    const stands = (a: number, b = 0): Dropped =>
      ({ ...beside(car, a, b), dir, long: 12, wide: 2.5, ...STILL, mass: 18000 }) as Dropped;
    // The first one is in the way of the lorry, and the second one of its trailer.
    const [first, second] = [stands(car.long / 2 + 5.8), stands(-9, 2.4)];
    Object.assign(car.trailer as Box, { vx: -Math.sin(dir) * 7, vy: Math.cos(dir) * 7 });
    const fits = vi.spyOn(town, "fits").mockReturnValue(true);
    town.trailers.push(first, second);
    const before = moves(car);
    town.crash(car);
    expect([moves(car), bumped.mock.calls]).toEqual([before, []]);
    fits.mockImplementation((_car, t) => t === first);
    town.trailers.splice(0, 9, first, first, second);
    const [own, other] = [copy(car), { ...second }];
    const hard = collide(own, other);
    expect(collideTrailer(own, other)).toBeGreaterThan(1);
    town.crash(car);
    expect([moves(car), moves(second)]).toEqual([moves(own), moves(other)]);
    expect(moves(car.trailer as Box)).toEqual(moves(own.trailer as Box));
    expect(bumped.mock.calls).toEqual([[hard]]);
    // And without one of its own.
    car.trailer = null;
    Object.assign(car, before);
    fits.mockReturnValue(false);
    town.trailers.splice(0, 9, first);
    const [mine, theirs] = [copy(car), { ...first }];
    const blow = collide(mine, theirs);
    expect(blow).toBeGreaterThan(8);
    car.damage = 0;
    town.crash(car);
    expect([moves(car), moves(first)]).toEqual([moves(mine), moves(theirs)]);
    expect(car.damage).toBeCloseTo(harm(blow, car.mass, 18000), 9);
  }
});

// --- People ---

const stands = (at: object, more: object = {}) => ({ ...at, low: 0, ...more }) as never;

test("who stands before the bumper is run over, from three metres per second on, and takes a bit of its speed", () => {
  for (const dir of TURNS) {
    const { town, me, flow, drives, make, runDown } = start();
    // Somebody else pushed it before: now it is who drives it.
    const car = drives("merrow", dir, 0, { h: 1, by: OTHER });
    const { walkers } = flow.people;
    const tries = (v: number, ...all: never[]) => {
      Object.assign(car, { vx: Math.cos(dir) * v, vy: Math.sin(dir) * v });
      walkers.splice(0, 99, ...all);
      runDown.mockClear();
      town.crash(car);
      return runDown.mock.calls.map(([w]) => all.indexOf(w as never));
    };
    const front = car.long / 2;
    const at = (a: number, low = 1, b = 0) => stands(beside(car, a, b), { low });
    expect(tries(2.9, at(0))).toEqual([]);
    expect(tries(3.1, at(0))).toEqual([0]);
    const lined = [at(front + 0.35), at(front + 0.27), at(-front - 0.27), at(-front - 0.35)];
    expect(tries(9, ...lined)).toEqual([1, 2]);
    expect(tries(9, at(0, -0.55), at(0, -0.45), at(0, 2.45), at(0, 2.55))).toEqual([1, 2]);
    // Who already lies there does not count, and costs nothing.
    runDown.mockImplementation((w) => w !== walkers[0]);
    expect(tries(9, at(0), at(1), at(2))).toEqual([0, 1, 2]);
    const keep = car.mass / (car.mass + 75);
    const speed = (v: number) => [near6(Math.cos(dir) * v), near6(Math.sin(dir) * v)];
    expect(runDown.mock.calls.map((call) => call.slice(1))).toEqual([
      [...speed(9), me],
      [...speed(9), me],
      [...speed(9 * keep), me],
    ]);
    expect([car.vx, car.vy]).toEqual(speed(9 * keep * keep));
    // Nobody drives it: then it was whoever pushed it.
    walkers.splice(0, 99, at(0));
    town.crash(make("merrow", dir, 9, { h: 1, by: me }));
    expect(runDown.mock.lastCall?.[3]).toBe(me);
    town.crash(make("merrow", dir, 9, { h: 1 }));
    expect(runDown.mock.lastCall?.[3]).toBeNull();
  }
});

test("a trailer runs over them too, as far back as the lorry looks", () => {
  const { town, flow, drives, runDown } = start();
  for (const [dir, side] of [
    [Math.PI / 4, 1],
    [(3 * Math.PI) / 4, 1],
    [-Math.PI / 4, -1],
    [(-3 * Math.PI) / 4, -1],
  ] as const) {
    town.loose.length = 0;
    const car = drives("goliard", dir, 9);
    // Metres to the back, where it is as far along the map as it is up: then the two together are that times the root of two.
    const edge = (car.long + 2) / Math.SQRT2;
    const [close, far] = [edge - 0.1, edge + 0.1].map((a) => stands(beside(car, -a, side * 0.01)));
    const all = [far, close] as never[];
    flow.people.walkers.splice(0, 99, ...all);
    runDown.mockClear();
    town.crash(car);
    expect(runDown).not.toHaveBeenCalled();
    hang(car, "box", dir);
    town.crash(car);
    expect(runDown.mock.calls.map(([w]) => all.indexOf(w as never))).toEqual([1]);
    // And the lorry itself still does.
    const front = stands(beside(car, car.long / 2));
    flow.people.walkers.splice(0, 99, front);
    runDown.mockClear();
    town.crash(car);
    expect(runDown.mock.calls.map(([w]) => w)).toEqual([front]);
  }
});

test("officers step aside for the police, but for nobody else, and nobody else does", () => {
  const { town, flow, make, runDown, has } = start();
  const car = make("merrow", 0.6, 9);
  const all = [stands(car, { duty: true }), stands(car)] as never[];
  flow.people.walkers.push(...all);
  const hit = () => {
    runDown.mockClear();
    Object.assign(car, { vx: 9 });
    town.crash(car);
    return runDown.mock.calls.map(([w]) => all.indexOf(w as never));
  };
  expect(hit()).toEqual([0, 1]);
  has.mockReturnValue(true);
  expect(hit()).toEqual([1]);
  expect(has).toHaveBeenLastCalledWith(car);
});

test("first a shop, then walls, things, fences, other cars, yards, the traffic, fields, planes and people", () => {
  const all = start();
  const { town, flow, drives, make, mine } = all;
  const car = drives("merrow", 0.6, 9);
  make("merrow");
  mine.walls.push({ ...across(car, -20), low: true });
  mine.carts.push(beside(car, 0));
  mine.kerbs.push(kerb(car));
  flow.bodies = [traffic(beside(car, 1), 0.6)];
  flow.people.walkers.push(stands(car));
  const order: string[] = [];
  const names = [
    ...(["breakIn", "over", "trample", "smash", "ram", "meet", "haulers", "outOfTraffic"] as const),
    ...(["tractors", "planes", "runDown"] as const),
  ];
  for (const name of names) {
    const gives = { haulers: [], tractors: [], planes: [], over: true }[name as string] ?? null;
    const of = name in town ? town : town.systems.drivein;
    vi.spyOn(of as typeof town, name as "smash").mockImplementation((() => {
      order.push(name);
      return gives;
    }) as never);
  }
  town.crash(car);
  expect(order).toEqual(names);
});

// --- Two that can both move ---

test("two cars push each other away, and each hears of the other one", () => {
  for (const dir of TURNS) {
    const { town, me, drives, make, upset, harms } = start();
    const a = drives("merrow", dir, 12);
    const b = make("oxbow", dir + 0.5, 2, beside(a, 4.4, 0.6));
    const [p, q] = [copy(a), copy(b)];
    const hard = collide(p, q);
    expect(hard).toBeGreaterThan(6);
    const hurt = vi.fn();
    town.meet(a, b, hurt);
    expect([moves(a), moves(b)]).toEqual([moves(p), moves(q)]);
    expect(hurt.mock.calls).toEqual([[hard, b.mass]]);
    const costs = harm(hard, b.mass, a.mass);
    expect(b.damage).toBeCloseTo(costs, 9);
    expect(b.by).toBe(me);
    expect(harms.mock.calls).toEqual([[me, { what: "dent", much: near6(costs * 3) }, b.x, b.y]]);
    expect(upset.mock.calls).toEqual([[b, me, hard, false]]);
  }
});

test("a nudge is one too, just as hard as it is, whether somebody knows what stands around or not", () => {
  const { town, make, nearTo, street } = start();
  for (const near of [street.nearby, null]) {
    nearTo.mockReturnValue(near);
    const a = make("merrow", 0.6, 0.5);
    const b = make("merrow", 0.6, 0, beside(a, 4.5));
    const hurt = vi.fn();
    town.meet(a, b, hurt);
    expect(hurt.mock.calls).toEqual([[near6(0.5), b.mass]]);
  }
});

test("what only stands close, on another height, under water or up a ramp does not meet", () => {
  const { town, make } = start();
  const tries = (one: object, two: object, [first, second] = ["merrow", "merrow"], ahead = 4.5) => {
    const a = make(first as string, 0.6, 8, one);
    const b = make(second as string, 0.6, 0, { ...beside(a, ahead), ...two });
    const before = [moves(a), moves(b)];
    const hurt = vi.fn();
    town.meet(a, b, hurt);
    if (hurt.mock.calls.length > 0) return true;
    expect([moves(a), moves(b), b.damage]).toEqual([...before, 0]);
    return false;
  };
  expect(tries({}, {}, undefined, 4.8)).toBe(false);
  expect([2.45, 2.55, -0.45, -0.55].map((h) => tries({ h: 1 }, { h }))).toEqual([
    ...[true, false, true, false],
  ]);
  expect([0.5, 0.7].map((sunk) => tries({ sunk }, {}))).toEqual([true, false]);
  expect([0.5, 0.7].map((sunk) => tries({}, { sunk }))).toEqual([true, false]);
  const long = vehicleOf("ramptruck").long / 2 + 2.2;
  expect(tries({}, {}, ["merrow", "ramptruck"], long)).toBe(false);
  expect(tries({}, {}, ["ramptruck", "merrow"], long)).toBe(true);
  // Backwards under somebody who is on it already.
  expect(tries({ vx: -5 }, { h: 0.5 }, ["ramptruck", "merrow"], -4)).toBe(false);
  expect(tries({ h: 0.5 }, { h: 0.5 }, ["merrow", "cratewell"], 4)).toBe(true);
});

test("when nobody knows who did it, it stays with who did it before; and the police do not count", () => {
  const { town, me, make, drives, has } = start();
  const other = { id: "other" } as never;
  const tries = (seated: boolean, one: object, two: object, owned = false, driven = false) => {
    me.hero.car = null;
    const a = (seated ? drives : make)("merrow", 0.6, 8, one);
    const b = make("merrow", 0.6, 0, { ...beside(a, 4.5), ...two });
    if (driven) me.hero.car = b;
    has.mockImplementation((car) => owned && car === b);
    town.meet(a, b, () => {});
    return b.by;
  };
  expect(tries(true, { by: other }, { by: other })).toBe(me);
  expect(tries(false, { by: me }, { by: other })).toBe(me);
  expect(tries(false, {}, { by: other })).toBe(other);
  expect(tries(true, {}, { by: other }, true)).toBe(other);
  expect(tries(false, { by: other }, {}, false, true)).toBeNull();
});

test("what it breaks pays when it is more than a scratch, and only who drives", () => {
  const { town, me, make, drives, harms, upset } = start();
  for (const [seated, damage, much] of [
    [true, 96.1, null],
    [true, 95.9, 4.1 * 3],
    [false, 50, null],
  ] as const) {
    harms.mockClear();
    upset.mockClear();
    me.hero.car = null;
    // Who only pushed it before gets nothing for that.
    const a = (seated ? drives : make)("merrow", 0.6, 20, { by: OTHER });
    const b = make("merrow", 0.6, 0, { ...beside(a, 4.5), damage });
    town.meet(a, b, () => {});
    expect(b.damage).toBeGreaterThan(damage);
    expect(b.damage).toBeLessThanOrEqual(100);
    const paid = harms.mock.calls.map(([, hits]) => hits);
    expect(paid).toEqual(much === null ? [] : [{ what: "dent", much: near6(much) }]);
    expect(upset).toHaveBeenCalledTimes(seated ? 1 : 0);
  }
});

test("a tank rolls over a car, but not over a tank", () => {
  const { town, make } = start();
  for (const [first, second, tough] of [
    ["army-tank", "merrow", 2.5],
    ["army-tank", "army-tank", 1],
    ["merrow", "army-tank", 1],
  ] as const) {
    const a = make(first, 0.6, 9);
    const b = make(second, 0.6, 0);
    Object.assign(b, beside(a, (a.long + b.long) / 2 - 0.1));
    let hard = 0;
    town.meet(a, b, (much) => {
      hard = much;
    });
    expect(hard).toBeCloseTo(9, 9);
    const costs = harm(hard, b.mass, a.mass) * tough;
    expect(costs).toBeLessThan(90);
    expect(b.damage).toBeCloseTo(costs, 9);
  }
});

test("a tank that the police drive into still rolls over them, and that costs them a quarter of it", () => {
  const { town, drives, make, owns, provoked } = start();
  const tank = drives("army-tank", 0.6, 1);
  const car = make("merrow", 0.6, -9);
  Object.assign(car, beside(tank, (tank.long + car.long) / 2 - 0.1));
  owns.mockImplementation((c) => c === car);
  let hard = 0;
  town.meet(tank, car, (much) => {
    hard = much;
  });
  expect(provoked).not.toHaveBeenCalled();
  expect(car.damage).toBeCloseTo(harm(hard, car.mass, tank.mass) * 0.25 * 2.5, 9);
});

test("who drives into the police provokes them, and who is hit by them does not", () => {
  for (const dir of TURNS) {
    const { town, me, make, drives, owns, provoked } = start();
    const tries = (own: number, theirs: number, seated = true, police = true) => {
      provoked.mockClear();
      me.hero.car = null;
      owns.mockImplementation((car) => police && car !== me.hero.car);
      const a = (seated ? drives : make)("merrow", dir, own);
      const b = make("merrow", dir, -theirs, beside(a, 4.5, 0.3));
      let hard = 0;
      town.meet(a, b, (much) => {
        hard = much;
      });
      expect(hard).toBeCloseTo(own + theirs, 9);
      const full = harm(hard, b.mass, a.mass);
      return [provoked.mock.calls.map(([, car]) => car === b), full && b.damage / full];
    };
    // How fast it goes to the middle of the other one, that is a bit to its side.
    const part = 4.5 / Math.hypot(4.5, 0.3);
    const [hit, quarter] = [
      [[true], near6(1)],
      [[], near6(0.25)],
    ];
    expect(tries(4.1 / part, 1)).toEqual(hit);
    expect(tries(3.9 / part, 1)).toEqual(quarter);
    expect(tries(10, 7.6)).toEqual(hit);
    expect(tries(10, 7.8)).toEqual(quarter);
    expect(tries(10, 0, false)).toEqual([[], near6(1)]);
    expect(tries(10, 7.8, true, false)).toEqual([[], near6(1)]);
    expect(tries(3.9 / part, 1)[0]).toEqual([]);
    // A nudge is no crash, whoever it was: between that and a blow it takes a quarter, and that is nothing here.
    owns.mockReturnValue(true);
    expect(provoked).not.toHaveBeenCalled();
  }
});

test("a nudge against a patrol car is nothing, and a blow counts from three metres per second on", () => {
  const { town, drives, make, owns, provoked } = start();
  owns.mockReturnValue(true);
  // The other one drives away from it, so the blow is much less than its own speed.
  for (const [hard, many] of [
    [2.9, 0],
    [3.1, 1],
  ] as const) {
    const a = drives("merrow", 0.6, 12);
    const b = make("merrow", 0.6, 12 - hard, beside(a, 4.5));
    town.meet(a, b, () => {});
    expect(provoked).toHaveBeenCalledTimes(many);
  }
});

test("who rides a bike falls off, close by, and slides the way of the blow", () => {
  for (const dir of TURNS) {
    const { town, flow, make, letOut, splash } = start();
    const hit = vi.spyOn(flow.people, "hit").mockReturnValue(true);
    const rider = { x: 5, y: 6, low: 1.25 } as never;
    letOut.mockReturnValue(rider);
    const tries = (name: string, v: number, theirs = 0) => {
      const a = make("merrow", dir, v);
      const b = make(name, dir + 0.4, theirs, beside(a, 3));
      for (const spy of [hit, letOut, splash]) spy.mockClear();
      let hard = 0;
      town.meet(a, b, (much) => {
        hard = much;
      });
      return { a, b, hard };
    };
    expect(tries("merrow", 9).hard).toBeGreaterThan(2);
    expect(letOut).not.toHaveBeenCalled();
    for (const [v, falls] of [
      // The bike drives on before it at one metre per second, a bit aside.
      [2.8, false],
      [3.2, true],
      [8, true],
      [30, true],
    ] as const) {
      const { a, b, hard } = tries("gravelgrin", v, 1);
      expect(hard > 2).toBe(falls);
      if (v < 4) expect(Math.abs(hard - 2)).toBeLessThan(0.5);
      if (!falls) {
        expect(letOut).not.toHaveBeenCalled();
        continue;
      }
      expect(letOut.mock.calls).toEqual([[b, false]]);
      const [wx, wy] = [a.vx * 0.9 + b.vx * 0.3, a.vy * 0.9 + b.vy * 0.3];
      const fast = Math.hypot(wx, wy);
      expect(fast > 11).toBe(v === 30);
      const less = Math.min(1, 11 / fast);
      expect(hit.mock.calls).toEqual([[rider, near6(wx * less), near6(wy * less)]]);
      expect(splash.mock.calls).toEqual([[5, 6, a.vx, a.vy, 1.25]]);
    }
    // Nobody sat on it.
    letOut.mockReturnValue(null);
    tries("gravelgrin", 9);
    expect([letOut.mock.calls.length, hit.mock.calls, splash.mock.calls]).toEqual([1, [], []]);
    // Who rides a bike into a car stays on it: only who is hit falls off.
    letOut.mockClear();
    const bike = make("gravelgrin", dir, 9);
    const hurt = vi.fn();
    town.meet(bike, make("merrow", dir, 0, beside(bike, 3)), hurt);
    expect(hurt.mock.calls[0]?.[0]).toBeGreaterThan(2);
    expect(letOut).not.toHaveBeenCalled();
  }
});

test("one that is pushed against a wall cannot give way, so whatever pushed it stops there", () => {
  // Also right along the map: then only one of its two numbers changes.
  for (const dir of [...TURNS, 0, Math.PI / 2]) {
    for (const [seated, what, stuck, behind] of [
      [true, {}, true, false],
      [false, {}, true, false],
      [false, { bar: true }, false, false],
      [false, { low: true }, false, false],
      // Behind the one that does not count there is one that does.
      [false, { bar: true }, true, true],
      [false, { low: true }, true, true],
    ] as const) {
      const { town, drives, make, mine, street, nearTo } = start();
      const a = (seated ? drives : make)("cratewell", dir, 9);
      const b = make("merrow", dir, 0, { h: 0.5 });
      Object.assign(b, beside(a, (a.long + b.long) / 2 - 0.1));
      const wall = across(b, 0.01);
      const next = behind ? wall : { ...wall, x: wall.x + 300 };
      const [p, q] = [copy(a), copy(b)];
      let hard = collide(p, q);
      const pushed = { x: q.x, y: q.y };
      if (stuck) {
        // The other wall can be far away, so the last one says nothing about the first.
        collide(q, wall);
        hard = Math.max(hard, collide(p, { ...q, ...STILL }));
      }
      (seated ? mine : street).walls.push({ ...wall, ...what }, next);
      const hurt = vi.fn();
      town.meet(a, b, hurt);
      expect([moves(a), moves(b)]).toEqual([moves(p), moves(q)]);
      expect(hurt.mock.calls).toEqual([[hard, b.mass]]);
      expect((seated ? mine : street).wallsAt).toHaveBeenCalledWith(0.5);
      if (!seated) expect(nearTo).toHaveBeenCalledWith(pushed.x, pushed.y);
      // It stopped as good as dead, and did not drive on through it.
      expect(Math.hypot(a.vx, a.vy) < 3).toBe(stuck);
    }
  }
});

test("a wall does not hold who drives, nor one that did not move, and without anybody around nobody knows of it", () => {
  const { town, me, make, street, nearTo } = start();
  const tries = (theirs: number, ahead = 0.1) => {
    const a = make("cratewell", 0.6, 9);
    const b = make("merrow", 0.6, 0, { mass: theirs });
    Object.assign(b, beside(a, (a.long + b.long) / 2 - ahead));
    street.walls.splice(0, 9, across(b, 0.01));
    street.wallsAt.mockClear();
    return { a, b };
  };
  const seated = tries(1450);
  me.hero.car = seated.b;
  town.meet(seated.a, seated.b, () => {});
  expect(street.wallsAt).not.toHaveBeenCalled();
  me.hero.car = null;
  const fixed = tries(0);
  town.meet(fixed.a, fixed.b, () => {});
  expect(street.wallsAt).not.toHaveBeenCalled();
  nearTo.mockReturnValue(null);
  const alone = tries(1450);
  const [p, q] = [copy(alone.a), copy(alone.b)];
  collide(p, q);
  town.meet(alone.a, alone.b, () => {});
  expect([moves(alone.a), moves(alone.b)]).toEqual([moves(p), moves(q)]);
});

test("a hard blow from the side tips over what is high, whichever of the two that is", () => {
  for (const dir of TURNS) {
    for (const turned of [false, true]) {
      const { town, make } = start();
      // One goes straight into the side of the other one, and that is the high one.
      const goes = make("cratewell", dir, 14, { heft: null });
      const high = make("oxbow", dir + Math.PI / 2, 3);
      Object.assign(high, beside(goes, (goes.long + high.wide) / 2 - 0.1));
      const [a, b] = turned ? [high, goes] : [goes, high];
      const [p, q] = [copy(a), copy(b)];
      collide(p, q);
      crashTips(p, p.vx - a.vx, p.vy - a.vy);
      crashTips(q, q.vx - b.vx, q.vy - b.vy);
      town.meet(a, b, () => {});
      expect([a.heft, b.heft]).toEqual([p.heft, q.heft]);
      expect([a.vh, b.vh]).toEqual([p.vh, q.vh]);
      expect(high.heft).not.toBeNull();
    }
  }
});

test("what tips over does that by all that its speed changed, so also by the wall behind the other one", () => {
  for (const dir of TURNS) {
    const { town, make, street } = start();
    // It slides sideways into a car that stands right before a wall.
    const slides = { vx: -Math.sin(dir) * 9, vy: Math.cos(dir) * 9 };
    const a = make("oxbow", dir, 0, slides);
    const b = make("merrow", dir);
    Object.assign(b, beside(a, 0, (a.wide + b.wide) / 2 - 0.1));
    const wall = { ...beside(b, 0, b.wide / 2 + 0.5), dir, long: 30, wide: 1, ...STILL };
    street.walls.push(wall);
    const [p, q] = [copy(a), copy(b)];
    collide(p, q);
    const early = copy(p);
    crashTips(early, early.vx - a.vx, early.vy - a.vy);
    collide(q, wall);
    collide(p, { ...q, ...STILL });
    crashTips(p, p.vx - a.vx, p.vy - a.vy);
    town.meet(a, b, () => {});
    expect(a.heft).toEqual(p.heft);
    expect(a.heft).not.toBeNull();
    expect(a.heft).not.toEqual(early.heft);
  }
});

test("a trailer counts too, that of the one and that of the other, and the hardest blow is what they feel", () => {
  for (const dir of TURNS) {
    const { town, make } = start();
    const lorry = make("goliard", dir);
    hang(lorry, "box", dir);
    const trailer = lorry.trailer as Box;
    const swings = { vx: -Math.sin(dir) * 6, vy: Math.cos(dir) * 6 };
    Object.assign(trailer, swings);
    const car = make("merrow", dir, 0, beside(trailer, -4, (trailer.wide + 1.85) / 2 - 0.1));
    const [p, q] = [copy(lorry), copy(car)];
    expect(collide(p, q)).toBe(0);
    const hard = collideTrailer(p, q);
    const hurt = vi.fn();
    town.meet(lorry, car, hurt);
    expect(hurt.mock.calls).toEqual([[hard, car.mass]]);
    expect([moves(lorry), moves(trailer), moves(car)]).toEqual([
      ...[moves(p), moves(p.trailer as Box), moves(q)],
    ]);
    // And the other way round: a car drives into the side of the trailer.
    Object.assign(trailer, { vx: 0, vy: 0 });
    const goes = make("merrow", dir - Math.PI / 2, 8);
    Object.assign(goes, beside(trailer, 2, trailer.wide / 2 + goes.long / 2 - 0.1));
    const [r, s] = [copy(goes), copy(lorry)];
    expect(collide(r, s)).toBe(0);
    const other = collide(r, s.trailer as Box);
    expect(other).toBeGreaterThan(7);
    hurt.mockClear();
    town.meet(goes, lorry, hurt);
    expect(hurt.mock.calls).toEqual([[other, lorry.mass]]);
    expect([moves(goes), moves(trailer)]).toEqual([moves(r), moves(s.trailer as Box)]);
  }
});

test("a lorry and its trailer that are both hit are one blow, as hard as the hardest of the two", () => {
  for (const dir of TURNS) {
    for (const lorryFirst of [true, false]) {
      const { town, make } = start();
      const lorry = make("goliard", dir);
      // The trailer swings out a bit, and what comes from that side is so long that it slides into both of them.
      hang(lorry, "box", dir - 0.1);
      const slides = { vx: Math.sin(dir) * 8, vy: -Math.cos(dir) * 8 };
      const at = beside(lorry, -4, lorry.wide / 2 + 0.8);
      const bar = make("merrow", dir, 0, { ...at, long: 16, ...slides });
      const [a, b] = lorryFirst ? [lorry, bar] : [bar, lorry];
      const [p, q] = [copy(a), copy(b)];
      const first = collide(p, q);
      const second = lorryFirst ? collideTrailer(p, q) : collide(p, q.trailer as Box);
      expect(Math.min(first, second)).toBeGreaterThan(0.5);
      const hurt = vi.fn();
      town.meet(a, b, hurt);
      expect(hurt.mock.calls).toEqual([[Math.max(first, second), b.mass]]);
    }
  }
});

// --- Boats ---

test("two boats slide away over the water, and a boat against something else does not", () => {
  for (const dir of TURNS) {
    for (const [first, second, how] of [
      ["splashback", "splashback", ON_WATER],
      ["splashback", "merrow", undefined],
      ["merrow", "splashback", undefined],
    ] as const) {
      const { town, make } = start();
      const a = make(first, dir, 7);
      const b = make(second, dir + 0.8, 0);
      Object.assign(b, beside(a, (a.long + b.wide) / 2, 0.7));
      const [p, q] = [copy(a), copy(b)];
      const hard = collide(p, q, how);
      expect(hard).toBeGreaterThan(4.5);
      town.meet(a, b, () => {});
      expect([moves(a), moves(b)]).toEqual([moves(p), moves(q)]);
      const costs = (how ? harmAfloat : harm)(hard, b.mass, a.mass);
      expect(b.damage).toBeCloseTo(costs, 9);
    }
  }
});

test("a boat that is hit loses its hold on the water, the lightest one most, and who is on deck falls in", () => {
  const { town, make, fallsIn } = start();
  const tries = (
    hard: number,
    [one, two]: [number, number],
    [here, there] = [2, 2],
    car = false,
  ) => {
    const floats = () => ({ float: { slips: 0 } as never });
    const a = make("splashback", 0.6, hard, { mass: one, mates: here, ...floats() });
    const b = make(car ? "merrow" : "splashback", 0.6, 0, { mass: two, mates: there, ...floats() });
    Object.assign(b, beside(a, (a.long + b.long) / 2 - 0.1));
    fallsIn.mockClear();
    town.meet(a, b, () => {});
    const slips = [a, b].map((c) => (c.float as unknown as { slips: number }).slips);
    return {
      slips,
      fell: fallsIn.mock.calls.map(([c, much]) => [c === a ? "a" : "b", near6(much)]),
    };
  };
  const { slips } = tries(4, [1000, 3000]);
  expect(slips).toEqual([near6(4 * 0.32 * 0.75), near6(4 * 0.32 * 0.25)]);
  // As heavy as each other: then it is how hard it was.
  expect(tries(2.1, [1800, 1800]).fell).toEqual([]);
  expect(tries(2.3, [1800, 1800]).fell).toEqual([
    ["a", near6(2.3)],
    ["b", near6(2.3)],
  ]);
  // One that is much heavier does not make it harder than it was.
  expect(tries(2.1, [1000, 3000]).fell).toEqual([]);
  // Nobody on a big one falls over because of a small one: a quarter of the weight is half of the blow.
  expect(tries(4.3, [1000, 3000]).fell).toEqual([["a", near6(4.3)]]);
  expect(tries(4.5, [1000, 3000]).fell).toEqual([
    ["a", near6(4.5)],
    ["b", near6(4.5)],
  ]);
  expect(tries(9, [1800, 1800], [0, 1]).fell).toEqual([["b", near6(9)]]);
  // A car does not do that to a boat.
  expect(tries(9, [1800, 1800], [2, 2], true)).toEqual({ slips: [0, 0], fell: [] });
  // One that has nothing of the water yet, and nobody who is counted.
  const [a, b] = [make("splashback", 0.6, 9), make("splashback", 0.6)];
  Object.assign(b, beside(a, a.long - 0.1));
  fallsIn.mockClear();
  town.meet(a, b, () => {});
  expect(fallsIn).not.toHaveBeenCalled();
  expect(b.damage).toBeGreaterThan(0);
});

test("who is on deck feels how hard the two boats hit, and not how hard the quay behind them was", () => {
  const { town, make, street, fallsIn } = start();
  // The first one is hardly faster. But the second one cannot go on, so the first stops there as well.
  const a = make("splashback", 0.6, 9, { mates: 2 });
  const b = make("splashback", 0.6, 8, { mates: 2 });
  Object.assign(b, beside(a, a.long - 0.1));
  street.walls.push(across(b, 0.01));
  const hurt = vi.fn();
  town.meet(a, b, hurt);
  expect(hurt.mock.calls[0]?.[0]).toBeGreaterThan(5);
  expect(fallsIn).not.toHaveBeenCalled();
});

// --- A train, a blow with something in the hand, and a scratch ---

test("a train takes a car along, and glass flies when that is hard", () => {
  const { town, flow, make, flash } = start();
  const car = make("merrow", 0.6);
  expect(town.rammed(car)).toBe(0);
  const over = vi.fn((..._: unknown[]) => ({ vx: 0, vy: 0, high: 0 }));
  town.trains = { over } as never;
  for (const [v, many] of [
    [3.9, 0],
    [4.1, 1],
  ] as const) {
    Object.assign(car, { vx: 0, vy: 0 });
    over.mockReturnValue({ vx: v * 0.6, vy: v * 0.8, high: 0 });
    expect(town.rammed(car)).toBeCloseTo(v, 9);
    expect(flash).toHaveBeenCalledTimes(many);
  }
  expect(flash).toHaveBeenCalledWith("glass", car.x, car.y);
  expect(over.mock.calls[0]?.[2]).toBe(flow.time);
  expect(Math.hypot(car.vx, car.vy)).toBeGreaterThan(4);
});

test("somebody beats a car: it rocks, light ones most, and it knows who did it", () => {
  const { town, me, make, flash, upset, provoked } = start();
  for (const [name, mass, push, armour] of [
    ["merrow", 1000, 0.09, 1],
    ["merrow", 440, 0.2, 1],
    ["merrow", 460, 90 / 460, 1],
    ["patrol-van", 2400, 90 / 2400, 0.5],
  ] as const) {
    const car = make(name, 0.6, 0, { mass, damage: 10, vx: 1, vy: 2 });
    town.dent(car, 12, 5, -7, me);
    expect([car.vx, car.vy]).toEqual([near6(1 + 5 * push), near6(2 - 7 * push)]);
    expect(car.damage).toBeCloseTo(10 + 12 * armour, 9);
    expect(car.by).toBe(me);
  }
  // Nobody did this one, so the last one who did something is not blamed for it.
  const old = make("merrow", 0.6, 0, { damage: 95, by: OTHER });
  town.dent(old, 12, 0, 0, null);
  expect([old.damage, old.by]).toEqual([100, null]);
  expect(provoked).not.toHaveBeenCalled();
  // Glass only from something hard.
  flash.mockClear();
  town.dent(old, 2.9, 0, 0, null);
  expect(flash).not.toHaveBeenCalled();
  town.dent(old, 3, 0, 0, null);
  expect(flash.mock.calls).toEqual([["glass", old.x, old.y]]);
  upset.mockClear();
  town.dent(old, 3, 0, 0, null);
  expect(upset).not.toHaveBeenCalled();
});

test("whoever sits in the car hears of it, the police too, and a friend is spared without friendly fire", () => {
  const { town, me, make, upset, provoked, owns } = start();
  const car = make("merrow");
  const shoots = vi.spyOn(me, "shoots", "get");
  for (const armed of [true, false]) {
    shoots.mockReturnValue(armed);
    town.dent(car, 5, 0, 0, me);
    expect(upset).toHaveBeenLastCalledWith(car, me, 5, armed);
  }
  expect(provoked).not.toHaveBeenCalled();
  owns.mockImplementation((c) => c === car);
  town.dent(car, 5, 0, 0, me);
  expect(provoked.mock.calls).toEqual([[me, car]]);
  const spares = vi.spyOn(town, "spares").mockReturnValue(true);
  const before = { ...car };
  for (const spy of [provoked, upset]) spy.mockClear();
  town.dent(car, 5, 3, 3, me);
  expect(spares).toHaveBeenCalledWith(car, me);
  expect(car).toEqual(before);
  expect([provoked.mock.calls, upset.mock.calls]).toEqual([[], []]);
});

test("who is hit and stays up shouts, and bleeds a little", () => {
  const { town, flash, show } = start();
  town.nick(1, 2, 3, 4, 5);
  expect(flash.mock.calls).toEqual([["shout", 1, 2]]);
  expect(show.mock.calls).toEqual([[{ kind: "nick", x: 1, y: 2, h: 5, vx: 3, vy: 4 }]]);
});
