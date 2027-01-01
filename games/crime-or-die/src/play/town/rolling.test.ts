/**
 * Coming down, and rolling out with nobody at the wheel, on the town alone: how much a landing costs, when a car stands still for good, and
 * what it still runs into. Everything is right before or right behind the point where it begins to count. How the springs work is in
 * `drive/heft.test.ts`, and how the ground goes in `play/height.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { type Box, collide, drive, HANDS_OFF, hang, harm, STEP } from "../../drive/car";
import { giveHeft, type Heft, heave } from "../../drive/heft";
import { CARGO, type Rgb, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Loose } from "../loose";
import type { Nearby } from "../nearby";
import { policeTown } from "../testpolice";
import { PLAIN, testSpot } from "../testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const RED: Rgb = [200, 60, 50];
const TURNS = [0.6, 2.2, -1.9];
const FLAT = { z: 0, gx: 0, gy: 0 };
const STILL = { vx: 0, vy: 0, spin: 0, mass: 0 } as const;
const near6 = (n: number) => expect.closeTo(n, 6);
const moves = ({ x, y, dir, vx, vy, spin }: Box) => ({ x, y, dir, vx, vy, spin });
const beside = (o: { x: number; y: number; dir: number }, a: number, b = 0) => ({
  x: o.x + Math.cos(o.dir) * a - Math.sin(o.dir) * b,
  y: o.y + Math.sin(o.dir) * a + Math.cos(o.dir) * b,
});

/** One for all tests, as in `crashing.test.ts`. */
const TOWN = policeTown(city, HERE);

/** Flat ground, nobody around but the player, and a town that writes down what it is asked. As new every time. */
function start() {
  vi.restoreAllMocks();
  const { town, me, flow } = TOWN;
  Object.assign(town, { now: 50, grip: 1 });
  town.loose.length = 0;
  town.trailers.length = 0;
  flow.bodies = [];
  flow.people.walkers.length = 0;
  me.shake = 0;
  Object.assign(me.hero, { car: null, x: HERE.x, y: HERE.y });
  const walls: object[] = [];
  const wallsAt = vi.fn((_h: number) => walls);
  Object.assign(me, { near: { carts: [], kerbs: [], wallsAt } as unknown as Nearby });
  const nothing = () => {};
  const spies = {
    at: vi.spyOn(town.floors, "at").mockReturnValue(FLAT),
    flies: vi.spyOn(town.floors, "flies").mockReturnValue(false),
    settle: vi.spyOn(town.floors, "settle").mockReturnValue(0),
    ping: vi.spyOn(town.mess, "ping").mockImplementation(nothing),
    noise: vi.spyOn(town.mess, "noise").mockImplementation(nothing),
    flash: vi.spyOn(town, "flash").mockImplementation(nothing),
    crush: vi.spyOn(town, "crush").mockImplementation(nothing),
    crash: vi.spyOn(town, "crash").mockImplementation(nothing),
    remove: vi.spyOn(town, "remove").mockImplementation(nothing),
    stays: vi.spyOn(town, "stays").mockReturnValue(false),
    drifts: vi.spyOn(town.systems.boats, "drifts").mockImplementation(nothing),
    sails: vi.spyOn(town.systems.boats, "sails").mockImplementation(nothing),
    goesUnder: vi.spyOn(town.systems.boats, "goesUnder").mockImplementation(nothing),
    floats: vi.spyOn(town.depths, "floats").mockImplementation(nothing),
    bumped: vi.spyOn(me, "bumped").mockImplementation(nothing),
  };
  const make = (name: string, dir = 0.6, v = 0, more: Partial<Loose> = {}): Loose => {
    const car = town.free(vehicleOf(name), RED, 0.5, HERE.x, HERE.y, dir);
    const drives = { vx: Math.cos(dir) * v, vy: Math.sin(dir) * v };
    return Object.assign(car, { driven: false, aboard: [], idle: 0, vh: 0 }, drives, more);
  };
  const seat = (car: Loose) => {
    me.hero.car = car;
    return car;
  };
  return { ...TOWN, ...spies, walls, wallsAt, make, seat };
}

// --- Coming down ---

test("a landing from five metres per second on costs something, and from nine on a lot more", () => {
  const { town, me, make, seat, settle } = start();
  for (const [hard, before, costs] of [
    [4.9, 10, 0],
    [6.4, 10, harm(6.4 * 0.8, 1450, 0) * 0.5],
    [8.9, 10, harm(8.9 * 0.8, 1450, 0) * 0.5],
    [10, 10, harm(8, 1450, 0) * 0.5 + 5],
    [13, 10, harm(13 * 0.8, 1450, 0) * 0.5 + 40],
    [13, 95, 5],
  ] as const) {
    for (const driven of [true, false]) {
      const car = make("merrow", 0.6, 3, { damage: before });
      me.hero.car = null;
      if (driven) seat(car);
      settle.mockReturnValue(hard);
      town.land(car, 7, 8);
      expect(settle).toHaveBeenLastCalledWith(car, 7, 8);
      expect(car.damage).toBeCloseTo(before + costs, 9);
    }
  }
});

test("who sits in it feels a landing: the hardest one counts, and never more than half", () => {
  const { town, me, make, seat, settle } = start();
  const car = seat(make("merrow"));
  for (const [hard, before, after] of [
    [4.9, 0, 0],
    [5.1, 0, 5.1 * 0.03],
    [5.1, 0.4, 0.4],
    [20, 0.1, 0.5],
    [20, 0.6, 0.6],
  ] as const) {
    me.shake = before;
    settle.mockReturnValue(hard);
    town.land(car, 0, 0);
    expect(me.shake).toBeCloseTo(after, 9);
  }
});

test("without a driver it falls on what is below it, from six metres per second on", () => {
  const { town, make, seat, settle, crush } = start();
  const car = make("merrow");
  settle.mockReturnValue(5.9);
  town.land(car, 0, 0);
  expect(crush).not.toHaveBeenCalled();
  settle.mockReturnValue(6.1);
  town.land(car, 0, 0);
  expect(crush.mock.calls).toEqual([[car, 6.1]]);
  seat(car);
  town.land(car, 0, 0);
  expect(crush).toHaveBeenCalledTimes(1);
});

test("a trailer comes down with its lorry", () => {
  const { town, make, settle } = start();
  const car = make("goliard");
  hang(car, "box", 0.6);
  settle.mockImplementation((o) => {
    o.h = 2.5;
    return 0;
  });
  town.land(car, 0, 0);
  expect(car.trailer).toMatchObject({ h: 2.5 });
  car.trailer = null;
  town.land(car, 0, 0);
  expect(car.trailer).toBeNull();
});

/** Into the side of something where no ground is: then the blow is exactly as hard as it goes. */
const into = (all: ReturnType<typeof start>, car: Loose, hard: number) => {
  all.at.mockReturnValue(null);
  Object.assign(car, { vx: Math.cos(1) * hard, vy: Math.sin(1) * hard, heft: null });
  all.town.heave(car, () => {});
};

test("its roof or its side on the street, from three metres per second on: damage, sparks, and glass from five on", () => {
  const all = start();
  const { me, make, bumped, flash, ping, noise } = all;
  for (const [hard, before, costs, shakes] of [
    [2.9, 10, 0, 0.02],
    [3.1, 10, 0, 3.1 * 0.05],
    [4.9, 10, 0, 4.9 * 0.05],
    [5.1, 10, harm(5.1 * 0.8, 1450, 0) * 0.5, 5.1 * 0.05],
    [9, 10, harm(9 * 0.8, 1450, 0) * 0.5, 9 * 0.05],
    [16, 95, 5, 0.5],
  ] as const) {
    for (const spy of [bumped, flash, ping, noise]) spy.mockClear();
    const car = make("merrow", 0.6, 0, { damage: before, h: 1.25 });
    me.hero.car = car;
    me.shake = 0.02;
    into(all, car, hard);
    expect(car.damage).toBeCloseTo(before + costs, 9);
    expect(me.shake).toBeCloseTo(shakes, 9);
    const at = [car.x, car.y];
    const felt = hard > 3;
    expect(bumped.mock.calls).toEqual(felt ? [[near6(hard)]] : []);
    expect(ping.mock.calls).toEqual(felt ? [[...at, car.h]] : []);
    expect(noise.mock.calls).toEqual(felt ? [["scrape", ...at, 1, car.h]] : []);
    expect(flash.mock.calls).toEqual(hard > 5 ? [["glass", ...at]] : []);
  }
  // A blow before this one was harder.
  const car = make("merrow");
  me.hero.car = car;
  me.shake = 0.4;
  into(all, car, 4);
  expect(me.shake).toBe(0.4);
  // Nobody in it: it breaks just the same.
  me.hero.car = null;
  bumped.mockClear();
  into(all, car, 9);
  expect(car.damage).toBeGreaterThan(0);
  expect([bumped.mock.calls, me.shake]).toEqual([[], 0.4]);
});

test("who drives a car is asked of the town, because a page knows that in another way", () => {
  const all = start();
  const { town, me, make, settle, crush, bumped } = all;
  const [car, other] = [make("merrow"), make("merrow", 0.6, 0, beside({ ...HERE, dir: 0.6 }, 4.6))];
  const driverOf = vi.spyOn(town, "driverOf").mockReturnValue(me);
  settle.mockReturnValue(7);
  town.land(car, 0, 0);
  expect(crush).not.toHaveBeenCalled();
  expect(me.shake).toBeCloseTo(7 * 0.03, 9);
  into(all, car, 4);
  expect(bumped).toHaveBeenCalledTimes(1);
  driverOf.mockImplementation((c) => (c === other ? me : null));
  settle.mockReturnValue(0);
  const before = moves(other);
  town.roll(Object.assign(car, { ...HERE, vx: 7, vy: 5, heft: null }));
  expect(moves(other)).toEqual(before);
});

test("the sparks are asked of the town, because the device of the owner has none", () => {
  const all = start();
  const grinds = vi.spyOn(all.town, "grinds").mockImplementation(() => {});
  const car = all.make("merrow");
  into(all, car, 4);
  expect(grinds.mock.calls).toEqual([[car]]);
  expect(all.ping).not.toHaveBeenCalled();
});

test("in the air it keeps the weight it has, and on its wheels the driving goes on; a landing is one too", () => {
  const { town, make, at, crush } = start();
  const car = make("merrow", 0.6, 5, { vh: -8 });
  const f = Object.assign(giveHeft(car), { air: 0.2 });
  const own = { ...car, heft: { ...f } };
  const go = vi.fn();
  const { landed } = heave(own, own.heft as Heft, () => FLAT, go);
  expect(landed).toBeCloseTo(8, 9);
  const goes = vi.fn();
  town.heave(car, goes);
  expect([go.mock.calls.length, goes.mock.calls.length]).toEqual([1, 1]);
  expect(car.heft).toBe(f);
  expect([car.heft, moves(car), car.h]).toEqual([own.heft, moves(own), own.h]);
  expect(crush.mock.calls).toEqual([[car, landed]]);
  expect(car.damage).toBeCloseTo(harm(landed * 0.8, car.mass, 0) * 0.5, 9);
  // Which ground it is depends on where it is, and how high.
  const [x, y, h] = at.mock.calls[0] ?? [];
  expect(Math.hypot((x as number) - car.x, (y as number) - car.y)).toBeLessThan(3);
  expect(Math.hypot((x as number) - car.x, (y as number) - car.y)).toBeGreaterThan(0.5);
  expect(Math.abs(h as number)).toBeLessThan(1);
});

test("whoever lies on their roof rolls it back the way they steer, and otherwise it just lies there", () => {
  const { town, make } = start();
  const rolls = (steers?: number) => {
    const car = make("merrow", 0.6, 0, { h: 0 });
    // Upside down, and a moment without wheels on the ground.
    Object.assign(giveHeft(car, [0, Math.cos(0.3), Math.sin(0.3), 0]), { air: 0.5 });
    if (steers === undefined) town.heave(car, () => {});
    else town.heave(car, () => {}, steers);
    return car.heft?.rolls;
  };
  expect([rolls(1), rolls(-1), rolls(0), rolls()]).toEqual([1, -1, 0, 0]);
});

// --- Friction ---

test("it slows down along its way, more to its side, and turns less and less", () => {
  for (const dir of TURNS) {
    const { town } = start();
    town.grip = 0.6;
    for (const [along, side, spin] of [
      [9, 4, 1.2],
      [-9, -4, -1.2],
      [9, -4, 1.2],
    ] as const) {
      const c = [Math.cos(dir), Math.sin(dir)] as const;
      const v = (a: number, b: number) => ({ vx: c[0] * a - c[1] * b, vy: c[1] * a + c[0] * b });
      const box = { x: 5, y: 6, dir, long: 4, wide: 2, mass: 1, spin, ...v(along, side) };
      town.slide(box, 7);
      const after = v(
        along - Math.sign(along) * 3.5 * STEP,
        side - Math.sign(side) * 14 * 0.6 * STEP,
      );
      const turns = spin * Math.exp(-1.6 * STEP) - Math.sign(spin) * 1.5 * STEP;
      expect(moves(box)).toEqual({
        ...{ vx: near6(after.vx), vy: near6(after.vy), spin: near6(turns) },
        ...{ x: near6(5 + after.vx * STEP), y: near6(6 + after.vy * STEP) },
        dir: near6(dir + turns * STEP),
      });
    }
  }
});

test("what is nearly still stands still, and does not begin to go back", () => {
  const { town } = start();
  // Right below what one step takes: 3.5 along, 14 to the side and 1.5 of turning, for each second.
  const box = { x: 5, y: 6, dir: 0, long: 4, wide: 2, mass: 1, ...{ vx: 0.05, vy: -0.2 } };
  const all = { ...box, spin: 0.02 };
  town.slide(all, 7);
  expect([all.vx, all.vy, all.spin].map(Math.abs)).toEqual([0, 0, 0]);
  expect([all.x, all.y, all.dir]).toEqual([5, 6, 0]);
  // In the air nothing slows it down but the turning.
  const flies = { ...box, vx: 9, vy: 4, spin: 0 };
  town.slide(flies, 0);
  expect([flies.vx, flies.vy]).toEqual([9, 4]);
});

// --- With nobody at the wheel ---

test("what stood still for long and is far from everybody goes, but not what has to stay", () => {
  const { town, flow, make, remove, stays, settle } = start();
  const tries = (away: number, idle: number, stay = false) => {
    remove.mockClear();
    settle.mockClear();
    stays.mockReturnValue(stay);
    const car = make("merrow", 0.6, 5, { x: HERE.x + away, idle });
    town.roll(car);
    // Gone or rolled on, and never both.
    expect(settle).toHaveBeenCalledTimes(1 - remove.mock.calls.length);
    if (remove.mock.calls.length) expect(remove).toHaveBeenCalledWith(car);
    return remove.mock.calls.length > 0;
  };
  expect(tries(262, 21)).toBe(true);
  expect(tries(258, 21)).toBe(false);
  // The time of this step counts already.
  expect(tries(262, 20 - STEP / 2)).toBe(true);
  expect(tries(262, 20 - STEP * 1.5)).toBe(false);
  expect(tries(262, 21, true)).toBe(false);
  // With nobody there at all it is far from everybody.
  vi.spyOn(town, "closest").mockReturnValue(null);
  expect(tries(0, 21)).toBe(true);
  expect(flow.bodies).toEqual([]);
});

test("every step without a driver counts, whether it stands still, rolls, floats or goes down", () => {
  const { town, make } = start();
  for (const [name, v, more] of [
    ["merrow", 0, {}],
    ["merrow", 9, {}],
    ["merrow", 9, { wild: true }],
    ["merrow", 0, { sunk: 0.1 }],
    ["splashback", 0, {}],
    ["splashback", 9, {}],
  ] as const) {
    const car = make(name, 0.6, v, { idle: 3, ...more });
    town.roll(car);
    expect(car.idle).toBeCloseTo(3 + STEP, 9);
  }
});

test("a container that floats goes with the wind, and a car in the water goes down", () => {
  const { town, make, drifts, floats, settle, sails } = start();
  const [box] = CARGO;
  const dry = make(box?.name ?? "", 0.6, 0, { h: 0 });
  town.roll(dry);
  expect(drifts).not.toHaveBeenCalled();
  const wet = make(box?.name ?? "", 0.6, 5, { h: -0.6 });
  town.roll(wet);
  expect(drifts.mock.calls).toEqual([[wet]]);
  const sunk = make("merrow", 0.6, 5, { sunk: 0.1 });
  town.roll(sunk);
  expect(floats.mock.calls).toEqual([[sunk]]);
  expect([settle.mock.calls, sails.mock.calls, drifts.mock.calls.length]).toEqual([[], [], 1]);
});

test("a boat glides on until it is slow, and then the wind has it; a wreck also goes down", () => {
  const { town, make, drifts, sails, goesUnder, settle } = start();
  const tries = (name: string, v: number, more: Partial<Loose> = {}) => {
    for (const spy of [drifts, sails, goesUnder]) spy.mockClear();
    const boat = make(name, 0.6, v, more);
    town.roll(boat);
    expect(sails.mock.calls).toEqual(sails.mock.calls.map(() => [boat, HANDS_OFF]));
    for (const spy of [drifts, goesUnder])
      expect(spy.mock.calls.flat()).toEqual(spy.mock.calls.map(() => boat));
    const what = [sails, drifts, goesUnder].map((spy) => spy.mock.calls.length);
    return { what, speed: [boat.vx, boat.vy, boat.spin].map(Math.abs) };
  };
  expect(tries("splashback", 0.75).what).toEqual([1, 0, 0]);
  expect(tries("splashback", 0.6).what).toEqual([0, 1, 0]);
  const wreck = { damage: 100, fuse: -2 };
  expect(tries("splashback", 0.75, wreck).what).toEqual([1, 0, 1]);
  expect(tries("splashback", 0.6, wreck).what).toEqual([0, 1, 1]);
  // A ship is so heavy that it goes on much longer. Once it lies still no wind moves it.
  for (const [v, spin, glides] of [
    [0.06, 0, true],
    [0.04, 0, false],
    [0, 0.024, true],
    [0, -0.024, true],
    [0, 0.018, false],
    [0.04, -0.018, false],
  ] as const) {
    const { what, speed } = tries("debtor", v, { spin });
    expect(what).toEqual([glides ? 1 : 0, 0, 0]);
    if (!glides) expect(speed).toEqual([0, 0, 0]);
  }
  // Nothing of what a car does then.
  expect(settle).not.toHaveBeenCalled();
});

test("a car that is as good as still stands still, but not what falls, flies, or is on its way", () => {
  const { town, make, settle, flies, crash } = start();
  const slide = vi.spyOn(town, "slide");
  const tries = (more: Partial<Loose>, high = false) => {
    slide.mockClear();
    settle.mockClear();
    flies.mockReturnValue(high);
    // One without springs, or one that flies would get its weight.
    const car = make("goliard", 0.6, 0, { wild: true, ...more });
    hang(car, "box", 0.6);
    town.roll(car);
    expect(settle).toHaveBeenCalledTimes(slide.mock.calls.length);
    const stands = slide.mock.calls.length === 0;
    if (stands) expect([car.vx, car.vy, car.spin, car.wild]).toEqual([0, 0, 0, true]);
    return stands;
  };
  expect([tries({ vx: 0.03, vy: 0.03 }), tries({ vx: 0.06 })]).toEqual([true, false]);
  expect([tries({ spin: 0.018 }), tries({ spin: 0.024 }), tries({ spin: -0.024 })]).toEqual([
    ...[true, false, false],
  ]);
  expect([tries({ vh: -0.45 }), tries({ vh: -0.55 }), tries({ vh: 0.6 })]).toEqual([
    true,
    false,
    true,
  ]);
  expect(tries({}, true)).toBe(false);
  expect(crash).not.toHaveBeenCalled();
});

test("on its wheels it needs no weight any more, and on its roof it lies still after a moment", () => {
  const { town, make } = start();
  const heaves = vi.spyOn(town, "heave").mockImplementation(() => {});
  const tries = (heft: Partial<Heft>, more: Partial<Loose> = {}, q?: Heft["q"]) => {
    heaves.mockClear();
    const car = make("merrow", 0.6, 0, more);
    Object.assign(giveHeft(car, q), heft);
    town.roll(car);
    return [heaves.mock.calls.length > 0, car.heft !== null];
  };
  const [stands, lies, moving] = [
    [false, false],
    [false, true],
    [true, true],
  ];
  expect(tries({ still: 0.7, down: 4 })).toEqual(stands);
  expect(tries({ still: 0.7, down: 4 }, { vx: 0.06 })).toEqual(moving);
  const roof: Heft["q"] = [0, 1, 0, 0];
  expect(tries({ still: 0.65, down: 0 }, {}, roof)).toEqual(lies);
  expect(tries({ still: 0.55, down: 0 }, {}, roof)).toEqual(moving);
  // On its roof it can fall as fast as it likes: only how long it is still counts.
  expect(tries({ still: 0.65, down: 0 }, { vh: -2 }, roof)).toEqual(lies);
});

test("what has weight, or gets it in the air, rolls as its springs say, with the friction of the street", () => {
  const { town, make, flies, settle } = start();
  const slide = vi.spyOn(town, "slide").mockImplementation(() => {});
  const heaves = vi.spyOn(town, "heave").mockImplementation((_car, go) => go());
  const tries = (name: string, high: boolean, weight = false) => {
    for (const spy of [slide, heaves, settle]) spy.mockClear();
    flies.mockReturnValue(high);
    const car = make(name, 0.6, 5);
    if (weight) giveHeft(car);
    const { x, y } = car;
    town.roll(car);
    expect(slide.mock.calls).toEqual([[car, expect.any(Number)]]);
    const lands = settle.mock.calls.length > 0;
    if (lands) expect(settle.mock.calls).toEqual([[car, x, y]]);
    else expect(heaves.mock.calls).toEqual([[car, expect.any(Function)]]);
    expect(heaves).toHaveBeenCalledTimes(lands ? 0 : 1);
    return [lands ? "lands" : "heaves", slide.mock.calls[0]?.[1]];
  };
  expect(tries("merrow", false, true)).toEqual(["heaves", 7]);
  expect(tries("merrow", true)).toEqual(["heaves", 7]);
  expect(tries("merrow", false)).toEqual(["lands", 7]);
  // A bike has no springs here. In the air nothing slows it down.
  expect(tries("gravelgrin", true)).toEqual(["lands", 0]);
  expect(tries("gravelgrin", false)).toEqual(["lands", 7]);
});

test("where it was is from before it slid, so a wall in the ground puts it back there", () => {
  const { town, make, settle } = start();
  const car = make("merrow", 0.6, 9);
  const { x, y } = car;
  town.roll(car);
  expect(car.x).not.toBe(x);
  expect(settle.mock.calls).toEqual([[car, x, y]]);
});

test("a lorry pulls its trailer along, with nobody at the wheel", () => {
  const { town, make } = start();
  // It slides aside too, so how much grip it has counts.
  const car = make("goliard", 0.6, 9, { spin: 1.2 });
  car.vy += 7;
  hang(car, "box", 0.9);
  const own = { ...car, trailer: { ...(car.trailer as NonNullable<Loose["trailer"]>) } };
  town.slide(own, 7);
  drive(own, HANDS_OFF, 1);
  town.roll(car);
  expect([moves(car), moves(car.trailer as Box)]).toEqual([moves(own), moves(own.trailer)]);
  // Without one it only slides: nothing brakes it, and nothing steers.
  town.loose.length = 0;
  const bare = make("goliard", 0.6, 9);
  const slid = { ...bare };
  town.slide(slid, 7);
  town.roll(bare);
  expect(moves(bare)).toEqual(moves(slid));
});

test("whoever jumped out left it wild: it runs into everything until it is slow, when somebody is close", () => {
  const { town, make, crash } = start();
  const tries = (v: number, wild: boolean, away = 0) => {
    crash.mockClear();
    const car = make("merrow", 0.6, v, { wild, x: HERE.x + away });
    town.roll(car);
    if (crash.mock.calls.length) expect(crash).toHaveBeenCalledWith(car);
    return [crash.mock.calls.length, car.wild];
  };
  // One step takes 0.06 of its speed.
  expect(tries(3.1, true)).toEqual([1, true]);
  expect(tries(3.02, true)).toEqual([0, false]);
  expect(tries(9, false)).toEqual([0, false]);
  expect(tries(9, true, 33)).toEqual([1, true]);
  expect(tries(9, true, 35)).toEqual([0, true]);
});

test("how close somebody is counts from before it rolled on", () => {
  const { town, make, crash } = start();
  // One step takes it 0.12 metres further away, or closer by.
  for (const [away, v, many] of [
    [33.95, 9, 1],
    [34.05, -9, 0],
  ] as const) {
    crash.mockClear();
    town.roll(make("merrow", 0.6, v, { wild: true, x: HERE.x + away }));
    expect(crash).toHaveBeenCalledTimes(many);
  }
});

test("a wall stops it and costs it something, and nothing at all when nobody is close", () => {
  for (const dir of TURNS) {
    const { town, make, walls, wallsAt } = start();
    for (const [away, damage] of [
      [0, 10],
      [0, 99],
      [35, 10],
    ] as const) {
      town.loose.length = 0;
      const car = make("merrow", dir, 14, { damage, h: 0.5, x: HERE.x + away });
      const wall = { ...beside(car, car.long / 2 + 0.4), dir, long: 1, wide: 30, ...STILL };
      walls.splice(0, 9, { ...wall, x: wall.x + 300 }, wall);
      const own = { ...car };
      town.slide(own, 7);
      const hard = away ? 0 : collide(own, wall);
      wallsAt.mockClear();
      town.roll(car);
      expect(moves(car)).toEqual(moves(own));
      expect(hard > 13).toBe(!away);
      expect(car.damage).toBeCloseTo(Math.min(100, damage + harm(hard, car.mass, 0)), 9);
      expect(wallsAt.mock.calls).toEqual(away ? [] : [[0.5]]);
    }
  }
});

test("it pushes other loose cars aside, but not itself, one that somebody drives, holds, or that comes down", () => {
  const { town, me, make } = start();
  const tries = (one: Partial<Loose>, two: Partial<Loose>, how = "") => {
    town.loose.length = 0;
    me.hero.car = null;
    const car = make("merrow", 0.6, 9, one);
    // The first one is in the way of nobody, whatever becomes of the second, and the last one always is.
    const other = make("merrow", 0.6, 0, { ...beside(car, 4.6), ...two });
    const last = make("merrow", 0.6, 0, { ...beside(car, 0, 1.7), h: car.h });
    if (how === "driven") me.hero.car = other;
    vi.spyOn(town, "isHeld").mockImplementation((c) => how === "held" && c === other);
    const before = [moves(other), moves(last)];
    town.roll(car);
    if (!one.vh) expect(moves(last)).not.toEqual(before[1]);
    // Pushed away, and not hurt.
    expect([other.damage, car.damage]).toEqual([0, 0]);
    return JSON.stringify(moves(other)) !== JSON.stringify(before[0]);
  };
  expect(tries({}, {})).toBe(true);
  expect([tries({}, {}, "driven"), tries({}, {}, "held")]).toEqual([false, false]);
  expect([1.45, 1.55, -1.45, -1.55].map((h) => tries({}, { h }))).toEqual([
    true,
    false,
    true,
    false,
  ]);
  expect([2.45, 2.55].map((h) => tries({ h: 1 }, { h }))).toEqual([true, false]);
  expect([-4.9, -5.1].map((vh) => tries({ vh }, {}))).toEqual([true, false]);
  expect([-4.9, -5.1].map((vh) => tries({}, { vh }))).toEqual([true, false]);
});

test("what it does in one step comes in this order: the ground, being wild, and then what it runs into", () => {
  const { town, make, settle, crash, wallsAt } = start();
  const order: string[] = [];
  settle.mockImplementation(() => {
    order.push("lands");
    return 0;
  });
  crash.mockImplementation(() => {
    order.push("crashes");
  });
  wallsAt.mockImplementation(() => {
    order.push("walls");
    return [];
  });
  vi.spyOn(town, "isHeld").mockImplementation(() => {
    order.push("others");
    return false;
  });
  const car = make("merrow", 0.6, 9, { wild: true });
  make("merrow", 0.6, 0, { x: HERE.x + 200 });
  town.roll(car);
  expect(order).toEqual(["lands", "crashes", "walls", "others"]);
});

test("in the town nothing that somebody drives moves by itself: only a page has that, for a moment", () => {
  const { town, make, seat } = start();
  expect(town.reels(seat(make("merrow")))).toBe(false);
});
