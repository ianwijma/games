/** Two cars or two boats that hit each other: who is pushed, who pays, who falls off and what tips over. See `crashing.test.ts`. */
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
import { vehicleOf } from "../../drive/vehicles";
import { across, beside, copy, crashTown, moves, near6, OTHER, STILL, TURNS } from "./testcrash";

vi.setConfig({ testTimeout: 60_000 });

const { start } = crashTown();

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
