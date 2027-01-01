/** Straight to a place, to try it: which one that is, and where exactly they come to stand. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { Friend } from "../people/health";
import type { Pad } from "./dealers";
import type { Loose } from "./loose";
import type { Marina } from "./marinas";
import { policeTown } from "./testpolice";
import { PLAIN, testSpot } from "./testspot";
import { LADDER, SHIP, type Vessel } from "./vessel";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

const start = () => {
  const own = policeTown(city, HERE);
  own.police.strength = "off";
  own.run(STEP);
  const { me, hero } = own;
  Object.assign(hero, { x: 100, y: 200, h: 3, z: 2, v: 1 });
  /** Where they are now. */
  const at = () => [hero.x, hero.y, hero.h, hero.z];
  return { ...own, me, hero, at };
};
let own: ReturnType<typeof start>;
beforeEach(() => {
  own = start();
});

describe("a spot on the map", () => {
  test("the pavement that is the closest", () => {
    const { me, town, at } = own;
    const pavement = vi.spyOn(town.ground, "pavement").mockReturnValue({ x: 7, y: 8 } as never);
    expect(me.visitPavement(1, 2)).toBe(true);
    expect(pavement).toHaveBeenLastCalledWith(1, 2);
    expect(at()).toEqual([7, 8, 0, 0]);
  });

  test("right there, but not inside a building", () => {
    const { me, hero, town, flow, at } = own;
    vi.spyOn(town.ground, "pavement").mockReturnValue({ x: 7, y: 8 } as never);
    // It lies at an angle: ten metres along one way, and six along the other.
    const house = { x: 50, y: 60, ux: 0.6, uy: 0.8, width: 10, depth: 6 };
    const houses = vi.spyOn(flow.finder, "housesIn").mockReturnValue(new Set([house as never]));
    const visit = (a: number, b: number) => {
      const [x, y] = [50 + a * 0.6 - b * 0.8, 60 + a * 0.8 + b * 0.6];
      Object.assign(hero, { h: 3, z: 2 });
      expect(me.visitSpot(x, y)).toBe(true);
      expect(houses).toHaveBeenLastCalledWith(x, y, x, y);
      expect([hero.h, hero.z]).toEqual([0, 0]);
      if (hero.x === 7) return "before it";
      expect([hero.x, hero.y]).toEqual([x, y]);
      return "there";
    };
    expect([visit(5.55, 0), visit(5.65, 0)]).toEqual(["before it", "there"]);
    expect([visit(-5.55, 0), visit(-5.65, 0)]).toEqual(["before it", "there"]);
    expect([visit(0, 3.55), visit(0, 3.65)]).toEqual(["before it", "there"]);
    expect([visit(0, -3.55), visit(0, -3.65)]).toEqual(["before it", "there"]);
    expect([visit(5, 3), visit(5.7, 3.7)]).toEqual(["before it", "there"]);
    houses.mockReturnValue(new Set());
    expect(visit(0, 0)).toBe("there");
    expect(at()).toEqual([50, 60, 0, 0]);
  });
});

describe("the airport", () => {
  const gate = { x: 500, y: 600, dx: 0.6, dy: 0.8 };
  const field = (ax: number, more = {}) => ({ ax, ay: 200, small: false, gates: [gate], ...more });
  const airports = (...all: object[]) => {
    Object.assign(own.flow, { city: { islands: all.map((f) => ({ airfields: [f] })) } });
  };

  test("beside the first stand of the closest one, and further off when it is big", () => {
    const { me, hero } = own;
    airports(field(900, { gates: [] }), field(150));
    expect(me.airportSpot()).toEqual({
      x: 500 - 0.6 * 16 - 0.8 * 25,
      y: 600 - 0.8 * 16 + 0.6 * 25,
      dx: 0.8,
      dy: -0.6,
    });
    airports(field(-50, { gates: [] }), field(120, { small: true }), field(300));
    const to = me.airportSpot();
    expect(to).toMatchObject({ x: 500 - 0.6 * 4 - 0.8 * 9, y: 600 - 0.8 * 4 + 0.6 * 9 });
    expect(me.visitAirport()).toBe(true);
    expect(hero).toMatchObject({ ...to, h: 0 });
    Object.assign(hero, { x: 100, y: 200 });
    airports(field(100, { ay: 190, small: true }), field(100, { ay: 20 }));
    expect(me.airportSpot()).toEqual(to);
  });
  test("not when there is none, or no stand", () => {
    const { me, at } = own;
    for (const all of [[], [field(120, { gates: [] })]]) {
      airports(...all);
      expect([me.airportSpot(), me.visitAirport()]).toEqual([null, false]);
    }
    expect(at()).toEqual([100, 200, 3, 2]);
  });
});

test("a highway: in a car at the foot of the closest way up", () => {
  const { me, hero, town, flow } = own;
  const car = { driven: true } as Loose;
  const free = vi.spyOn(town, "free").mockReturnValue(car);
  /** Six points along the deck, with how high they are. */
  const path = (x: number, y = 210) => [0, 1, 2, 3, 4, 5].flatMap((k) => [x + k * 3, y + k * 4, k]);
  const ramps = (...all: object[]) => {
    Object.assign(flow, { city: { islands: [{ viaducts: all.map((r) => ({ ramps: [r] })) }] } });
  };
  ramps(
    { off: true, way: 1, path: path(100) },
    { way: 1, path: path(400) },
    { way: 1, path: path(130) },
  );
  expect(me.visitHighway()).toBe(true);
  expect(free.mock.lastCall?.slice(1)).toEqual([
    ...[[214, 70, 58], 0.4, 130, 210, expect.closeTo(Math.atan2(4, 3), 9)],
  ]);
  expect(free.mock.lastCall?.[0]).toBe(vehicleOf("merrow"));
  expect(car.driven).toBe(false);
  expect(hero).toMatchObject({ x: 130, y: 210, h: 0, z: 0, car });
  expect([hero.dx, hero.dy]).toEqual([expect.closeTo(0.6, 9), expect.closeTo(0.8, 9)]);
  // The closest, whichever way that is.
  for (const [near, far] of [
    [path(130), path(30)],
    [path(100), path(100, 40)],
  ]) {
    Object.assign(hero, { x: 100, y: 200, car: null });
    ramps({ way: 1, path: far }, { way: 1, path: near });
    me.visitHighway();
    expect([hero.x, hero.y]).toEqual(near?.slice(0, 2));
  }
  // Who drives the other way begins at its end.
  Object.assign(hero, { x: 100, y: 200, car: null });
  ramps({ way: -1, path: path(130) });
  expect(me.visitHighway()).toBe(true);
  expect(hero).toMatchObject({ x: 145, y: 230 });
  expect([hero.dx, hero.dy]).toEqual([expect.closeTo(-0.6, 9), expect.closeTo(-0.8, 9)]);
  ramps({ off: true, way: 1, path: path(100) });
  expect(me.visitHighway()).toBe(false);
  expect(hero.x).toBe(145);
});

describe("who buys", () => {
  const pad = (what: Pad["what"], x: number, more: Partial<Pad> = {}) =>
    ({ what, name: "", slogan: "", x, y: 200, dx: 0.6, dy: 0.8, crane: null, ...more }) as Pad;
  const buyers = (...all: Pad[]) => vi.spyOn(own.town.dealers, "all", "get").mockReturnValue(all);

  test("the closest of a kind, that they are not at already", () => {
    const { me } = own;
    const [near, far, other] = [pad("chop", 120), pad("chop", 60), pad("press", 101)];
    buyers(far, other, near);
    expect(me.closestDealer("chop")).toBe(near);
    expect(me.closestDealer("chop", 19)).toBe(near);
    expect(me.closestDealer("chop", 21)).toBe(far);
    expect(me.closestDealer("chop", 41)).toBeNull();
    // Also when they stand right on it.
    buyers(pad("chop", 100));
    expect(me.closestDealer("chop")?.x).toBe(100);
    expect(me.closestDealer("dock")).toBeNull();
  });
  test("on foot before the mat, with their face to it", () => {
    const { me, hero, at } = own;
    buyers(pad("chop", 124), pad("press", 126), pad("dock", 150, { foot: { x: 148, y: 201 } }));
    // This close by it is another one that they want.
    expect(me.visitDealer("chop")).toBe(false);
    expect(at()).toEqual([100, 200, 3, 2]);
    expect(me.visitDealer("press")).toBe(true);
    expect(hero).toMatchObject({ x: 126 - 0.6 * 9, y: 200 - 0.8 * 9, dx: 0.6, dy: 0.8 });
    expect(me.visitDealer("dock")).toBe(true);
    expect(hero).toMatchObject({ x: 148, y: 201, dx: -0.6, dy: -0.8 });
    // Further back from a chop shop is the street.
    expect(me.visitDealer("press")).toBe(false);
    buyers(pad("chop", 300));
    expect(me.visitDealer("chop")).toBe(true);
    expect(hero).toMatchObject({ x: 300 - 0.6 * 3, y: 200 - 0.8 * 3, dx: 0.6, dy: 0.8 });
  });
});

describe("boats", () => {
  const boat = (key: string) => ({ key }) as Marina["boats"][number];
  const marina = (name: string, x: number, ...keys: string[]) =>
    ({ name, x, y: 200, boats: keys.map(boat) }) as unknown as Marina;

  test("the closest ones are those of the town", () => {
    const { me, town } = own;
    const near = vi.spyOn(town, "boatsNear").mockReturnValue([]);
    expect(me.boats()).toEqual([]);
    expect(near).toHaveBeenLastCalledWith(100, 200, 4);
    me.boats(9);
    expect(near).toHaveBeenLastCalledWith(100, 200, 9);
  });
  test("where many lie, with how many are left", () => {
    const { me, hero, town, at } = own;
    const all = [
      marina("far", 180, "a", "b"),
      marina("empty", 101, "c"),
      marina("near", 60, "d", "e", "f"),
      marina("one boat", 500, "g"),
    ];
    vi.spyOn(town, "marinas", "get").mockReturnValue(all);
    for (const key of ["c", "e"]) town.stands.take(key, 0, 0);
    expect(me.marinas).toEqual([
      { n: 2, name: "near", x: 60, y: 200, left: 2, far: 40 },
      { n: 0, name: "far", x: 180, y: 200, left: 2, far: 80 },
      { n: 3, name: "one boat", x: 500, y: 200, left: 1, far: 400 },
    ]);
    const berth = vi.spyOn(town, "berthAt").mockReturnValue({ x: 5, y: 6 } as never);
    expect(me.marinaAt(2)).toEqual({ x: 5, y: 6 });
    expect(berth).toHaveBeenLastCalledWith(all[2], 100, 200);
    expect(me.marinaAt(7)).toBeNull();
    expect(me.visitMarina(7)).toBe(false);
    expect(at()).toEqual([100, 200, 3, 2]);
    expect(me.visitMarina(2)).toBe(true);
    expect([hero.x, hero.y]).toEqual([5, 6]);
  });
  test("on the pier beside one of them", () => {
    const { me, hero, town, at } = own;
    const [one, other] = [boat("a"), boat("b")];
    Object.assign(town.stands, { moored: [one, other] });
    const berth = vi.spyOn(town, "berth").mockReturnValue({ x: 5, y: 6, dx: 0, dy: 1 } as never);
    expect(me.boatAt("b")).toMatchObject({ x: 5, y: 6 });
    expect(berth).toHaveBeenLastCalledWith(other);
    expect([me.boatAt("c"), me.visitBoat("c")]).toEqual([null, false]);
    expect(at()).toEqual([100, 200, 3, 2]);
    expect(me.visitBoat("a")).toBe(true);
    expect(hero).toMatchObject({ x: 5, y: 6, dx: 0, dy: 1 });
  });
});

test("the closest stop of a line", () => {
  const { me, hero, at } = own;
  const closest = vi.fn().mockReturnValue(null);
  Object.assign(me, { travels: null });
  expect(me.visitStop("tram")).toBe(false);
  Object.assign(me, { travels: { now: null, closest } });
  expect(me.visitStop("tram")).toBe(false);
  expect(closest).toHaveBeenLastCalledWith("tram", 100, 200);
  expect(at()).toEqual([100, 200, 3, 2]);
  closest.mockReturnValue({ x: 5, y: 6 });
  expect(me.visitStop("tram")).toBe(true);
  expect([hero.x, hero.y]).toEqual([5, 6]);
});

describe("container ships", () => {
  const ship = (id: number, x: number, more = {}, name: string = SHIP.name) =>
    ({ car: { id, x, y: 200, damage: 0, vehicle: vehicleOf(name), ...more } }) as unknown as Vessel;
  const friend = (id: string, x: number, h: number): Friend => ({
    ...{ id, name: id, x, y: 200, h, shop: 0, state: "walk" },
  });

  test("those on their round, the real ones, and those that a friend is on", () => {
    const { me, town, flow } = own;
    const rounds = vi
      .spyOn(flow.rounds, "ships")
      .mockReturnValue([{ id: "x", x: 700, y: 200 } as never]);
    const real = [ship(4, 300), ship(5, 320, { damage: 100 }), ship(6, 340, {}, "bobber")];
    vi.spyOn(town.ships, "all", "get").mockReturnValue(real);
    const wet = vi.spyOn(town.ground, "wet").mockReturnValue(true);
    const known = () => me.cargoShips.map(({ id }) => id);
    expect(me.cargoShips).toEqual([
      { id: "c4", x: 300, y: 200, far: 200 },
      { id: "rx", x: 700, y: 200, far: 600 },
    ]);
    expect(rounds).toHaveBeenLastCalledWith(flow.time);
    me.friends = [friend("bo", 150, SHIP.deck + 1.45)];
    expect(me.cargoShips[0]).toEqual({ id: "fbo", x: 150, y: 200, far: 50 });
    me.friends = [friend("bo", 150, SHIP.deck + 1.55)];
    expect(known()).toEqual(["c4", "rx"]);
    me.friends = [friend("bo", 150, SHIP.deck - 1.55)];
    expect(known()).toEqual(["c4", "rx"]);
    // The one that they are on is there already.
    me.friends = [friend("bo", 300 - SHIP.long + 1, SHIP.deck)];
    expect(known()).toEqual(["c4", "rx"]);
    me.friends = [friend("bo", 300 - SHIP.long - 1, SHIP.deck), friend("al", 190, SHIP.deck)];
    expect(known()).toEqual(["fbo", "c4", "rx"]);
    // On a roof that is as high.
    wet.mockReturnValue(false);
    expect(known()).toEqual(["c4", "rx"]);
    expect(wet).toHaveBeenLastCalledWith(190, 200);
  });

  /** They ask for a ship that a friend is on, far away at sea. Nothing of it is there yet. */
  const goes = () => {
    const { me, hero, town, flow, run } = own;
    vi.spyOn(town.crews, "tick").mockImplementation(() => {});
    const [round, other] = flow.rounds.ships(flow.time);
    if (!round || !other) throw new Error("No two ships in this city");
    const { x, y } = round;
    vi.spyOn(flow.rounds, "ships").mockReturnValue([]);
    me.friends = [{ ...friend("bo", x, SHIP.deck), y }];
    expect(me.visitShip("fal")).toBe(false);
    expect([hero.x, hero.y]).toEqual([100, 200]);
    expect(me.visitShip("fbo")).toBe(true);
    expect([hero.x, hero.y, hero.h, hero.z]).toEqual([x, y, 0, 0]);
    me.friends = [];
    /** The town makes a real one of it, so many metres off. */
    const comes = (off = 0, name: string = SHIP.name, at = { x, y }) => {
      const car = town.free(vehicleOf(name), [9, 9, 9], 0.4, at.x + off, at.y, 0);
      car.driven = false;
      return car;
    };
    const isUp = () => hero.h > SHIP.deck - 0.5;
    return { me, hero, town, run, comes, isUp, other };
  };

  test("they swim there until it is, and then they stand at the top of its ladder", () => {
    const { hero, town, run, comes, isUp } = goes();
    run(2);
    expect(isUp()).toBe(false);
    comes();
    Object.assign(hero, { down: 0.4, vz: 1 });
    run(STEP);
    const [vessel] = town.ships.all;
    const [x, y] = vessel?.toMap(LADDER.a, SHIP.wide / 2 - 1.6) ?? [];
    expect(hero.x).toBeCloseTo(x ?? 0, 1);
    expect(hero.y).toBeCloseTo(y ?? 0, 1);
    expect(hero).toMatchObject({ h: SHIP.deck, v: 0, z: 0, vz: 0, swims: false, down: 0 });
    // They stay up there, and only once.
    run(1);
    expect(isUp()).toBe(true);
    Object.assign(hero, { x: HERE.x, y: HERE.y, h: 0 });
    run(0.2);
    expect(isUp()).toBe(false);
  });
  test("up there they do not swim, and whoever sits in something is not touched at all", () => {
    for (const sits of [false, true]) {
      own = start();
      const { me, hero, town } = own;
      vi.spyOn(town.ships, "all", "get").mockReturnValue([
        Object.assign(ship(4, 300), { toMap: () => [310, 205] }),
      ]);
      expect(me.visitShip("c4")).toBe(true);
      Object.assign(hero, { swims: true, car: sits ? ({} as Loose) : null });
      me.deck.getsAboard();
      const up = { x: 310, y: 205, h: SHIP.deck, swims: false };
      expect(hero).toMatchObject(sits ? { x: 300, y: 200, h: 0, swims: true } : up);
    }
  });
  test("from the one to the other: the first does not take them along any more", () => {
    const { me, hero, town, run, comes, isUp, other } = goes();
    const first = comes();
    run(0.5);
    expect(isUp()).toBe(true);
    const second = comes(0, SHIP.name, other);
    // It sails away while they leave it.
    first.vx = 30;
    run(STEP);
    expect(me.visitShip(`c${second.id}`)).toBe(true);
    first.vx = 30;
    run(STEP);
    expect(isUp()).toBe(true);
    const vessel = town.ships.all.find((v) => v.car === second);
    const [lx = 0, ly = 0] = vessel?.toMap(LADDER.a, SHIP.wide / 2 - 1.6) ?? [];
    expect(Math.hypot(hero.x - lx, hero.y - ly)).toBeLessThan(0.05);
  });
  test("not when it takes too long", () => {
    const early = goes();
    early.run(5.8);
    early.comes();
    early.run(STEP * 2);
    expect(early.isUp()).toBe(true);
    own = start();
    const late = goes();
    late.run(6.3);
    late.comes();
    late.run(STEP * 2);
    expect(late.isUp()).toBe(false);
  });
  test("nor on one that is another ship, or when they sit in something by then", () => {
    const far = goes();
    far.comes(SHIP.long + 3);
    far.run(STEP * 2);
    expect(far.isUp()).toBe(false);
    own = start();
    const small = goes();
    // Somebody can stand on this one too, and it is no container ship.
    const yacht = small.comes(0, "dead-weight");
    const decks = vi.spyOn(small.town.ships, "all", "get");
    small.run(0.3);
    expect(decks.mock.results.some(({ value }) => value[0]?.car === yacht)).toBe(true);
    // The top of its ladder would be fifty metres from here.
    expect(Math.hypot(small.hero.x - yacht.x, small.hero.y - yacht.y)).toBeLessThan(35);
    // Right when it comes, and before that.
    own = start();
    const busy = goes();
    busy.hero.car = busy.comes(40, "bobber");
    busy.comes();
    busy.run(STEP);
    expect(busy.hero.h).toBeLessThan(1);
    own = start();
    const { hero, town, run, comes } = goes();
    const boat = town.free(vehicleOf("bobber"), [9, 9, 9], 0.4, hero.x + 40, hero.y, 0);
    boat.driven = false;
    hero.car = boat;
    run(STEP * 2);
    hero.car = null;
    Object.assign(hero, { x: boat.x, y: boat.y, swims: true });
    comes();
    run(STEP * 2);
    expect(hero.h).toBeLessThan(1);
  });
});
