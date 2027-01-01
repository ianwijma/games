/** Driving into the traffic, a tram, a field, a trailer and people, and the order in which all of it is asked. See `crashing.test.ts`. */
import { expect, test, vi } from "vitest";
import { type Box, collide, collideTrailer, hang, harm } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import type { Rounder } from "../../traffic/rounds";
import { boxesOf, boxOfTractor } from "../boxes";
import type { Dropped, Loose } from "../loose";
import {
  across,
  beside,
  copy,
  crashTown,
  kerb,
  moves,
  near6,
  OTHER,
  STILL,
  TURNS,
} from "./testcrash";

vi.setConfig({ testTimeout: 60_000 });

const { HERE, start } = crashTown();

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
