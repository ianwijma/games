/** Driving into what stands on the street, loose cars and machines in a yard: when it is touched, and what it costs. See `crashing.test.ts`. */
import { expect, test, vi } from "vitest";
import { type Box, collide, harm } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import type { Hauler } from "../../traffic/atwork";
import type { Loose } from "../loose";
import { TURNS, STILL, near6, beside, copy, moves, across, kerb, crashTown } from "./testcrash";


vi.setConfig({ testTimeout: 60_000 });

const { HERE, start } = crashTown();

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
