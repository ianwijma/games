/**
 * For the tests of driving into things, `crashing*.test.ts`: a town where all that stands around is made by hand, and that writes down what
 * it is asked.
 */
import { expect, vi } from "vitest";
import type { Box } from "../../drive/car";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Loose } from "../loose";
import type { Nearby } from "../nearby";
import { policeTown } from "../testpolice";
import { PLAIN, testSpot } from "../testspot";

const RED: Rgb = [200, 60, 50];
/** Nothing looks along the map, or half of the sums would be about nothing. */
export const TURNS = [0.6, 2.2, -1.9];
export const STILL = { vx: 0, vy: 0, spin: 0, mass: 0 } as const;
export const near6 = (n: number) => expect.closeTo(n, 6);

/** Somebody else who plays, for a car that they pushed before. */
export const OTHER = { id: "other" } as never;

/** On the map: so many metres to the front of something, and to its right. */
export const beside = (o: { x: number; y: number; dir: number }, a: number, b = 0) => ({
  x: o.x + Math.cos(o.dir) * a - Math.sin(o.dir) * b,
  y: o.y + Math.sin(o.dir) * a + Math.cos(o.dir) * b,
});
export const copy = (c: Loose): Loose => ({ ...c, trailer: c.trailer && { ...c.trailer } });
/** Where something is and how it moves. */
export const moves = ({ x, y, dir, vx, vy, spin }: Box) => ({ x, y, dir, vx, vy, spin });

function around() {
  const walls: object[] = [];
  const wallsAt = vi.fn((_h: number) => walls);
  const near = { carts: [] as object[], kerbs: [] as object[], wallsAt };
  return { ...near, walls, nearby: near as unknown as Nearby };
}
/** A wall right across its nose, so it goes into that as fast as it drives. Below zero: behind it. */
export const across = (car: Loose, deep = 0.1): Box => {
  const way = Math.sign(deep);
  const at = beside(car, way * (car.long / 2 + 0.5) - deep);
  return { ...at, dir: car.dir, long: 1, wide: 30, ...STILL };
};

export const kerb = (at: object, more: object = {}) => ({
  ...{ key: "thing:1", dx: 1, dy: 0, h: 0, what: "loose" },
  ...at,
  ...more,
});

/** A town for one test file: call it once, at the top. `start` puts it back for each test. */
export function crashTown() {
  const city = makeCity({ ...defaults(), ...PLAIN });
  const HERE = testSpot(city);

  /** One for all tests: with a new one for each, the spies on them keep more alive than there is room for. */
  const TOWN = policeTown(city, HERE);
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
      upset: vi.spyOn(town.systems.drivers, "upset").mockImplementation(nothing),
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
  return { HERE, start };
}
