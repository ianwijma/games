/**
 * Driving into things, on the town alone: what one blow does to a car and to whoever sits in it, and into a wall. All that stands around is
 * made by hand, so everything is right before or right behind the point where it begins to count. How two boxes push each other away is in
 * `drive/car.test.ts`: here the same sum is made on a copy, and the town has to come to the same. Into what stands on the street and other
 * loose cars: `crashing-things.test.ts`. Into the traffic and people: `crashing-traffic.test.ts`. What two cars do to each other:
 * `crashing-cars.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { type Box, collide, collideTrailer, hang, harm, harmAfloat } from "../../drive/car";
import { crashTips } from "../../drive/heft";
import { vehicleOf } from "../../drive/vehicles";
import type { Loose } from "../loose";
import { across, beside, copy, crashTown, moves, near6, OTHER, STILL, TURNS } from "./testcrash";

vi.setConfig({ testTimeout: 60_000 });

const { HERE, start } = crashTown();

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

// --- A train, a blow with something in the hand, and a scratch ---

test("a train takes a car along, and glass flies when that is hard", () => {
  const { town, flow, make, flash } = start();
  const car = make("merrow", 0.6);
  expect(town.rammed(car)).toBe(0);
  const grinds = vi.spyOn(town, "grinds").mockImplementation(() => {});
  /** Its front is two metres past the car. `isLong`: there is more of it, so this is its side. */
  let [v, isLong] = [0, false];
  const over = vi.fn((x: number, y: number, _time: number) =>
    isLong || (x - car.x) * 0.6 + (y - car.y) * 0.8 < 2
      ? { x: car.x - 3, y: car.y, vx: v * 0.6, vy: v * 0.8, high: 0 }
      : null,
  );
  town.trains = { over } as never;
  for (const [fast, many] of [
    [3.9, 0],
    [4.1, 1],
  ] as const) {
    v = fast;
    Object.assign(car, { vx: 0, vy: 0 });
    expect(town.rammed(car)).toBeCloseTo(v, 9);
    expect(flash).toHaveBeenCalledTimes(many);
  }
  expect(flash).toHaveBeenCalledWith("glass", car.x, car.y);
  expect(over.mock.calls[0]?.[2]).toBe(flow.time);
  expect(Math.hypot(car.vx, car.vy)).toBeGreaterThan(4);
  expect(grinds).not.toHaveBeenCalled();
  // Along its side it scrapes: no blow and no glass, and off it again.
  [v, isLong] = [30, true];
  Object.assign(car, { vx: 0, vy: 0 });
  expect(town.rammed(car)).toBe(0);
  expect(grinds.mock.calls).toEqual([[car]]);
  expect(flash).toHaveBeenCalledTimes(1);
  expect(car.vx * 0.8 - car.vy * 0.6).toBeCloseTo(1.5, 9);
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
