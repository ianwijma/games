/**
 * How a container ship is lost, on paper: the holes, the oil that it leaves, when it catches fire, its blasts, how it breaks, and its
 * containers that float. See `testships.ts`. In a real city: `spills.test.ts`, and for two players `room/spills.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { STEP } from "../../drive/car";
import { BOX_PAINT } from "../../drive/vehicles";
import { hash, unit } from "../../map/num";
import type { Bang } from "../../play/bang";
import type { Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import { BLASTS, BREAKS, bobs, FIRES, FLOATS, HOLES, JUMPS, LEAKS } from "../../play/shipwreck";
import { sinksFor } from "../../play/sinking";
import { SHIP } from "../../play/vessel";
import { paperShips } from "./testships";

type Sea = ReturnType<typeof paperShips>;
const DIR = -2.2;
/** In the middle of this the ship lies. */
const [X, Y] = [40, -30] as const;
const on = (a: number, b: number): [number, number] => [
  X + Math.cos(DIR) * a - Math.sin(DIR) * b,
  Y + Math.sin(DIR) * a + Math.cos(DIR) * b,
];
const near = (all: readonly number[]) => all.map((n) => expect.closeTo(n, 6));
const ROCKET: Bang = { wrecks: 6, pushes: 10, spreads: true, pays: 0 };
/** A step of the ships, and how often. */
const steps = (sea: Sea, n = 1) => {
  for (let k = 0; k < n; k++) {
    sea.step();
    sea.spills.step();
  }
};
const start = (more: Partial<Loose> = {}) => {
  const sea = paperShips();
  const { car, vessel } = sea.ship(X, Y, DIR);
  Object.assign(car, more);
  return { sea, car, vessel };
};
/** The dice of the ships: on how often something fell off or ran out, and on the steps until now. */
const dice = (drips: number, ticks: number, k: number) => unit(hash(drips, ticks, k, 317));

describe("holes", () => {
  test("an explosion right beside it makes one, and that never does more than this", () => {
    const { sea, car } = start();
    const [ann, bob] = [sea.guest(0, 0), sea.guest(0, 0)];
    const hit = (b: number, bang = ROCKET, by: Guest | null = null) => {
      car.damage = 0;
      sea.spills.hit(car, ...on(10, b), bang, by);
      return car.damage;
    };
    expect([hit(SHIP.wide / 2 + 5.95), hit(SHIP.wide / 2 + 6.05)]).toEqual([
      ...[expect.closeTo(6 * HOLES, 9), 0],
    ]);
    expect(hit(0, { ...ROCKET, pierces: 2 })).toBeCloseTo(12 * HOLES, 9);
    hit(0, ROCKET, ann);
    expect(car.by).toBe(ann);
    hit(0);
    expect(car.by).toBe(ann);
    hit(0, ROCKET, bob);
    expect(car.by).toBe(bob);
    // Two count together, up to 84.
    sea.spills.hit(car, X, Y, ROCKET, null);
    expect(car.damage).toBeCloseTo(12 * HOLES, 9);
    sea.spills.hit(car, X, Y, { ...ROCKET, wrecks: 200 }, null);
    expect(car.damage).toBe(84);
    car.damage = 89.9;
    sea.spills.hit(car, X, Y, ROCKET, null);
    expect(car.damage).toBe(84);
    // One that burns has worse things to worry about.
    car.damage = 90;
    sea.spills.hit(car, X, Y, ROCKET, ann);
    expect([car.damage, car.by]).toEqual([90, bob]);
  });

  test("bumps alone do not end it either, and no other boat is looked at", () => {
    const { sea, car } = start({ damage: 95 });
    const yacht = Object.assign(sea.boat("tax-haven", 400, 0), { damage: 95 });
    steps(sea);
    expect([car.damage, yacht.damage]).toEqual([84, 95]);
  });
});

describe("oil", () => {
  test("from 45 on it leaves patches behind its stern, wider with more damage, and never in one line", () => {
    for (const [damage, part] of [
      [44.9, null],
      [LEAKS, 0],
      [64.5, 0.5],
      [84, 1],
    ] as const) {
      const { sea } = start({ damage });
      steps(sea, 3);
      if (part === null) {
        expect(sea.oil).toEqual([]);
        continue;
      }
      // Two steps later it lies still, and the first one only grows.
      expect(sea.oil).toHaveLength(1);
      const [x, y] = on(-SHIP.long / 2 + 1, 0);
      const wide = (3 + 3 * part) * (0.85 + 0.3 * dice(1, 0, 3));
      expect(sea.oil[0]).toMatchObject({ x: expect.closeTo(x, 6), y: expect.closeTo(y, 6) });
      expect(sea.oil[0]?.wide).toBeCloseTo(wide + 2 * 0.12 * STEP, 9);
    }
  });

  test("the next one as soon as the last is far enough behind, and each a bit to another side", () => {
    const { sea, car } = start({ damage: 84, vx: 5 });
    steps(sea);
    const from = { x: car.x, y: car.y };
    const ahead = (far: number) => {
      Object.assign(car, { x: from.x + Math.cos(DIR) * far, y: from.y + Math.sin(DIR) * far });
      steps(sea);
      return sea.oil.length;
    };
    // The wake swings 1.6 metres at most: here 1.08 of it.
    const swings = Math.sin(2.4) * 1.6;
    const far = Math.sqrt((6 * 0.8 + 2) ** 2 - swings ** 2);
    expect([ahead(far - 0.02), ahead(far + 0.02)]).toEqual([1, 2]);
    const [x, y] = on(-SHIP.long / 2 + 1 + far + 0.02, swings);
    expect(sea.oil[1]).toMatchObject({ x: expect.closeTo(x, 6), y: expect.closeTo(y, 6) });
    // When the last one is gone there is a new one at once.
    sea.oil.splice(1, 1);
    expect(ahead(far + 0.02)).toBe(2);
  });

  test("a puddle grows while it lies still, and not when it sails or the oil burns", () => {
    const wide = (more: Partial<Loose>, lit = -1) => {
      const { sea, car } = start({ damage: 84 });
      steps(sea);
      Object.assign(car, more);
      const [first] = sea.oil;
      if (!first) throw new Error("There is oil");
      [first.wide, first.old, first.lit] = [5, 90, lit];
      // Far enough away not to burn the ship itself.
      steps(sea, 10);
      return [Math.round((first.wide - 5) * 1e6) / 1e6, first.old];
    };
    const grown = [0.02, 20];
    expect([wide({ vx: 0.6, vy: -0.79 }), wide({ vx: 0.61, vy: -0.81 })]).toEqual([grown, [0, 90]]);
    expect(wide({}, 0)).toEqual([0, 90]);
    const { sea } = start({ damage: 84 });
    steps(sea);
    Object.assign(sea.oil[0] ?? {}, { wide: 11.9999, old: 3 });
    steps(sea, 5);
    expect(sea.oil[0]).toMatchObject({ wide: 12, old: 3 });
  });

  test("none where its stern is over land, and none of a ship without a deck", () => {
    const { sea, car } = start({ damage: 84 });
    const [x, y] = on(-SHIP.long / 2 + 1, 0);
    sea.land.push({ x, y, r: 1 });
    steps(sea, 2);
    expect(sea.oil).toEqual([]);
    sea.land.length = 0;
    steps(sea);
    // On land nothing ran out, so that did not count.
    expect(sea.oil[0]?.wide).toBeCloseTo(6 * (0.85 + 0.3 * dice(1, 2, 3)), 9);
    sea.oil.length = 0;
    sea.town.remove(car);
    sea.ships.begin();
    sea.town.loose.push(car);
    steps(sea);
    expect(sea.oil).toEqual([]);
  });
});

describe("fire", () => {
  /** Burning oil so many metres from its side. */
  const beside = (sea: Sea, off: number, more: object = {}) => {
    const [x, y] = on(5, SHIP.wide / 2 + 10 * 0.8 + 3 + off);
    return sea.town.systems.oil.spill(x, y, 10, { old: 1000, lit: 0, ...more });
  };

  test("oil that burns at its side singes a whole one, and lights one that leaks", () => {
    const ann = { id: "ann" } as unknown as Guest;
    const burns = (damage: number, off: number, more: object = {}) => {
      const { sea, car } = start({ damage });
      // One that does not burn comes first in the list.
      beside(sea, -3, { lit: -1 });
      beside(sea, off, { by: ann, ...more });
      steps(sea);
      return { sea, car };
    };
    expect(burns(10, -0.05).car.damage).toBeCloseTo(10 + 2 * STEP, 9);
    expect(burns(10, 0.05).car.damage).toBe(10);
    expect(burns(10, -0.05, { lit: -1 }).car.damage).toBe(10);
    const { sea, car } = burns(LEAKS, -0.05);
    expect(car).toMatchObject({ damage: 90, fuse: JUMPS, by: ann });
    expect(sea.told).toContainEqual(["alarm", X, Y, SHIP.long]);
    expect(burns(LEAKS, 0.05).car.fuse).toBe(Number.POSITIVE_INFINITY);
    // Whoever made the holes did it, when nobody lit the oil.
    const other = start({ damage: 60, by: ann });
    beside(other.sea, -1);
    steps(other.sea);
    expect(other.car.by).toBe(ann);
  });

  test("then it burns for 25 seconds, leaks on, and explodes from its stern on", () => {
    const { sea, car } = start({ damage: 90, fuse: JUMPS });
    steps(sea);
    expect([car.fuse, car.damage, sea.oil.length]).toEqual([JUMPS - STEP, 90, 1]);
    // No wider than that of one with as many holes as there can be.
    expect(sea.oil[0]?.wide).toBeCloseTo(6 * (0.85 + 0.3 * dice(1, 0, 3)), 9);
    // Hosed down, and it burns as before.
    car.damage = 50;
    steps(sea);
    expect(car.damage).toBe(90);
    car.damage = 93;
    steps(sea);
    expect(car.damage).toBe(93);
    sea.ships.sailsOn(car, sea.round("s1", 0, 0));
    car.fuse = STEP * 1.5;
    steps(sea);
    expect(car.damage).toBe(93);
    steps(sea);
    expect(car).toMatchObject({ damage: 100, fuse: -2, sunk: 0 });
    expect(sea.told.filter(([what]) => what === "burst")).toHaveLength(1);
  });

  test("it explodes in the step in which nothing is left of that time, and not in the one after it", () => {
    const { sea, car } = start({ damage: 90, fuse: STEP });
    steps(sea);
    expect(car).toMatchObject({ damage: 100, fuse: -2 });
  });

  test("nobody steers it any more from then on", () => {
    const sea = paperShips();
    sea.courses.set("s1", { long: 100, at: () => 0, spot: () => [0, 0] });
    const car = sea.ships.wake(sea.round("s1", 0, 0)) as Loose;
    Object.assign(car, { damage: 90, fuse: STEP / 2 });
    expect(sea.ships.has(car)).toBe(true);
    steps(sea);
    expect(sea.ships.has(car)).toBe(false);
  });

  test("how long it burns everybody counts by themselves, from the first step that they see it", () => {
    const { sea, car } = start();
    const yacht = Object.assign(sea.boat("tax-haven", 400, 0), { damage: 90, fuse: 25 });
    const at = () => {
      sea.spills.begin();
      return sea.spills.burnsFor(car);
    };
    expect(at()).toBe(-1);
    Object.assign(car, { damage: 90, fuse: 25 });
    expect(at()).toBe(0);
    sea.waits(4);
    expect(at()).toBe(4);
    Object.assign(car, { damage: 100, fuse: -2 });
    sea.waits(1);
    expect(at()).toBe(5);
    Object.assign(yacht, { damage: 100, fuse: -2 });
    expect(at()).toBe(5);
    expect(sea.spills.burnsFor(yacht)).toBe(-1);
    // Somebody had enough water.
    Object.assign(car, { damage: 50, fuse: Number.POSITIVE_INFINITY });
    expect(at()).toBe(-1);
  });

  test("its fires come up one after the other, each in three seconds", () => {
    const { sea, car } = start();
    expect(sea.spills.fireOf(car, 0)).toBe(0);
    Object.assign(car, { damage: 90, fuse: 25 });
    sea.spills.begin();
    const fires = (seconds: number) => {
      sea.waits(seconds);
      return [0, 6, 12].map((k) => sea.spills.fireOf(car, k));
    };
    const from = (k: number, t: number) =>
      Math.max(0, Math.min(1, (t - (k / FIRES.length) * 17) / 3));
    for (const [wait, t] of [
      [0, 0],
      [1.5, 1.5],
      [8, 9.5],
      [7, 16.5],
      [4, 20.5],
    ] as const) {
      expect(fires(wait), `${t} s`).toEqual(near([from(0, t), from(6, t), from(12, t)]));
    }
  });

  test("a fire on its deck costs 14 a second, as far as not quite half of how big it is", () => {
    const { sea, car, vessel } = start();
    const at = (k: number, off: number, side = 0) => {
      const [a, b] = FIRES[k] as (typeof FIRES)[number];
      return sea.spills.roasts(vessel, ...on(a + off, b + side));
    };
    const edge = (FIRES[0]?.[2] ?? 0) * 0.45;
    expect(at(0, 0)).toBe(0);
    Object.assign(car, { damage: 90, fuse: 25 });
    sea.spills.begin();
    expect(at(0, 0)).toBe(0);
    sea.waits(0.5);
    expect(at(0, 0)).toBe(14);
    sea.waits(1);
    expect([at(0, edge / 2 - 0.01), at(0, edge / 2 + 0.01), at(12, 0)]).toEqual([14, 0, 0]);
    sea.waits(20);
    expect([at(0, edge - 0.01), at(0, 0, edge - 0.01), at(0, 0, edge + 0.01)]).toEqual([14, 14, 0]);
    expect(at(12, 0)).toBe(14);
  });
});

describe("how much time there is left", () => {
  const start_ = () => {
    const own = start({ damage: 90, fuse: 25 });
    own.sea.spills.begin();
    return own;
  };

  test("for who is on it or within 38 metres of its side", () => {
    const { sea, car } = start_();
    sea.waits(5);
    const danger = (a: number, b: number, hero = {}, more = {}) =>
      sea.spills.danger(sea.guest(...on(a, b), hero, more));
    const left = expect.closeTo(1 - 5 / JUMPS, 9);
    expect(danger(0, 0, { h: SHIP.deck })).toEqual({ left, aboard: true });
    expect(danger(0, 0, { car })).toEqual({ left, aboard: true });
    expect(danger(0, 0, { rides: car })).toEqual({ left, aboard: true });
    expect(danger(0, SHIP.wide / 2 + 37.9)).toEqual({ left, aboard: false });
    expect(danger(0, SHIP.wide / 2 + 38.1)).toBeNull();
    expect(danger(0, 0, { h: SHIP.deck }, { away: true })).toBeNull();
    sea.waits(30);
    expect(danger(0, 20)).toEqual({ left: 0, aboard: false });
    Object.assign(car, { damage: 100, fuse: -2 });
    expect(danger(0, 20)).toBeNull();
  });

  test("on another deck beside it they are on board too, and have to go", () => {
    const { sea } = start_();
    sea.boat("tax-haven", ...on(0, 30), DIR);
    sea.ships.begin();
    const who = sea.guest(...on(0, 30), { h: 3.66 });
    expect(sea.spills.danger(who)?.aboard).toBe(true);
  });
});

describe("the end of it", () => {
  /** Puts it that many seconds after its first blast. */
  const at = (sea: Sea, car: Loose, seconds: number) => {
    car.sunk = (seconds + 1e-6) / sinksFor(car);
    steps(sea);
    return sea.told.splice(0);
  };
  const explodes = (more: Partial<Loose> = {}) => {
    const own = start({ damage: 90, fuse: STEP / 2, dice: 0.3, ...more });
    steps(own.sea);
    return { ...own, first: own.sea.told.splice(0) };
  };

  test("five blasts, each at its own moment and place, and each lights the oil", () => {
    const ann = { id: "ann" } as unknown as Guest;
    const { sea, car, first } = explodes({ by: ann });
    const blast = (n: number) => {
      const { a, b, bang } = BLASTS[n] as (typeof BLASTS)[number];
      const [x, y] = on(a, b).map((v) => expect.closeTo(v, 6));
      return [
        ["burst", { x, y, h: 0 }, bang, ann, car],
        ["light", x, y, bang.wrecks, ann],
      ];
    };
    expect(first).toEqual(blast(0));
    expect(at(sea, car, 0.89)).toEqual([]);
    expect(at(sea, car, 0.9)).toEqual(blast(1));
    expect(at(sea, car, 1)).toEqual([]);
    // Somebody whose device stood still gets the ones in between at once.
    expect(at(sea, car, 2.5)).toEqual([...blast(2), ...blast(3)]);
    expect(at(sea, car, BREAKS - 0.01)).toEqual([]);
    expect(at(sea, car, BREAKS).slice(0, 2)).toEqual(blast(4));
    expect(at(sea, car, BREAKS + 1)).toEqual([]);
  });

  test("a page or a town that only now hears of it begins with the first blast", () => {
    const { sea, car } = start({ damage: 100, fuse: -2, sunk: 0 });
    expect(at(sea, car, 1).filter(([what]) => what === "burst")).toHaveLength(2);
  });

  test("when it breaks it stands still, and whoever did it is wanted", () => {
    for (const [by, policed, wanted] of [
      [{ id: "ann" }, true, 1],
      [{ id: "ann" }, false, 0],
      [{ id: "cop", police: {} }, true, 0],
      [null, true, 0],
    ] as const) {
      const { sea, car } = explodes({ by: by as unknown as Guest, vx: 3, vy: 2, spin: 0.1 });
      Object.assign(sea.town, { policed: () => policed });
      expect(car.vx).toBe(3);
      const told = at(sea, car, BREAKS);
      expect([car.vx, car.vy, car.spin]).toEqual([0, 0, 0]);
      const own = told.filter(([what]) => what === "accuse");
      expect(own).toEqual(wanted ? [["accuse", by, 4]] : []);
      // Once.
      car.vx = 1;
      expect(at(sea, car, BREAKS + 1)).toEqual([]);
      expect(car.vx).toBe(1);
    }
  });

  test("who still stood on deck swims, and the bags that lay there float", () => {
    const { sea, car } = explodes();
    const put = (a: number, b: number, low: number) =>
      sea.walker(...on(a, b), { low, look: { dice: 0.25 } as never });
    const [here, edge, , ,] = [
      ...[put(3, 2, 6), put(3, 11.9, 4.5), put(3, 12.1, 6), put(3, 2, 4.49)],
    ];
    const bag = (b: number, h: number) => {
      const [x, y] = on(-4, b);
      const own = { x, y, h };
      sea.supplies.all.push(own as never);
      return own;
    };
    const bags = [bag(0, 6), bag(11.9, 7.49), bag(0, 4.51), bag(0, 7.51), bag(12.1, 6), bag(0, 4)];
    const told = at(sea, car, BREAKS);
    const dives = told.filter(([what]) => what === "flash" || what === "leaves");
    expect(dives).toEqual(
      [here, edge].flatMap((w) => [
        ["leaves", w?.id],
        ["flash", "plunge", w?.x, w?.y, 2.25],
      ]),
    );
    expect(sea.walkers).toHaveLength(2);
    expect(bags.map((b) => b.h)).toEqual([0, 0, 0, 7.51, 6, 4]);
  });

  test("all the oil that was in it burns, in a round patch twice as long as it is wide", () => {
    const ann = { id: "ann" } as unknown as Guest;
    const { sea, car } = explodes({ by: ann });
    sea.oil.length = 0;
    // The dice of this moment: nothing leaked, and one step was before it.
    at(sea, car, BREAKS);
    expect(sea.oil).toHaveLength(22);
    for (const [k, p] of sea.oil.entries()) {
      const [way, far] = [k * 2.4, 4 + 9.4 * Math.sqrt(k)];
      const [x, y] = on(Math.cos(way) * (far + 14), Math.sin(way) * far * 0.85);
      const burns = 300 * (1 - 0.35 * dice(0, 1, k)) * (k < 9 ? 1 : 0.8);
      const own = { x: expect.closeTo(x, 6), y: expect.closeTo(y, 6), lit: 0, by: ann };
      expect(p, `${k}`).toMatchObject({ ...own, burns: expect.closeTo(burns, 6) });
      expect(p.wide).toBeCloseTo(7 + 5 * dice(0, 1, k + 40), 9);
    }
  });

  test("ten of its containers come up beside it, on both sides, and drift away from it", () => {
    const { sea, car } = explodes();
    at(sea, car, BREAKS);
    const boxes = sea.loose.filter((c) => c !== car);
    expect(boxes).toHaveLength(FLOATS);
    const [c, s] = [Math.cos(DIR), Math.sin(DIR)];
    for (const [k, box] of boxes.entries()) {
      const roll = (n: number) => dice(0, 1, k + n);
      const side = k % 2 === 0 ? 1 : -1;
      const [x, y] = on(
        -38 + (Math.floor(k / 2) + 0.2 + 0.6 * roll(80)) * 15,
        side * (SHIP.wide / 2 + 5 + 9 * roll(120)),
      );
      const own = { h: -1.1, driven: false, aboard: [], dice: roll(240) };
      expect(box, `${k}`).toMatchObject({
        x: expect.closeTo(x, 6),
        y: expect.closeTo(y, 6),
        ...own,
      });
      expect([box.vx, box.vy, box.dir]).toEqual(
        near([-s * side * 4, c * side * 4, roll(200) * Math.PI * 2]),
      );
      expect(box.colour).toBe(BOX_PAINT[Math.floor(roll(160) * BOX_PAINT.length)]);
      expect([box.vehicle.name, bobs(box)]).toEqual(["steelbox1", true]);
    }
  });

  test("and those go under seven minutes after that", () => {
    const { sea, car } = explodes();
    at(sea, car, BREAKS);
    steps(sea, 420 * 60 - 3);
    expect(sea.loose).toHaveLength(FLOATS + 1);
    steps(sea, 5);
    expect(sea.loose).toEqual([car]);
  });

  test("neither oil nor containers on land", () => {
    const { sea, car } = explodes();
    sea.oil.length = 0;
    const [x, y] = on(0, 0);
    sea.land.push({ x, y, r: 400 });
    at(sea, car, BREAKS);
    expect([sea.oil, sea.loose]).toEqual([[], [car]]);
  });
});

describe("a container that floats", () => {
  test("lies lower than any on land", () => {
    const sea = paperShips();
    const is = (name: string, h: number) => bobs(Object.assign(sea.boat(name, 0, 0), { h }));
    expect([is("steelbox1", -0.51), is("steelbox1", -0.49), is("merrow", -1)]).toEqual([
      ...[true, false, false],
    ]);
  });

  test("goes under after seven minutes, and the time on a hook does not count", () => {
    const sea = paperShips();
    const box = Object.assign(sea.boat("steelbox1", 7, 8), { h: -1.1 });
    const land = sea.boat("steelbox1", 7, 8);
    steps(sea, 60);
    sea.held.add(box);
    steps(sea, 60);
    sea.held.clear();
    steps(sea, 420 * 60 - 61);
    expect(sea.loose).toEqual([box, land]);
    steps(sea, 2);
    expect(sea.loose).toEqual([land]);
    expect(sea.told).toEqual([
      ["flash", "plunge", 7, 8, 1],
      ["remove", box.id],
    ]);
  });

  test("is beside their boat when one of three spots along that reaches it", () => {
    const sea = paperShips();
    // So long that there is room between them, and a container so small that only one gets there.
    const boat = sea.boat("dead-weight", X, Y, DIR);
    const who = sea.guest(X, Y, { car: boat });
    const box = Object.assign(sea.boat("steelbox1", 0, 0, DIR), { h: -1.1, long: 0.1, wide: 0.1 });
    const reach = boat.wide / 2 + 1.7 + 0.05;
    const at = (a: number, b: number) => {
      const [x, y] = on(a, b);
      Object.assign(box, { x, y });
      return sea.spills.beside(who) === box;
    };
    for (const k of [-0.4, 0, 0.4]) {
      const a = k * boat.long;
      const edges = (far: number) => [at(a, far), at(a, -far), at(a + far, 0), at(a - far, 0)];
      expect(edges(reach - 0.02), `${k}`).toEqual([true, true, true, true]);
      expect(edges(reach + 0.02), `${k}`).toEqual([false, false, false, false]);
    }
    at(0, reach - 1);
    const can = (hero: object) => {
      Object.assign(who.hero, { car: null, rides: null }, hero);
      return sea.spills.beside(who) === box;
    };
    expect([can({ car: boat }), can({ rides: boat }), can({})]).toEqual([true, true, false]);
    const [car, ship] = [sea.boat("merrow", X, Y, DIR), sea.boat("debtor", X, Y, DIR)];
    // As big as that boat, so it is not for how far they reach.
    for (const c of [car, ship]) Object.assign(c, { long: boat.long, wide: boat.wide });
    expect([can({ car }), can({ car: ship })]).toEqual([false, false]);
    // On land it is only a container.
    box.h = 0;
    expect(can({ car: boat })).toBe(false);
  });

  test("gives cash or a weapon to who pulls it open, and is gone", () => {
    const ARMS = ["smg", "rocket", "grenade", "rifle", "launcher", "shotgun"];
    const finds = new Set<unknown>();
    for (let ticks = 0; ticks < 40; ticks++) {
      const roll = (k: number) => dice(1, ticks, k);
      for (const carries of [true, false]) {
        const sea = paperShips();
        steps(sea, ticks);
        const got: unknown[] = [];
        const takes = (o: { what: string }) => {
          got.push(o);
          return carries || o.what === "crate";
        };
        const who = sea.guest(0, 0, {}, { takes } as never);
        const box = Object.assign(sea.boat("steelbox1", 7, 8), { h: -1.1 });
        sea.spills.opens(who, box);
        const at = { id: 0, x: 7, y: 8, h: 0, from: "", shop: 0 };
        const arm = { ...at, what: ARMS[Math.floor(roll(1) * 6)], much: 0 };
        const much = 200 + Math.round((roll(3) * 300) / 50) * 50;
        const crate = { ...at, what: "crate", much };
        const armed = roll(2) < 0.4;
        expect(got).toEqual(armed ? (carries ? [arm] : [arm, crate]) : [crate]);
        if (armed) finds.add(arm.what);
        const shatter = { kind: "shatter", x: 7, y: 8, h: 0, vx: 1, vy: 1, made: "metal" };
        expect(sea.told).toEqual([
          ["show", shatter],
          ["flash", "plunge", 7, 8, 1],
          ["remove", box.id],
          ...(armed && carries ? [] : [["earn", who, much, 7, 8]]),
        ]);
      }
    }
    expect(finds.size).toBeGreaterThan(3);
  });

  test("but not one on land or one that is gone, and who can take nothing earns nothing", () => {
    const sea = paperShips();
    const who = sea.guest(0, 0);
    const [land, box] = [sea.boat("steelbox1", 7, 8), sea.boat("steelbox1", 7, 8)];
    sea.spills.opens(who, land);
    Object.assign(box, { h: -1.1 });
    sea.loose.splice(1, 1);
    sea.spills.opens(who, box);
    expect(sea.told).toEqual([]);
    sea.loose.push(box);
    sea.spills.opens(who, box);
    expect(sea.told.map(([what]) => what)).toEqual(["show", "flash", "remove"]);
  });
});
