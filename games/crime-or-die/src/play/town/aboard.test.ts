/**
 * Who sits in a car, on the town alone: where they get out and which way they run, who is shot in their seat, who wants out by themselves,
 * and what happens when somebody takes the car. Everything stands right before or right behind the point where it begins to count.
 */
import { expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { isBoat, type Rgb, TRAMCAR, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { CREW, lookOf } from "../../people/folk";
import type { Body } from "../../traffic/body";
import type { Walker } from "../../traffic/walker";
import type { Loose } from "../loose";
import { type Line, seatOf } from "../seats";
import { policeTown } from "../testpolice";
import { PLAIN, testSpot } from "../testspot";
import type { Vessel } from "../vessel";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const RED: Rgb = [200, 60, 50];
const folk = (many: number) =>
  Array.from({ length: many }, (_, k) => lookOf(CREW.driver, 7 + k * 13));
/** Through the seats from the left, and from the front along one side. */
const FROM_LEFT = Math.PI / 2;
const along = (car: Loose, n: number): Line => ({ a: 9, b: seatOf(car, n).b, way: Math.PI });

/** Nobody around, no walls, and the player far to the right of the car. */
function start() {
  const all = policeTown(city, HERE);
  const { town, me } = all;
  Object.assign(me.hero, { x: HERE.x, y: HERE.y + 50 });
  const near = vi.spyOn(town, "nearTo");
  const walls = (...boxes: object[]) =>
    near.mockReturnValue({ kerbs: [], wallsAt: () => boxes } as never);
  walls();
  /** A car that looks east, with so many people in it, and nobody at the wheel. */
  const make = (name: string, many: number, more: Partial<Loose> = {}) => {
    const car = town.free(vehicleOf(name), RED, 0.5, HERE.x, HERE.y, 0);
    return Object.assign(car, { driven: false, aboard: folk(many) }, more);
  };
  return { ...all, make, walls };
}
/** Where somebody stands, seen from the car: to the front, and to its right. */
const from = (car: Loose, w: Walker | null) => (w ? [w.x - car.x, w.y - car.y] : null);
const close = (...all: number[]) => all.map((n) => expect.closeTo(n, 6));
/** The same on the map, for a car that looks that way: metres to its front and to its right. */
const turned = (dir: number, a: number, b: number): [number, number] => [
  Math.cos(dir) * a - Math.sin(dir) * b,
  Math.sin(dir) * a + Math.cos(dir) * b,
];
/** A bit longer than what counts as long. */
const BUS = "cheesewagon";
const hidden = (town: object) => town as { empties(car: Loose): void };

test("the driver gets out on the left, and then the others, each on their own side", () => {
  const { town, make } = start();
  const car = make("merrow", 3, { driven: true });
  const off = car.wide / 2 + 0.55;
  expect(from(car, town.letOut(car, false))).toEqual(close(0.3, -off));
  expect(car.driven).toBe(false);
  expect(from(car, town.letOut(car, false))).toEqual(close(-0.5, -off));
  expect(from(car, town.letOut(car, false))).toEqual(close(-0.5, off));
  expect(town.letOut(car, false)).toBeNull();
});

test("the first of them is the first who gets out, and so on", () => {
  const { town, make } = start();
  const car = make("merrow", 3, { driven: true });
  const all = [...car.aboard];
  expect(all.map(() => town.letOut(car, false)?.look)).toEqual(all);
});

test("behind two doors that do not open the driver is gone too: nobody drives it any more", () => {
  const { town, make, walls } = start();
  const car = make("merrow", 2, { driven: true });
  const [, beside] = car.aboard;
  walls({ x: HERE.x, y: HERE.y, dir: 0, long: 9, wide: 9 });
  expect(town.letOut(car, false)).toBeNull();
  expect(car).toMatchObject({ driven: false, aboard: [beside] });
});

test("with nobody at the wheel it is the side of who gets out: three of them, right, left and right", () => {
  const { town, make } = start();
  const car = make("merrow", 3);
  const sides = [1, 2, 3].map(() => Math.sign(from(car, town.letOut(car, false))?.[1] ?? 0));
  expect(sides).toEqual([1, -1, 1]);
});

test("out of a bus they all come through the door on the right", () => {
  const { town, make } = start();
  const bus = make(BUS, 2);
  const door = close(bus.long * 0.36, bus.wide / 2 + 0.55);
  expect(from(bus, town.letOut(bus, false))).toEqual(door);
  expect(from(bus, town.letOut(bus, false))).toEqual(door);
});

test("whichever way the car looks: beside the same door, and away from it and from the player", () => {
  const { town, flow, hero, make } = start();
  const away = vi.spyOn(flow.people, "away");
  for (const dir of [0.6, 2.2, -1.9]) {
    const car = make("merrow", 2, { driven: true, dir });
    const off = car.wide / 2 + 0.55;
    for (const [a, side] of [
      [0.3, -1],
      [-0.5, 1],
    ] as const) {
      const spot = turned(dir, a, side * off);
      // Somewhere to the south east of the door, and not in line with the car.
      Object.assign(hero, { x: car.x + spot[0] + 3, y: car.y + spot[1] + 4 });
      const w = town.letOut(car, true);
      expect(from(car, w)).toEqual(close(...spot));
      const [x, y] = turned(dir, 0.5 * Math.sign(a), side);
      const to = [x - 0.6 * 0.4, y - 0.8 * 0.4] as const;
      const len = Math.hypot(...to);
      expect(away).toHaveBeenLastCalledWith(w, ...close(to[0] / len, to[1] / len), 2.6);
    }
  }
});

test("nobody gets out where no street is, and right beside the player they still know which way to run", () => {
  const { town, flow, hero, make } = start();
  const car = make("merrow", 2, { driven: true });
  Object.assign(hero, { x: car.x + 0.3, y: car.y - car.wide / 2 - 0.55 });
  const w = town.letOut(car, false);
  expect([w?.dx, w?.dy]).toEqual(close(0, -1));
  const enlist = vi.spyOn(flow.rescue, "enlist");
  const away = vi.spyOn(flow.people, "away").mockClear();
  vi.spyOn(flow.people, "join").mockReturnValue(null);
  expect(town.letOut(car, false)).toBeNull();
  town.shootsInto(make("merrow", 1), [along(car, 1)], null);
  expect([enlist.mock.calls, away.mock.calls]).toEqual([[], []]);
});

test("a wall is in the way of a door, and the bar of a car park is not", () => {
  const { town, make, walls } = start();
  const car = make("merrow", 3, { driven: true });
  const off = car.wide / 2 + 0.55;
  const left = { x: HERE.x + 0.3, y: HERE.y - off, dir: 0, long: 1, wide: 0.5 };
  walls({ ...left, bar: true });
  expect(from(car, town.letOut(car, false))).toEqual(close(0.3, -off));
  car.driven = true;
  walls(left);
  expect(from(car, town.letOut(car, false))).toEqual(close(0.3, off));
  car.driven = true;
  walls(left, { ...left, y: HERE.y + off });
  const before = town.flow.people.walkers.length;
  expect(town.letOut(car, false)).toBeNull();
  expect(town.flow.people.walkers).toHaveLength(before);
});

test("they run away from the door, a bit away from the player, and further when there is danger", () => {
  const { town, flow, hero, make } = start();
  const away = vi.spyOn(flow.people, "away");
  const car = make("merrow", 3, { driven: true });
  // The player is right beside the seat, on the other side.
  Object.assign(hero, { x: HERE.x + 0.3, y: HERE.y + 5 });
  const w = town.letOut(car, false);
  expect(away).toHaveBeenLastCalledWith(w, ...close(0, -1), 0.7);
  car.driven = true;
  const long = Math.hypot(0.5, 1.4);
  const next = town.letOut(car, true);
  expect(away).toHaveBeenLastCalledWith(next, ...close(0.5 / long, -1.4 / long), 2.6);
  // Who sat behind goes the other way along the car.
  hero.x = HERE.x - 0.5;
  const last = town.letOut(car, true);
  const right = Math.hypot(0.5, 0.6);
  expect(away).toHaveBeenLastCalledWith(last, ...close(-0.5 / right, 0.6 / right), 2.6);
});

test("how high they stand then: on what holds the car, or else on the street, or below it", () => {
  const { town, flow, make } = start();
  const join = vi.spyOn(flow.people, "join");
  const low = (h: number) => town.letOut(make("merrow", 1, { h }), false)?.low;
  expect([low(5), low(-3)]).toEqual([0, -3]);
  expect(join.mock.lastCall?.[4]).toBe(60);
  const carries = vi.spyOn(flow.highways, "carries").mockReturnValue(true);
  expect(low(5)).toBe(5);
  carries.mockReturnValue(false);
  // On a ferry the closest street can be far away.
  vi.spyOn(town.systems.ships, "onFerry").mockReturnValue({} as Vessel);
  expect(low(5)).toBe(5);
  expect(join.mock.lastCall?.[4]).toBe(4000);
});

test("off a boat, and out of a car in the water, they go overboard", () => {
  const { town, make } = start();
  const overboard = vi.spyOn(town, "overboard").mockReturnValue(null);
  town.letOut(make("merrow", 1), false);
  expect(overboard).not.toHaveBeenCalled();
  const wet = make("merrow", 1, { sunk: 0.1 });
  town.letOut(wet, false);
  expect(overboard).toHaveBeenLastCalledWith(wet);
  const boat = make("splashback", 1);
  town.letOut(boat, false);
  expect(overboard).toHaveBeenLastCalledWith(boat);
});

test("the medics of an ambulance go back to work, and nobody else does", () => {
  const { town, flow, make } = start();
  const enlist = vi.spyOn(flow.rescue, "enlist").mockReturnValue(true);
  town.letOut(make("merrow", 1), false);
  expect(enlist).not.toHaveBeenCalled();
  const van = make("ambulance", 1);
  const medic = town.letOut(van, false);
  expect(enlist).toHaveBeenCalledWith(medic, van);
});

test("no bullet goes into a tank, a tram or a boat, nor into the car of a friend without friendly fire", () => {
  const { town, me, make } = start();
  const shot = (name: string) => {
    const car = make(name, 1, { driven: true });
    const seat = seatOf(car, 0);
    town.shootsInto(car, [{ a: seat.a, b: -6, way: FROM_LEFT }], me);
    return car.aboard.length === 0;
  };
  expect(["merrow", "army-tank", TRAMCAR, "splashback"].map(shot)).toEqual([
    ...[true, false, false, false],
  ]);
  expect(isBoat({ vehicle: vehicleOf("splashback") })).toBe(true);
  vi.spyOn(town, "holdsOthers").mockReturnValue(true);
  expect(shot("merrow")).toBe(true);
  town.friendlyFire = false;
  expect(shot("merrow")).toBe(false);
});

test("a dead driver: it rolls on, whoever did that did what follows, and the others want out", () => {
  const { town, me, make } = start();
  const fast = make("merrow", 2, { driven: true, vx: 1.1, next: 9 });
  const beside = fast.aboard[1];
  town.shootsInto(fast, [along(fast, 0)], me);
  expect(fast).toMatchObject({ driven: false, wild: true, by: me, scared: true, next: 0.35 });
  expect(fast.aboard).toEqual([beside]);
  // Who is left sits beside the empty seat, and not in it.
  town.shootsInto(fast, [along(fast, 0)], me);
  expect(fast.aboard).toHaveLength(1);
  town.shootsInto(fast, [along(fast, 1)], me);
  expect(fast.aboard).toHaveLength(0);

  const slow = make("merrow", 1, { driven: true, vx: 0.9 });
  town.shootsInto(slow, [along(slow, 0)], me);
  expect(slow).toMatchObject({ driven: false, wild: true, by: null });
  // Nobody shot: then it stays with whoever had it.
  const taken = make("merrow", 1, { driven: true, vx: 5, by: me });
  town.shootsInto(taken, [along(taken, 0)], null);
  expect(taken.by).toBe(me);
});

test("one bullet takes one of them, and the rest of a burst at the driver goes through an empty seat", () => {
  const { town, make } = start();
  const burst = (lines: (car: Loose) => Line[]) => {
    const car = make("merrow", 2, { driven: true });
    const [, beside] = car.aboard;
    town.shootsInto(car, lines(car), null);
    expect(car.aboard).toEqual([beside]);
  };
  // Through both front seats, from the left.
  burst((car) => [{ a: seatOf(car, 0).a, b: -6, way: FROM_LEFT }]);
  burst((car) => [along(car, 0), along(car, 0), along(car, 0)]);
});

test("without a driver: who sits in the row behind is hit there, and the car does not roll off", () => {
  const { town, make } = start();
  const runDown = vi.spyOn(town, "runDown").mockReturnValue(true);
  const car = make("merrow", 2);
  const [beside] = car.aboard;
  // The third seat, behind the empty one of the driver.
  town.shootsInto(car, [along(car, 2)], null);
  expect(car.aboard).toEqual([beside]);
  const [w] = runDown.mock.lastCall ?? [];
  expect(from(car, w as Walker)).toEqual(close(seatOf(car, 2).a, -(car.wide / 2 + 0.45)));
  town.shootsInto(car, [along(car, 1)], null);
  expect(car).toMatchObject({ aboard: [], driven: false, wild: false });
});

test("every bullet of one gun can hit another one, and only a passenger leaves the driver at the wheel", () => {
  const { town, make } = start();
  const full = make("merrow", 2, { driven: true });
  town.shootsInto(full, [along(full, 1), along(full, 0)], null);
  expect(full.aboard).toHaveLength(0);
  const car = make("merrow", 2, { driven: true });
  town.shootsInto(car, [along(car, 1)], null);
  expect(car).toMatchObject({ driven: true, wild: false, scared: true });
  const missed = make("merrow", 1, { driven: true, next: 9 });
  town.shootsInto(missed, [{ a: 1.9, b: -6, way: FROM_LEFT }], null);
  expect(missed).toMatchObject({ scared: false, next: 9 });
});

test("officers in their car: the patrol hears which seat it was, and nobody of them is scared", () => {
  const { town, me, patrol } = start();
  const unit = patrol(0);
  const car = unit.car as Loose;
  const shotAt = vi.spyOn(unit, "shotAt");
  const onDuty: boolean[] = [];
  const runDown = vi.spyOn(town, "runDown").mockImplementation((w) => {
    onDuty.push(w.duty);
    return true;
  });
  Object.assign(car, { driven: false });
  town.shootsInto(car, [along(car, 1)], me);
  expect(shotAt).toHaveBeenCalledWith(1);
  expect(car.scared).toBe(false);
  expect(car.aboard).toHaveLength(1);
  // They counted as one of the police when it hit them, and not after that.
  expect(onDuty).toEqual([true]);
  expect(runDown.mock.calls[0]?.[0].duty).toBe(false);
});

test("who is shot falls out on the side of their seat, with some speed of the car and of the bullet", () => {
  const { town, me, make, walls } = start();
  const runDown = vi.spyOn(town, "runDown").mockReturnValue(true);
  const because = vi.spyOn(town.systems.ragdolls, "because");
  const falls = (name: string, line: (car: Loose) => Line, more: Partial<Loose> = {}) => {
    const car = make(name, 1, { driven: true, vx: 10, vy: 5, ...more });
    town.shootsInto(car, [line(car)], me);
    const [w, vx, vy, by, blow] = runDown.mock.lastCall ?? [];
    expect([by, blow]).toEqual([me, true]);
    expect(because).toHaveBeenLastCalledWith(w, "shot");
    return [from(car, w as Walker), [vx, vy], w?.low];
  };
  const { a } = seatOf(make("merrow", 0), 0);
  const off = vehicleOf("merrow").wide / 2 + 0.45;
  const left = (car: Loose): Line => ({ a: seatOf(car, 0).a, b: -6, way: FROM_LEFT });
  const flies = close(6, 3 - 2.4 + 1.6);
  expect(falls("merrow", left)).toEqual([close(a, -off), flies, 0]);
  // Up on a deck they lie on the deck.
  vi.spyOn(town.systems.ships, "onFerry").mockReturnValue({} as Vessel);
  expect(falls("merrow", left, { h: 4 })[2]).toBe(4);
  // A wall on that side: then on the other one. On both: then there anyway.
  const wall = { x: HERE.x + a, y: HERE.y - off, dir: 0, long: 1, wide: 0.5 };
  walls({ ...wall, bar: true });
  expect(falls("merrow", left)[0]).toEqual(close(a, -off));
  walls(wall);
  expect(falls("merrow", left).slice(0, 2)).toEqual([close(a, off), close(6, 3 + 2.4 + 1.6)]);
  walls(wall, { ...wall, y: HERE.y + off });
  expect(falls("merrow", left)[0]).toEqual(close(a, -off));
  walls();
  // Off a bike they go the way of the bullet.
  const bike = vehicleOf("gravelgrin").wide / 2 + 0.45;
  const at = seatOf(make("gravelgrin", 0), 0).a;
  expect(falls("gravelgrin", left)[0]).toEqual(close(at, bike));
  const right = (): Line => ({ a: at, b: 6, way: -FROM_LEFT });
  expect(falls("gravelgrin", right)[0]).toEqual(close(at, -bike));
  // Right from behind: to the right.
  expect(falls("gravelgrin", () => ({ a: -9, b: 0, way: 0 }))[0]).toEqual(close(at, bike));
  // Nearly from behind, on a bike that looks another way: which side it is depends on the bike, and not on the map.
  const askew = falls("gravelgrin", () => ({ a: -5, b: 0.1, way: -0.05 }), { dir: 1.2 })[0];
  expect(askew).toEqual(close(...turned(1.2, at, -bike)));
});

test("they lie at the height of the deck already when the blow comes, or their blood is on the street below", () => {
  const { town, make } = start();
  vi.spyOn(town.systems.ships, "onFerry").mockReturnValue({} as Vessel);
  const lows: number[] = [];
  vi.spyOn(town, "runDown").mockImplementation((w) => lows.push(w.low) > 0);
  const car = make("merrow", 1, { driven: true, h: 4 });
  town.shootsInto(car, [along(car, 0)], null);
  expect(lows).toEqual([4]);
});

test("and the same whichever way the car looks", () => {
  const { town, me, make } = start();
  const runDown = vi.spyOn(town, "runDown").mockReturnValue(true);
  for (const dir of [0.6, 2.2, -1.9]) {
    for (const name of ["merrow", "gravelgrin"]) {
      const car = make(name, 1, { driven: true, vx: 10, vy: 5, dir });
      const { a } = seatOf(car, 0);
      // Askew through the seat, from the right. On a bike that throws them to the left, where the driver of a car sits anyway.
      const way = -FROM_LEFT + 0.3;
      const seat = seatOf(car, 0).b;
      const line = { a: a - Math.cos(way) * 5, b: seat - Math.sin(way) * 5, way };
      town.shootsInto(car, [line], me);
      const [w, vx, vy] = runDown.mock.lastCall ?? [];
      expect(from(car, w as Walker)).toEqual(close(...turned(dir, a, -(car.wide / 2 + 0.45))));
      const [x, y] = turned(dir, 0, -2.4);
      const [px, py] = [Math.cos(way + dir) * 1.6, Math.sin(way + dir) * 1.6];
      expect([vx, vy]).toEqual(close(6 + x + px, 3 + y + py));
    }
  }
});

test("they get out by themselves when it hardly drives, and sooner when it burns", () => {
  const { town, make } = start();
  const letOut = vi.spyOn(town, "letOut").mockReturnValue(null);
  const leaves = (more: Partial<Loose>, many = 2, name = "merrow") => {
    letOut.mockClear();
    const car = make(name, many, { next: 0, ...more });
    hidden(town).empties(car);
    const [call] = letOut.mock.calls;
    if (call) expect(call[0]).toBe(car);
    return call ? [call[1], car.next] : null;
  };
  expect([leaves({ vx: 1.3 }), leaves({ vx: 1.5 })]).toEqual([[false, 0.7], null]);
  expect([leaves({}, 1, BUS), leaves({}, 0)]).toEqual([[false, 0.5], null]);
  for (const burns of [{ scared: true }, { fuse: 5 }]) {
    expect(leaves({ ...burns, vx: 2.9 })).toEqual([true, 0.3]);
    expect(leaves({ ...burns, vx: 3.1 })).toBeNull();
  }
  // One who is alone in there can be too scared to move, but not in the water, and not when nothing is wrong.
  expect(leaves({ scared: true, dice: 0.29 }, 1)).toBeNull();
  expect(leaves({ scared: true, dice: 0.31 }, 1)).not.toBeNull();
  expect(leaves({ scared: true, dice: 0.29 }, 2)).not.toBeNull();
  expect(leaves({ scared: true, dice: 0.29, sunk: 0.1 }, 1)).not.toBeNull();
  expect(leaves({ dice: 0.29 }, 1)).not.toBeNull();
});

test("the time until the next one gets out only runs while it stands still", () => {
  const { town, make } = start();
  const letOut = vi.spyOn(town, "letOut").mockReturnValue(null);
  const car = make("merrow", 2, { vx: 5, next: STEP * 1.5 });
  for (let n = 0; n < 5; n++) hidden(town).empties(car);
  expect(car.next).toBe(STEP * 1.5);
  car.vx = 0;
  hidden(town).empties(car);
  expect(letOut).not.toHaveBeenCalled();
  hidden(town).empties(car);
  expect(letOut).toHaveBeenCalledTimes(1);
});

test("one after the other, and not off a ferry or a boat unless it burns", () => {
  const { town, make } = start();
  const letOut = vi.spyOn(town, "letOut").mockReturnValue(null);
  const waits = make("merrow", 2, { next: STEP * 1.5 });
  hidden(town).empties(waits);
  expect(letOut).not.toHaveBeenCalled();
  hidden(town).empties(waits);
  expect(letOut).toHaveBeenCalledTimes(1);
  for (const says of [
    () => vi.spyOn(town.systems.ships, "has").mockReturnValue(true),
    () => vi.spyOn(town.systems.ferrycars, "keeps").mockReturnValue(true),
  ]) {
    letOut.mockClear();
    const has = says();
    const car = make("merrow", 2, { next: 0 });
    hidden(town).empties(car);
    expect(letOut).not.toHaveBeenCalled();
    car.scared = true;
    hidden(town).empties(car);
    expect(letOut).toHaveBeenCalledTimes(1);
    has.mockRestore();
  }
});

test("something is about to explode: who stands in traffic close by leaves the car, but for a few", () => {
  const { town, flow, make } = start();
  const alarm = vi.spyOn(flow.people, "alarm");
  // Up on a bridge, with traffic on the same one.
  const car = make("merrow", 1, { next: 9, h: 2 });
  const vehicle = vehicleOf("cab");
  const body = (more: object) =>
    ({ ...{ x: car.x, y: car.y, h: 2, v: 0, stop: null, dice: 0.5, vehicle }, ...more }) as Body;
  const run = [
    body({ x: car.x + 11.9 }),
    body({ v: 2.5 }),
    body({ dice: 0.2 }),
    body({ x: car.x + 9, h: 9 }),
  ];
  const stay = [
    ...[body({ x: car.x + 12.1 }), body({ v: 2.6 }), body({ dice: 0.19 }), body({ stop: 3 })],
    ...[body({ x: car.x + 9, h: 11 }), body({ vehicle: null })],
  ];
  // This one cannot come loose. The others do not wait for it.
  const stuck = body({});
  flow.bodies = [...stay, stuck, ...run];
  const out = new Map<Body, Loose>();
  vi.spyOn(town, "outOfTraffic").mockImplementation((b) => {
    if (b === stuck) return null;
    // Off the list itself, and the one behind it moves up. Today the traffic makes a new list for that, but nobody has to count on it.
    flow.bodies.splice(flow.bodies.indexOf(b), 1);
    const other = make("cab", 1);
    out.set(b, other);
    return other;
  });
  town.flee(car);
  expect(alarm).toHaveBeenCalledWith(car.x, car.y, 13);
  expect(car.next).toBe(0.2);
  expect([...out.keys()]).toEqual(run);
  expect([...out.values()].map((c) => c.scared)).toEqual(run.map(() => true));
  const nexts = [...out.values()].map((c) => c.next);
  expect(nexts).toEqual(close(0.6, 0.6, 0.36, 0.6));
});

test("taking a car: who drove it is pulled out, and it is a robbery, a theft or nothing at all", () => {
  const { town, me, police, make } = start();
  const crime = vi.spyOn(police, "crime").mockImplementation(() => {});
  const letOut = vi.spyOn(town, "letOut");
  const takes = (many: number, more: Partial<Loose>) => {
    for (const spy of [crime, letOut]) spy.mockClear();
    const car = make("merrow", many, more);
    town.board(me, car);
    const [call] = crime.mock.calls;
    // Pulled out, and without any danger: they do not run as far.
    const out = letOut.mock.calls.map(([, danger]) => danger);
    return [out, call?.[1], call?.[4]?.look.kind.name];
  };
  expect(takes(1, { driven: true, from: "place:1" })).toEqual([[false], "jacking", "driver"]);
  expect(takes(1, { from: "place:1" })).toEqual([[], "theft", undefined]);
  expect(takes(0, { driven: true, from: "place:1" })).toEqual([[false], "theft", undefined]);
  expect(takes(0, {})).toEqual([[], undefined, undefined]);
  expect(takes(0, { from: "place:1", by: me })).toEqual([[], undefined, undefined]);
  // One of the police: then the police see to it.
  vi.spyOn(police, "stolen").mockReturnValue(true);
  expect(takes(1, { driven: true, from: "place:1" })).toEqual([[], undefined, undefined]);
});

test("then it is theirs: nobody steers it any more, the deck is empty, and who sees it runs", () => {
  const { town, flow, me, make } = start();
  const alarm = vi.spyOn(flow.people, "alarm");
  const jump = vi.spyOn(town, "allJump");
  const letGo = vi.spyOn(town.systems.ships, "letGo");
  const car = make("merrow", 0, { driven: true, idle: 9, wild: true });
  town.board(me, car);
  expect(car).toMatchObject({ driven: false, idle: 0, wild: false, by: me });
  expect(jump).toHaveBeenCalledWith(car);
  expect(letGo).toHaveBeenCalledWith(car);
  expect(alarm).toHaveBeenCalledWith(car.x, car.y, 7, 0, "blow");
});

test("a garage mends what is no wreck and still there, and the police forget what gets another colour", () => {
  const { town, police, make } = start();
  const worn = { damage: 99.9, fuse: 4, flat: true };
  const car = make("merrow", 0, worn);
  const { mends } = car;
  town.mend(car);
  expect(car).toMatchObject({ damage: 0, fuse: Number.POSITIVE_INFINITY, flat: false });
  expect(car.mends).toBe(mends + 1);
  const wreck = make("merrow", 0, { damage: 100 });
  town.mend(wreck);
  expect(wreck.damage).toBe(100);
  const gone = make("merrow", 0, { damage: 50 });
  town.remove(gone);
  town.mend(gone);
  expect(gone.damage).toBe(50);
  const forgets = vi.spyOn(police, "forgets");
  town.respray(car, [1, 2, 3]);
  expect(car.colour).toEqual([1, 2, 3]);
  expect(forgets).toHaveBeenCalledWith(car);
});

test("the lights of a patrol car are on when somebody sits in it who is on the way to something", () => {
  const { town, me, police, patrol, make } = start();
  const unit = patrol(20);
  const car = unit.car as Loose;
  expect([town.crewed(car), town.hasSiren(car)]).toEqual([true, false]);
  unit.chase(police.fileOf(me));
  expect([town.crewed(car), town.hasSiren(car)]).toEqual([true, true]);
  vi.spyOn(unit, "manned", "get").mockReturnValue(false);
  expect([town.crewed(car), town.hasSiren(car)]).toEqual([false, false]);
  const plain = make("merrow", 1);
  expect([town.crewed(plain), town.hasSiren(plain)]).toEqual([false, false]);
});
