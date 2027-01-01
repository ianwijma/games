/**
 * What somebody does in a safehouse, on paper: coming home, waiting for the next day, reading how the last one went, and the door at the
 * water. Always with a second one of everything: another player in the same town, and another safehouse that is built the other way round,
 * with another look and at another slant. Only where the two stand is made up. Their floor and their walls are those of the game.
 */
import { describe, expect, test, vi } from "vitest";
import { type Car, parked } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { when } from "../../play/testwhen";
import { World } from "../../play/world";
import { roomOf } from "../../shops/floors";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { BOATS, BOTH, HALL } from "./testdens";
import type { WaterDoor } from "./types";

/** The whole width of one: in the second one everything lies so far from the other side. */
const WIDE = 38;
const across = (unit: Unit, a: number) => (unit === BOATS ? WIDE - a : a);

/** A town with two hatches, that look another way. The first one of the list is never the closest. */
function paper() {
  const hall: WaterDoor = { unit: HALL, x: 400, y: 50, dx: 0.8, dy: 0.6 };
  const boats: WaterDoor = { unit: BOATS, x: 430, y: 50, dx: -0.28, dy: 0.96 };
  return {
    hall,
    boats,
    waterDoors: [boats, hall] as readonly WaterDoor[],
    stands: { roomIn: (unit: Unit) => ({ room: roomOf(unit) }), taken: new Set<string>() },
    opens: vi.fn(),
  };
}

/** Somebody in that town, hurt and on their way. Every question about them is that of the game. */
function player(town = paper(), at = { x: 0, y: 0 }) {
  const hero = {
    ...{ ...at, dx: 1, dy: 0, v: 3, vx: 1, vy: 1, h: 0, z: 0, vz: 0, down: 2 },
    ...{ swims: false, car: null as Car | null, rides: null as Car | null },
  };
  const arrives: unknown[][] = [];
  const me: World = Object.create(World.prototype);
  const own = {
    ...{ hero, town, inside: null, shut: null, inBed: null, report: null, shops: new Map() },
    ...{ travels: { now: { kind: "ride" } }, machines: { run: null }, law: { cuffs: false } },
    ...{ custody: { arrested: false }, plays: { seat: null }, care: { inBed: null } },
    rooms: { reopens: vi.fn() },
    /** As in the game: on the pavement beside that spot, as good as new, and out of whatever they were in. */
    arrive(x: number, y: number) {
      arrives.push([x, y]);
      const still = { down: 0, h: 0, z: 0, vz: 0, vx: 0, vy: 0, swims: false, rides: null };
      me.send({ x: x + 6, y: y - 7, ...still });
    },
  };
  for (const [name, value] of Object.entries(own)) {
    Object.defineProperty(me, name, { value, writable: true, configurable: true });
  }
  /** Where they are in the room that they are in, by the plan that all safehouses share. */
  const spot = () => {
    const { inside } = me;
    if (!inside) return null;
    const { a, b } = inside.toRoom(hero.x, hero.y);
    return [Number(across(inside.unit, a).toFixed(3)), Number(b.toFixed(3))];
  };
  /** They stand still there, by that plan. */
  const goes = (a: number, b: number) => {
    if (!me.inside) throw new Error("not in a safehouse");
    const { unit } = me.inside;
    const [x, y] = onMapOf(unit, across(unit, a), b);
    Object.assign(hero, { x, y, v: 0, down: 0 });
  };
  return { me, hero, town, arrives, spot, goes };
}

describe("coming home", () => {
  test("the two on paper are no twins", () => {
    const [one, other] = BOTH.map(roomOf);
    expect([one?.door, other?.door]).toEqual([14, 24]);
    expect(one?.halls?.den?.style).not.toBe(other?.halls?.den?.style);
  });

  test("each has a place of their own, six in a row, in each of the two", () => {
    for (const unit of BOTH) {
      const town = paper();
      const seats = [0, 1, 5, 6, 7].map((n) => {
        const own = player(town);
        own.me.comeHome(unit, n);
        expect(own.me.inside?.unit).toBe(unit);
        return own.spot();
      });
      expect(seats).toEqual([
        [15, 15.6],
        [16.6, 15.6],
        [23, 15.6],
        [15, 14.4],
        [16.6, 14.4],
      ]);
    }
  });

  test("they get better by way of the city, and then stand in there, and not on the pavement", () => {
    for (const unit of BOTH) {
      const { me, hero, arrives } = player();
      me.comeHome(unit, 1);
      expect(arrives).toEqual([[hero.x, hero.y]]);
      expect(hero).toMatchObject({ dx: -unit.uy, dy: unit.ux, v: 0, down: 0, h: 0 });
      // Whoever was on a train is not any more.
      expect(me.travels?.now).toBeNull();
    }
  });

  test("out of a car or a boat, and that stays where it was", () => {
    for (const by of ["car", "rides"] as const) {
      const { me, hero, spot } = player();
      const car = parked(vehicleOf("merrow"), 7, 8, 0);
      Object.assign(hero, { [by]: car });
      me.comeHome(HALL, 0);
      expect([hero.car, hero.rides, spot()]).toEqual([null, null, [15, 15.6]]);
      expect([car.x, car.y]).toEqual([7, 8]);
    }
  });

  test("for the night the door of that one is shut, and in the morning it is open", () => {
    const { me } = player();
    me.comeHome(HALL, 0);
    expect(me.shut).toBe(HALL);
    me.comeHome(BOATS, 0, true);
    expect(me.shut).toBe(BOATS);
    me.comeHome(HALL, 0, false);
    expect([me.shut, me.inside?.unit]).toEqual([null, HALL]);
  });

  test("who comes in later moves nobody, and everybody has a room of their own", () => {
    const town = paper();
    const [first, second, late] = [player(town), player(town), player(town)];
    first.me.comeHome(HALL, 0);
    second.me.comeHome(HALL, 1);
    first.goes(27, 6);
    late.me.comeHome(HALL, 2);
    expect([first, second, late].map((p) => p.spot())).toEqual([
      [27, 6],
      [16.6, 15.6],
      [18.2, 15.6],
    ]);
    expect(new Set([first, second, late].map((p) => p.me.inside)).size).toBe(3);
    expect(town.opens).toHaveBeenCalledTimes(3);
  });

  test("a room that is furnished already is not made again", () => {
    const { me, town } = player();
    me.comeHome(HALL, 0);
    const { inside } = me;
    me.comeHome(BOATS, 0);
    expect(me.inside).not.toBe(inside);
    me.comeHome(HALL, 3, false);
    expect(me.inside).toBe(inside);
    expect(town.opens).toHaveBeenCalledTimes(2);
  });
});

describe("before the things in there", () => {
  const MIDDLE = { go: [27.25, 6.4], screens: [20, 20.25] } as const;

  test("they wait for the next day when they stand still on that spot, in each of the two", () => {
    for (const unit of BOTH) {
      const { me, hero, goes } = player();
      const waits = () => me.waitsAtGo();
      expect(waits(), "on the street").toBe(false);
      me.comeHome(unit, 0);
      expect(waits(), "where they come in").toBe(false);
      goes(...MIDDLE.go);
      expect(waits()).toBe(true);
      expect([when(hero, { v: 0.29 }, waits), when(hero, { v: 0.31 }, waits)]).toEqual([
        true,
        false,
      ]);
      expect(when(hero, { down: 0.1 }, waits)).toBe(false);
      // The same spot of a safehouse that is built the other way round.
      goes(WIDE - MIDDLE.go[0], MIDDLE.go[1]);
      expect(waits()).toBe(false);
    }
  });

  test("they read how the day went before the screens, when there is something to read", () => {
    for (const unit of BOTH) {
      const { me, hero, goes } = player();
      const report = vi.fn();
      me.report = report;
      expect([me.canRead(), me.reads()], "on the street").toEqual([false, false]);
      me.comeHome(unit, 0);
      expect([me.canRead(), me.reads()], "where they come in").toEqual([false, false]);
      goes(...MIDDLE.screens);
      expect(me.canRead()).toBe(true);
      expect(report).not.toHaveBeenCalled();
      expect(me.reads()).toBe(true);
      expect(report).toHaveBeenCalledTimes(1);
      const reads = () => [me.canRead(), me.reads()];
      expect(when(hero, { down: 0.1 }, reads)).toEqual([false, false]);
      expect(when(me, { report: null }, reads)).toEqual([false, false]);
      // Also while they walk by.
      expect(when(hero, { v: 3 }, () => me.canRead())).toBe(true);
      expect(report).toHaveBeenCalledTimes(1);
    }
  });

  test("nothing of that is in another shop, on the very same spot", () => {
    const { me, goes } = player();
    me.report = vi.fn();
    me.comeHome(HALL, 0);
    const { inside } = me;
    if (!inside) throw new Error("nowhere");
    const { mall: _, ...shop } = inside.unit;
    const other = { unit: shop, toRoom: inside.toRoom.bind(inside) };
    goes(...MIDDLE.go);
    expect([me.waitsAtGo(), when(me, { inside: other }, () => me.waitsAtGo())]).toEqual([
      true,
      false,
    ]);
    goes(...MIDDLE.screens);
    expect([me.canRead(), when(me, { inside: other }, () => me.canRead())]).toEqual([true, false]);
  });

  test("what one of them does says nothing about a friend beside them", () => {
    const town = paper();
    const [one, other] = [player(town), player(town)];
    for (const [n, p] of [one, other].entries()) {
      p.me.comeHome(BOATS, n);
      p.me.report = vi.fn();
    }
    one.goes(...MIDDLE.go);
    other.goes(...MIDDLE.screens);
    expect([one, other].map((p) => [p.me.waitsAtGo(), p.me.canRead()])).toEqual([
      [true, false],
      [false, true],
    ]);
    expect(other.me.reads()).toBe(true);
    expect(one.me.report).not.toHaveBeenCalled();
  });
});

describe("two at one hatch", () => {
  /** Somebody on the street at this spot, on their feet. */
  const at = (town: ReturnType<typeof paper>, x: number, y = 50) => {
    const own = player(town, { x, y });
    Object.assign(own.hero, { v: 0, vx: 0, vy: 0, down: 0 });
    Object.assign(own.me.travels ?? {}, { now: null });
    return own;
  };
  /** In a boat that lies there. */
  const sails = (own: ReturnType<typeof player>) => {
    const { hero } = own;
    const boat = parked(vehicleOf("bobber"), hero.x, hero.y, 0);
    Object.assign(hero, { car: boat });
    return boat;
  };

  test("the closest one is not the first of the list, and each gets their own", () => {
    const town = paper();
    const [one, other] = [at(town, 399), at(town, 431)];
    expect(town.waterDoors[0]).toBe(town.boats);
    expect([one.me.waterDoor(), other.me.waterDoor()]).toEqual([town.hall, town.boats]);
  });

  test("both go in, in the same step, and both come up beside the front door", () => {
    const town = paper();
    const [one, other] = [at(town, 399), at(town, 401)];
    expect([one, other].map((p) => p.me.usesWaterDoor())).toEqual([true, true]);
    for (const p of [one, other]) {
      expect(p.me.inside?.unit).toBe(HALL);
      expect(p.spot()).toEqual([11.7, 2.4]);
      expect(p.hero).toMatchObject({ dx: -HALL.uy, dy: HALL.ux, v: 0 });
      // They can go back at once. It is no night, so nothing is shut.
      expect([p.me.shut, p.me.waterDoor()]).toEqual([null, town.hall]);
    }
    expect(one.me.inside).not.toBe(other.me.inside);
  });

  test("one goes out while the other one stays", () => {
    const town = paper();
    const [one, other] = [at(town, 431), at(town, 430)];
    for (const p of [one, other]) p.me.usesWaterDoor();
    expect(one.spot()).toEqual([11.7, 2.4]);
    expect(one.me.usesWaterDoor()).toBe(true);
    expect(one.me.inside).toBeNull();
    expect(one.hero).toMatchObject({ x: 430, y: 50, dx: -0.28, dy: 0.96 });
    expect([other.me.inside?.unit, other.spot()]).toEqual([BOATS, [11.7, 2.4]]);
  });

  test("each comes up at the hatch of their own safehouse, and looks at the water there", () => {
    const town = paper();
    const [one, other] = [at(town, 399), at(town, 431)];
    for (const p of [one, other]) p.me.usesWaterDoor();
    expect([one, other].map((p) => p.me.inside?.unit)).toEqual([HALL, BOATS]);
    expect([one, other].map((p) => p.me.usesWaterDoor())).toEqual([true, true]);
    expect(one.hero).toMatchObject({ x: 400, y: 50, dx: 0.8, dy: 0.6 });
    expect(other.hero).toMatchObject({ x: 430, y: 50, dx: -0.28, dy: 0.96 });
  });

  test("of two within reach it is the first of the list, and not the closest", () => {
    const town = paper();
    Object.assign(town.boats, { x: 401 });
    const { me } = at(town, 400);
    expect(me.waterDoor()).toBe(town.boats);
    town.waterDoors = [town.hall, town.boats];
    expect(me.waterDoor()).toBe(town.hall);
  });

  test("out of a boat and out of the water at once. The boat stays, and nobody is wet in there", () => {
    const town = paper();
    const [sailor, swimmer] = [at(town, 406), at(town, 403)];
    const boat = sails(sailor);
    Object.assign(swimmer.hero, { swims: true });
    // On foot both are too far from it.
    expect(when(sailor.hero, { car: null }, () => sailor.me.waterDoor())).toBeNull();
    expect(when(swimmer.hero, { swims: false }, () => swimmer.me.waterDoor())).toBeNull();
    expect([sailor, swimmer].map((p) => p.me.usesWaterDoor())).toEqual([true, true]);
    for (const p of [sailor, swimmer]) {
      expect(p.hero).toMatchObject({ car: null, rides: null, swims: false });
      expect([p.me.inside?.unit, p.spot()]).toEqual([HALL, [11.7, 2.4]]);
    }
    expect([boat.x, boat.y]).toEqual([406, 50]);
  });

  test("whoever is home for the night stays in, also when a friend goes out by day", () => {
    const town = paper();
    const [one, other] = [at(town, 400), at(town, 400)];
    for (const p of [one, other]) p.me.usesWaterDoor();
    one.me.shut = HALL;
    expect([one.me.usesWaterDoor(), other.me.usesWaterDoor()]).toEqual([false, true]);
    expect([one.me.inside?.unit, other.me.inside]).toEqual([HALL, null]);
  });
});
