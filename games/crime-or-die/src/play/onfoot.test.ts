/**
 * One step on foot: how fast, which way, and what stops them, in the open, in the water and in a shop. Everything here is made up and stands
 * on an empty floor. Real streets, houses and stairs: `world.test.ts`, `height.test.ts` and `shore.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { type Box, STEP } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { WALL } from "../shops/grid";
import { Body } from "../traffic/body";
import { boxOfCart, boxOfTractor } from "./boxes";
import { APART } from "./height";
import type { Kerb, Wall } from "./kerb";
import { boxOfKerb } from "./nearby";
import { BODY, HIT } from "./shove";
import { PLAIN, testSpot } from "./testspot";
import { sameStreet } from "./teststreet";
import type { Wish } from "./world";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const HANDS: Wish = {
  ...{ gas: 0, brake: 0, turn: 0, push: 0, toward: 0, hand: false, run: false },
};
const nothing = () => {};
const none = () => [];
const street = sameStreet(city, HERE);
const near = (n: number, digits = 9) => expect.closeTo(n, digits);

/** On an empty floor without an end. `floor` and `water` say what lies under a spot. */
const start = () => {
  const own = street();
  const { me, hero, town, flow } = own;
  Object.assign(hero, { x: HERE.x, y: HERE.y, h: 0, v: 0, dx: 1, dy: 0 });
  me.was = { x: hero.x, y: hero.y };
  Object.assign(me.near, { walls: [], kerbs: [], carts: [], panels: [], rails: [] });
  vi.spyOn(me.near, "look").mockImplementation(nothing);
  for (const what of ["haulers", "tractors", "planes"] as const) {
    vi.spyOn(town, what).mockImplementation(none);
  }
  vi.spyOn(me as unknown as { openShops(): void }, "openShops").mockImplementation(nothing);
  vi.spyOn(me.fight, "step").mockImplementation(nothing);
  const floor = vi
    .spyOn(town.floors, "at")
    .mockImplementation((_x, _y, h) => ({ z: h, gx: 0, gy: 0 }));
  const ground = vi.spyOn(town.ground, "at");
  const wets = (water: boolean) => {
    ground.mockReturnValue({ water, grip: 1, drag: 0 } as never);
  };
  wets(false);
  const shopAt = vi.spyOn(me, "shopAt").mockReturnValue(null);
  const bump = vi.spyOn(flow.people, "bump");
  bump.mockImplementation((x, y) => ({ x, y, bumped: null }));
  const fling = vi.spyOn(me, "fling").mockImplementation(nothing);
  const flash = vi.spyOn(town, "flash").mockImplementation(nothing);
  const walk = (wish: Partial<Wish> = {}) => me.move({ ...HANDS, ...wish });
  return { ...own, me, hero, town, flow, floor, ground, wets, shopAt, bump, fling, flash, walk };
};
type Own = ReturnType<typeof start>;
/** A box of this size, with its middle there. */
const boxAt = (x: number, y: number, long = 4, wide = 2, dir = 0): Box => ({
  ...{ x, y, dir, long, wide },
  ...{ vx: 0, vy: 0, spin: 0, mass: 0 },
});

describe("which way they want", () => {
  test("with a thumb, or with the keys of the screen", () => {
    const { me } = start();
    const goes = (wish: Partial<Wish>) => me.towards({ ...HANDS, ...wish });
    expect(goes({})).toEqual([0, 0, 0]);
    expect(goes({ push: 0.5, toward: 0.7 })).toEqual([
      ...[near(Math.cos(0.7)), near(Math.sin(0.7)), near(0.5)],
    ]);
    // Right and up at once is no faster than one of them.
    expect(goes({ turn: 1, gas: 1 })).toEqual([near(Math.SQRT1_2), near(-Math.SQRT1_2), 1]);
    expect(goes({ turn: -1, brake: 1 })).toEqual([near(-Math.SQRT1_2), near(Math.SQRT1_2), 1]);
    expect(goes({ brake: 0.4 })).toEqual([0, 1, 0.4]);
    expect(goes({ gas: 0.4 })).toEqual([0, -1, 0.4]);
    // A thumb goes before the keys.
    expect(goes({ push: 0.01, toward: 0, gas: 1 })).toEqual([1, 0, near(0.01)]);
  });

  test("after a drink a bit beside that", () => {
    const { me } = start();
    me.sway = 0.3;
    const [x, y, push] = me.towards({ ...HANDS, push: 0.5, toward: 0.7 });
    expect([x, y, push]).toEqual([near(Math.cos(1)), near(Math.sin(1)), near(0.5)]);
  });
});

describe("how fast", () => {
  /** What they get to, when they nearly go that fast already. */
  const pace = (goal: number, wish: Partial<Wish>, so: (own: Own) => void = nothing) => {
    const own = start();
    so(own);
    own.hero.v = goal - 0.01;
    own.walk(wish);
    return own.hero.v;
  };

  test("walking and running, by how far the thumb is out", () => {
    expect(pace(2, { push: 0.5 })).toBeCloseTo(2, 9);
    expect(pace(3.5, { push: 0.5, run: true })).toBeCloseTo(3.5, 9);
    expect(pace(0.97 * 4, { push: 0.97 })).toBeCloseTo(0.97 * 4, 9);
    expect(pace(0.98 * 7, { push: 0.98 })).toBeCloseTo(0.98 * 7, 9);
  });

  test("good shoes and coffee help who runs, and something heavy slows anybody down", () => {
    const shoes = ({ me }: Own) => Object.assign(me.style, { shoes: 1.2, awake: 0 });
    const plain = ({ me }: Own) => Object.assign(me.style, { shoes: 1, awake: 0 });
    const awake = ({ me, town }: Own) => {
      Object.assign(me.style, { shoes: 1, awake: town.now + 0.1 });
    };
    const over = ({ me, town }: Own) => {
      Object.assign(me.style, { shoes: 1, awake: town.now - 0.1 });
    };
    const heavy = ({ me }: Own) => {
      vi.spyOn(me.fight, "arm", "get").mockReturnValue({ slow: 0.6 } as never);
    };
    expect(pace(7 * 1.2, { push: 1 }, shoes)).toBeCloseTo(7 * 1.2, 9);
    expect(pace(2, { push: 0.5 }, shoes)).toBeCloseTo(2, 9);
    expect(pace(7 * 1.12, { push: 1 }, awake)).toBeCloseTo(7 * 1.12, 9);
    expect(pace(7, { push: 1 }, over)).toBeCloseTo(7, 9);
    expect(pace(4 * 0.6, { push: 1 }, heavy)).toBeCloseTo(4 * 0.6, 9);
    pace(1, {}, plain);
  });

  test("in the water slowly, and faster for who would run", () => {
    const wet = ({ wets }: Own) => wets(true);
    expect(pace(0.5 * 1.7, { push: 0.5 }, wet)).toBeCloseTo(0.5 * 1.7, 9);
    expect(pace(3.2, { push: 1 }, wet)).toBeCloseTo(3.2, 9);
    expect(pace(0.5 * 3.2, { push: 0.5, run: true }, wet)).toBeCloseTo(0.5 * 3.2, 9);
  });

  test("not at once, and they stop faster than they begin", () => {
    const { hero, walk } = start();
    walk({ push: 1 });
    expect(hero.v).toBeCloseTo(22 * STEP, 9);
    hero.v = 6;
    walk();
    expect(hero.v).toBeCloseTo(6 - 28 * STEP, 9);
  });

  test("they go that far, and count their steps", () => {
    const { me, hero, walk } = start();
    const { steps } = hero;
    hero.v = 2;
    walk({ push: 0.5, toward: 0.7 });
    expect(hero.x).toBeCloseTo(HERE.x + Math.cos(0.7) * 2 * STEP, 9);
    expect(hero.y).toBeCloseTo(HERE.y + Math.sin(0.7) * 2 * STEP, 9);
    expect(hero.steps - steps).toBeCloseTo(2 * STEP, 9);
    expect(me.goes).toEqual([near(Math.cos(0.7)), near(Math.sin(0.7))]);
    // They turn to that side bit by bit.
    const dir = 0.7 * (1 - Math.exp(-STEP * 16));
    expect([hero.dx, hero.dy]).toEqual([near(Math.cos(dir)), near(Math.sin(dir))]);
    // Without a push they slip on the way that they went, whichever way they look.
    const at = { x: hero.x, y: hero.y };
    Object.assign(hero, { dx: 0, dy: 1 });
    walk();
    expect(hero.x).toBeCloseTo(at.x + Math.cos(0.7) * hero.v * STEP, 9);
    expect(hero.y).toBeCloseTo(at.y + Math.sin(0.7) * hero.v * STEP, 9);
    expect([hero.dx, hero.dy]).toEqual([0, 1]);
  });
});

describe("in the water", () => {
  test("they come up to it slowly, and only a wall stops them", () => {
    const { me, hero, wets, bump, walk } = start();
    wets(true);
    hero.h = -2;
    me.near.walls = [boxAt(HERE.x + 2.3, HERE.y) as Wall];
    me.near.kerbs = [{ what: "tree", round: 1, x: HERE.x, y: HERE.y + 0.5, h: -1.8 } as Kerb];
    walk();
    expect([hero.swims, hero.h]).toEqual([true, near(-1.8)]);
    // The side of that wall is at 0.3.
    expect(hero.x).toBeCloseTo(HERE.x + 0.3 - BODY, 9);
    expect(hero.y).toBeCloseTo(HERE.y, 9);
    expect(bump).not.toHaveBeenCalled();
    wets(false);
    walk();
    expect(hero.swims).toBe(false);
  });

  test("the ground is asked where they are, as low as they are", () => {
    for (const [h, swims, below] of [
      [0, false, false],
      [0.1 - APART, false, false],
      [-APART - 0.1, false, true],
      [0, true, true],
    ] as const) {
      const { hero, ground, walk } = start();
      Object.assign(hero, { h, swims });
      ground.mockClear();
      walk();
      expect(ground.mock.calls, `${h}`).toContainEqual([HERE.x, HERE.y, below, h]);
    }
  });
});

describe("what stops them", () => {
  test("a wall and a car, and between two of them they find the way out", () => {
    const { me, hero, walk } = start();
    // The second one pushes them into the first, that they just did not touch. So it looks once more.
    const corner = boxAt(HERE.x - 1.4, HERE.y - 1.3, 2, 2) as Wall;
    me.near.walls = [corner, boxAt(HERE.x + 2.2, HERE.y) as Wall];
    walk();
    expect([hero.x, hero.y]).toEqual([near(HERE.x + 0.2 - BODY), near(HERE.y + 0.05)]);
    // What only stops who falls is in nobody's way.
    me.near.walls = [{ ...boxAt(HERE.x, HERE.y), bar: true } as Wall];
    Object.assign(hero, { x: HERE.x, y: HERE.y });
    walk();
    expect(hero.x).toBeCloseTo(HERE.x, 9);
  });

  test("a tree and a pole, on their own height", () => {
    const pole = (so: Partial<Kerb>, h = 0) => {
      const { me, hero, walk } = start();
      hero.h = h;
      const round = { x: HERE.x + 0.3, y: HERE.y + 0.4, round: 0.4, what: "tree", h: 0 };
      me.near.kerbs = [{ ...round, ...so } as Kerb];
      walk();
      return [hero.x - HERE.x, hero.y - HERE.y];
    };
    // Half a metre away, and there is room from three quarters on.
    expect(pole({})).toEqual([near(0.3 - 0.6 * 0.75, 6), near(0.4 - 0.8 * 0.75, 6)]);
    const stays = [near(0, 9), near(0, 9)];
    expect(pole({ round: 0.14 })).toEqual(stays);
    expect(pole({ round: undefined })).toEqual(stays);
    expect(pole({ h: APART + 0.1 })).toEqual(stays);
    expect(pole({ h: APART - 0.1 })).not.toEqual(stays);
    expect(pole({ h: 5 }, 5)).not.toEqual(stays);
    // Right in the middle of it nobody knows which way out.
    expect(pole({ x: HERE.x, y: HERE.y })).toEqual(stays);
    // Out of the first one into the second, so it looks once more.
    const { me, hero, walk } = start();
    const tree = { what: "tree", h: 0, round: 0.4, y: HERE.y };
    me.near.kerbs = [
      { ...tree, x: HERE.x - 0.9 },
      { ...tree, x: HERE.x + 0.4 },
    ] as Kerb[];
    walk();
    expect(hero.x).toBeCloseTo(HERE.x + 0.4 - 0.75, 9);
  });

  test("somebody on the street: who runs into them slows down, and they shout about it once", () => {
    const { hero, town, bump, flash, walk } = start();
    bump.mockImplementation((x, y) => ({ x: x + 0.1, y: y - 0.2, bumped: {} as never }));
    hero.v = 5.6;
    walk({ push: 1 });
    const [x, y, room, run] = bump.mock.lastCall ?? [];
    expect([room, run]).toEqual([BODY, true]);
    expect([hero.x, hero.y]).toEqual([near((x ?? 0) + 0.1), near((y ?? 0) - 0.2)]);
    expect(hero.v).toBe(3);
    expect(flash.mock.calls).toEqual([["shout", hero.x, hero.y]]);
    // Not when somebody shouted just now.
    const shout = { kind: "shout", since: town.now - 0.9 };
    town.effects.push(shout as never);
    const again = () => {
      hero.v = 5.6;
      flash.mockClear();
      walk({ push: 1 });
      return flash.mock.calls.length;
    };
    expect(again()).toBe(0);
    shout.since = town.now - 1.1;
    expect(again()).toBe(1);
    Object.assign(shout, { since: town.now, kind: "glass" });
    expect(again()).toBe(1);
    town.effects.length = 0;
    // Walking they only make room.
    hero.v = 5;
    flash.mockClear();
    walk({ push: 0.7, run: true });
    expect([bump.mock.lastCall?.[3], flash.mock.calls.length]).toEqual([false, 0]);
    expect(hero.v).toBeGreaterThan(4);
    // On a bridge there is nobody.
    for (const [h, times] of [
      [APART - 0.1, 1],
      [APART + 0.1, 0],
      [-APART - 0.1, 0],
    ] as const) {
      hero.h = h;
      bump.mockClear();
      walk();
      expect(bump.mock.calls.length, `${h}`).toBe(times);
    }
  });

  test("the railing of stairs, along which they slide", () => {
    const blocked = (blocks: (x: number, y: number) => boolean) => {
      const { me, hero, walk } = start();
      const travels = { now: null, hallsNear: none, enter: () => false, blocks };
      Object.assign(me, { travels });
      hero.v = 4;
      walk({ push: 0.97, toward: Math.PI / 4 });
      return [hero.x > HERE.x, hero.y > HERE.y];
    };
    expect(blocked(() => false)).toEqual([true, true]);
    expect(blocked((_, y) => y > HERE.y)).toEqual([true, false]);
    expect(blocked((x) => x > HERE.x)).toEqual([false, true]);
    // In a corner they stand still, and who is in it already can get out.
    expect(blocked((x, y) => x > HERE.x || y > HERE.y)).toEqual([false, false]);
    expect(blocked(() => true)).toEqual([true, true]);
  });

  test("a fence, after all the others", () => {
    const { me, hero, walk } = start();
    me.near.walls = [boxAt(HERE.x + 2.2, HERE.y) as Wall];
    const fenced = vi.spyOn(me.climbs, "fenced").mockReturnValue([HERE.x - 3, HERE.y + 1]);
    walk();
    expect(fenced.mock.calls).toEqual([[near(HERE.x + 0.2 - BODY), HERE.y]]);
    expect([hero.x, hero.y]).toEqual([HERE.x - 3, HERE.y + 1]);
  });

  test("the edge of what they stand on, and a hill", () => {
    const { hero, floor, walk } = start();
    hero.v = 2;
    floor.mockReturnValue(null);
    walk({ push: 0.5 });
    expect([hero.x, hero.v]).toEqual([HERE.x, 0]);
    const climbs = (gx: number, gy: number) => {
      const own = start();
      own.hero.v = 2;
      own.floor.mockReturnValue({ z: 0.1, gx, gy });
      own.walk({ push: 0.5 });
      return [(own.hero.x - HERE.x) / (2 * STEP), own.hero.h];
    };
    expect(climbs(0.17, 0.24)).toEqual([near(1), 0.1]);
    expect(climbs(0.186, 0.248)).toEqual([near(1 / (1 + 0.31 * 0.8)), 0.1]);
    expect(climbs(0.3, 0.4)).toEqual([near(1 / 1.4), 0.1]);
    // Along a steep side it goes as slowly, to both sides of the map.
    const own = start();
    own.hero.v = 2;
    own.floor.mockReturnValue({ z: 0, gx: 0.3, gy: 0.4 });
    own.walk({ push: 0.5, toward: Math.PI / 2 });
    expect(own.hero.y - HERE.y).toBeCloseTo((2 * STEP) / 1.4, 9);
  });

  test("over an edge they fall, the way that they walk", () => {
    const falls = (drop: number) => {
      const { hero, floor, walk } = start();
      Object.assign(hero, { h: 5, v: 2, vz: -3 });
      floor.mockReturnValue({ z: 5 - drop, gx: 0, gy: 0 });
      walk({ push: 0.5, toward: 0.7 });
      return hero;
    };
    expect(falls(0.55)).toMatchObject({ h: 4.45, z: 0 });
    const c = { vx: near(Math.cos(0.7) * 2), vy: near(Math.sin(0.7) * 2) };
    expect(falls(0.65)).toMatchObject({ h: 4.35, z: near(0.65), vz: 0, down: 0, ...c });
  });

  test("the floor is asked as high as they are", () => {
    const { hero, floor, walk } = start();
    hero.h = 5;
    floor.mockClear();
    walk();
    expect(floor).toHaveBeenCalledWith(near(HERE.x), near(HERE.y), 5);
  });
});

describe("every box that they can stand against", () => {
  test("walls close by, but not what only stops who falls", () => {
    const { me } = start();
    const [wall, bar] = [boxAt(HERE.x + 3, HERE.y), { ...boxAt(HERE.x, HERE.y), bar: true }];
    // Four long and two wide: eight metres, along both axes together.
    const [close, far] = [boxAt(HERE.x + 4, HERE.y - 3.9), boxAt(HERE.x - 4, HERE.y + 4.1)];
    const high = { ...boxAt(HERE.x, HERE.y), h: APART + 0.1 };
    me.near.walls = [wall, bar, close, far, high] as Wall[];
    expect(me.around(HERE.x, HERE.y)).toEqual([wall, close]);
    me.hero.h = APART + 0.1;
    expect(me.around(HERE.x, HERE.y)).toContain(high);
  });

  test("parked cars, loose ones with their trailer, and those of a yard", () => {
    const { me, town, hero, seat } = start();
    const size = vehicleOf("merrow");
    vi.spyOn(town.stands, "vehicleAt").mockReturnValue(size);
    const kerb = { what: "car", x: HERE.x + 9, y: HERE.y - 6.9, dx: 1, dy: 0, h: 0 } as Kerb;
    const all = () => me.around(HERE.x, HERE.y);
    const is = (so: Partial<Kerb>) => {
      me.near.kerbs = [{ ...kerb, ...so }];
      return all().length;
    };
    expect([is({}), is({ y: HERE.y + 7.1 }), is({ what: "tree" })]).toEqual([1, 0, 0]);
    expect([is({ h: APART }), is({ h: APART + 0.1 }), is({ h: -APART - 0.1 })]).toEqual([1, 0, 0]);
    is({});
    expect(all()).toEqual([boxOfKerb(kerb, size)]);
    me.near.kerbs = [];
    const car = seat();
    hero.car = null;
    const trailer = { ...boxAt(0, 0), h: 0 };
    expect(all()).toEqual([car]);
    Object.assign(car, { trailer });
    expect(all().map((b) => b === car || b === (trailer as Box))).toEqual([true, true]);
    for (const [h, many] of [
      [APART - 0.1, 2],
      [APART + 0.1, 0],
      [-APART - 0.1, 0],
    ] as const) {
      car.h = h;
      expect(all().length, `${h}`).toBe(many);
    }
    town.remove(car);
    const hauler = { x: HERE.x, y: HERE.y, dx: 1, dy: 0, h: 0, vehicle: "boxgrabber" };
    const yard = vi.spyOn(town, "haulers").mockReturnValue([hauler as never]);
    expect(all().length).toBe(1);
    expect(yard).toHaveBeenLastCalledWith(HERE.x, HERE.y);
    for (const h of [APART + 0.1, -APART - 0.1]) {
      yard.mockReturnValue([{ ...hauler, h } as never]);
      expect(all()).toEqual([]);
    }
  });

  test("the traffic close by, and no truck whose ramp they walk up", () => {
    const { me, flow, seat, hero } = start();
    const b = new Body(1, "car", 4, 2, 0.5);
    b.locate = (s, out) => Object.assign(out, { x: b.x + s - b.s, y: b.y });
    flow.bodies = [b];
    const is = (so: Partial<Body>) => {
      Object.assign(b, { x: HERE.x + 5, y: HERE.y - 4.9, h: 0, ...so });
      return me.around(HERE.x, HERE.y).length;
    };
    expect([is({}), is({ y: HERE.y + 5.1 })]).toEqual([1, 0]);
    expect([is({ h: APART - 0.1 }), is({ h: APART + 0.1 })]).toEqual([1, 0]);
    flow.bodies = [];
    const truck = seat("ramptruck");
    hero.car = null;
    const at = { x: truck.x - truck.long / 2 - 3, y: truck.y };
    expect(me.around(at.x, at.y)).toEqual([]);
    expect(me.around(truck.x + truck.long / 2 + 1, truck.y)).toEqual([truck]);
    me.town.remove(truck);
    const other = new Body(2, "car", truck.long, truck.wide, 0.5);
    other.locate = (s, out) => Object.assign(out, { x: truck.x + s - other.s, y: truck.y });
    Object.assign(other, { x: truck.x, y: truck.y, h: 0, vehicle: truck.vehicle, dx: 1, dy: 0 });
    flow.bodies = [other];
    expect(me.around(at.x, at.y)).toEqual([]);
    expect(me.around(truck.x + truck.long / 2 + 1, truck.y).length).toBe(1);
  });

  test("on a bridge what stands up there, and nothing of below it", () => {
    const { me, town, flow, hero, seat } = start();
    vi.spyOn(town.stands, "vehicleAt").mockReturnValue(vehicleOf("merrow"));
    const [x, y] = [HERE.x, HERE.y];
    const kerb = { what: "car", x, y, dx: 1, dy: 0, h: 0 } as Kerb;
    const hauler = { x, y, dx: 1, dy: 0, h: 0, vehicle: "boxgrabber" };
    const b = new Body(1, "car", 4, 2, 0.5);
    b.locate = (s, out) => Object.assign(out, { x: x + s - b.s, y });
    Object.assign(b, { x, y, h: 0 });
    const car = seat();
    Object.assign(hero, { car: null, h: 5 });
    me.near.kerbs = [kerb];
    flow.bodies = [b];
    vi.spyOn(town, "haulers").mockReturnValue([hauler as never]);
    expect(me.around(x, y)).toEqual([]);
    for (const what of [kerb, hauler, b, car]) {
      what.h = 5;
      expect(me.around(x, y).length).toBe(1);
      what.h = 0;
    }
  });

  test("what only stands on the street: carts, trailers, tractors and planes", () => {
    const { me, town, hero } = start();
    const cart = { x: HERE.x, y: HERE.y, dx: 1, dy: 0, vendor: 0 };
    const trailer = boxAt(HERE.x, HERE.y, 5);
    const tractor = { x: HERE.x, y: HERE.y, dx: 1, dy: 0 };
    const plane = boxAt(HERE.x, HERE.y, 30, 30);
    me.near.carts = [cart as never];
    town.trailers.push(trailer as never);
    const field = vi.spyOn(town, "tractors").mockReturnValue([tractor as never]);
    const planes = vi.spyOn(town, "planes").mockReturnValue([plane]);
    const all = [boxOfCart(cart as never), trailer, boxOfTractor(tractor as never), plane];
    expect(me.around(1, 2)).toEqual(all);
    expect([field.mock.lastCall, planes.mock.lastCall]).toEqual([
      ...[
        [1, 2],
        [1, 2],
      ],
    ]);
    hero.h = APART - 0.1;
    expect(me.around(1, 2).length).toBe(4);
    for (const h of [APART + 0.1, -APART - 0.1]) {
      hero.h = h;
      expect(me.around(1, 2)).toEqual([]);
    }
  });
});

describe("who drives into them", () => {
  /** Something in front of which they stand, that comes at them. */
  const COMES = { vx: -8, vy: 0 };

  test("a loose car on their own height, and it hurts less when that is a friend", () => {
    const { me, town, hero, seat, walk } = start();
    const car = seat();
    hero.car = null;
    const over = vi.spyOn(me, "runOver").mockImplementation(nothing);
    const at = (off: number, h = 0, own = 0) => {
      over.mockClear();
      Object.assign(hero, { x: HERE.x, y: HERE.y, h: own });
      // They are pushed out of it first, so they stand against its nose.
      Object.assign(car, { x: HERE.x + car.long / 2 + off, y: HERE.y, dir: 0, h, ...COMES });
      walk();
      return over.mock.calls.length;
    };
    expect([at(0.38), at(0.42)]).toEqual([1, 0]);
    at(0.38);
    expect(over.mock.calls).toEqual([[car, -8, 0, false]]);
    expect([at(0.38, APART + 0.1), at(0.38, APART - 0.1)]).toEqual([0, 1]);
    expect([at(0.38, 5, 5), at(0.38, 0, 5)]).toEqual([1, 0]);
    hero.h = 0;
    const gently = (friendlyFire: boolean, driver: object | null) => {
      vi.spyOn(town, "friendlyFire", "get").mockReturnValue(friendlyFire);
      vi.spyOn(town, "driverOf").mockReturnValue(driver as never);
      at(0.38);
      return over.mock.lastCall?.[3];
    };
    expect([gently(false, {}), gently(false, null), gently(true, {})]).toEqual([
      true,
      false,
      false,
    ]);
  });

  test("a plane, and the traffic when it goes fast enough", () => {
    const { me, town, flow, hero, walk } = start();
    const over = vi.spyOn(me, "runOver").mockImplementation(nothing);
    const planes = vi.spyOn(town, "planes");
    const plane = { ...boxAt(HERE.x + 2.38, HERE.y), vx: 3, vy: 4 };
    planes.mockReturnValue([plane]);
    walk();
    expect(over.mock.calls).toEqual([[plane, 3, 4]]);
    plane.x = HERE.x + 2.42;
    hero.x = HERE.x;
    walk();
    expect(over).toHaveBeenCalledTimes(1);
    planes.mockReturnValue([]);
    const b = new Body(1, "car", 4, 2, 0.5);
    b.locate = (s, out) => Object.assign(out, { x: b.x + s - b.s, y: b.y });
    flow.bodies = [b];
    const hits = (off: number, so: Partial<Body> = {}, h = 0) => {
      over.mockClear();
      Object.assign(hero, { x: HERE.x, y: HERE.y, h, v: 0 });
      Object.assign(b, { x: HERE.x + 2 + off, y: HERE.y, h: 0, v: 5, dx: -0.6, dy: 0.8, ...so });
      walk();
      return over.mock.calls.length;
    };
    expect([hits(0.43), hits(0.47)]).toEqual([1, 0]);
    hits(0.43);
    expect(over.mock.calls[0]?.slice(1)).toEqual([near(-3), near(4)]);
    expect(over.mock.calls[0]?.[0]).toMatchObject({ x: near(HERE.x + 2.43), long: 4, wide: 2 });
    expect([hits(0.43, { v: HIT - 0.1 }), hits(0.43, { v: HIT })]).toEqual([0, 1]);
    expect([hits(0.43, { h: APART - 0.1 }), hits(0.43, { h: APART + 0.1 })]).toEqual([1, 0]);
    expect([hits(0.43, { h: -APART - 0.1 }), hits(0.43, { h: 5 }, 5)]).toEqual([0, 1]);
  });

  test("not who just walked onto the stairs of a station", () => {
    const { me, hero, town, seat, walk } = start();
    const car = seat();
    hero.car = null;
    Object.assign(car, { x: HERE.x + car.long / 2 + 0.38, y: HERE.y, dir: 0, ...COMES });
    const over = vi.spyOn(me, "runOver").mockImplementation(nothing);
    const enter = vi.fn(() => true);
    Object.assign(me, { travels: { now: null, hallsNear: none, blocks: () => false, enter } });
    walk();
    expect(enter.mock.calls).toEqual([[hero]]);
    expect(over).not.toHaveBeenCalled();
    enter.mockReturnValue(false);
    walk();
    expect(over).toHaveBeenCalledTimes(1);
    expect(town.loose).toEqual([car]);
  });

  test("only what they stand before throws them, and only when it is fast enough", () => {
    const { me, hero, fling } = start();
    const box = boxAt(HERE.x, HERE.y, 4, 2);
    const hits = (ahead: number, side: number, v = 10, gently?: boolean) => {
      fling.mockClear();
      const [c, s] = [0.6, 0.8];
      // It drives that way, and they stand so far ahead of its middle and to the side.
      Object.assign(hero, { x: HERE.x + c * ahead - s * side, y: HERE.y + s * ahead + c * side });
      me.runOver(box, v * c, v * s, gently);
      return fling.mock.calls[0];
    };
    expect(hits(2, 0.5)).toEqual([near(0.6), near(0.8), near(10), near(0.5), false]);
    expect(hits(2, -0.5, 10, true)).toEqual([near(0.6), near(0.8), near(10), near(-0.5), true]);
    expect([hits(1.35, 0) === undefined, hits(1.45, 0) === undefined]).toEqual([true, false]);
    expect([hits(2, 0, HIT - 0.1), hits(2, 0, HIT + 0.1) === undefined]).toEqual([
      undefined,
      false,
    ]);
    hero.down = 0.1;
    expect(hits(2, 0)).toBeUndefined();
  });

  test("the town asks the same when something else drives into them", () => {
    const { me } = start();
    const over = vi.spyOn(me, "runOver").mockImplementation(nothing);
    const box = boxAt(0, 0);
    me.struck(box, 3, 4);
    expect(over.mock.calls).toEqual([[box, 3, 4]]);
  });
});

describe("in a shop", () => {
  /** Its front is at the north, and `a` goes to the east. */
  const shops = (more: object = {}) => {
    const own = start();
    const { me, hero, shopAt, walk } = own;
    const shop = {
      ...{ id: 9, unit: { key: "it", ux: 0.6, uy: 0.8 }, people: [], nerves: { blows: [] } },
      ...{ open: false, step: nothing, covers: () => false },
      toRoom: (x: number, y: number) => ({ a: x - HERE.x, b: y - HERE.y + 5 }),
      toMap: (a: number, b: number) => [HERE.x + a, HERE.y + b - 5],
      push: vi.fn((p: { a: number; b: number }, _room: number) => ({ ...p })),
      within: vi.fn(() => 3),
      liftAt: vi.fn((..._: unknown[]) => null as object | null),
      ...more,
    };
    shopAt.mockReturnValue(shop as never);
    const refuses = vi.spyOn(me, "refuses").mockReturnValue(false);
    const force = vi.spyOn(me.rooms, "force").mockImplementation(nothing);
    const ride = vi.spyOn(me, "ride").mockImplementation(nothing);
    const away = vi.spyOn(me, "turnsAway").mockImplementation(nothing);
    vi.spyOn(me, "peep").mockImplementation(nothing);
    vi.spyOn(me, "keepsOut").mockImplementation(nothing);
    vi.spyOn(me.security, "step").mockImplementation(nothing);
    me.shut = null;
    return { ...own, me, hero, shop, refuses, force, ride, away, walk };
  };

  test("only its own walls count", () => {
    const { me, hero, shop, bump, walk } = shops();
    me.near.walls = [boxAt(HERE.x, HERE.y, 9, 9) as Wall];
    shop.push.mockReturnValue({ a: 1, b: 6 });
    hero.v = 2;
    walk({ push: 0.5 });
    expect(shop.push.mock.calls).toEqual([[{ a: near(2 * STEP), b: near(5) }, 0.3]]);
    expect([hero.x, hero.y]).toEqual([HERE.x + 1, HERE.y + 1]);
    expect(me.inside).toBe(shop);
    expect(bump).not.toHaveBeenCalled();
  });

  test("they are in it from behind its wall on, and out of it only from the pavement on", () => {
    const { me, shop, walk } = shops();
    const isIn = (over: number, from: object | null) => {
      Object.assign(me, { inside: from });
      shop.within.mockReturnValue(over);
      walk();
      return me.inside !== null;
    };
    expect([isIn(WALL - 0.02, null), isIn(WALL + 0.02, null)]).toEqual([false, true]);
    expect([isIn(-0.45, shop), isIn(-0.55, shop)]).toEqual([true, false]);
    // From one shop into the next.
    expect(isIn(-0.45, { ...shop })).toBe(false);
  });

  test("a shop that refuses them is a house like any other", () => {
    const { me, hero, shop, refuses, bump, walk } = shops();
    refuses.mockReturnValue(true);
    Object.assign(me, { inside: shop });
    walk({ push: 0.5 });
    expect([me.inside, bump.mock.calls.length]).toEqual([null, 1]);
    expect(refuses).toHaveBeenLastCalledWith(shop);
    expect(hero.x).toBeGreaterThan(HERE.x);
  });

  test("behind a door that is shut at night they get no further than that", () => {
    const { me, hero, shop, away, walk } = shops();
    const at = (b: number) => {
      away.mockClear();
      shop.push.mockReturnValue({ a: 0, b });
      walk();
      return [hero.y - HERE.y + 5, away.mock.calls];
    };
    const edge = WALL + 0.29;
    expect(at(edge - 0.1)).toEqual([near(edge - 0.1), []]);
    me.shut = { key: "it" } as never;
    expect(at(edge - 0.1)).toEqual([near(edge), [["night"]]]);
    expect(at(edge + 0.02)).toEqual([near(edge + 0.02), []]);
    me.shut = { key: "other" } as never;
    expect(at(edge - 0.1)).toEqual([near(edge - 0.1), []]);
  });

  test("a car that drove in there stands in the way, and can throw them", () => {
    const { me, town, hero, shop, seat, walk } = shops();
    const car = seat();
    hero.car = null;
    const over = vi.spyOn(me, "runOver").mockImplementation(nothing);
    const at = (off: number, h = 0) => {
      over.mockClear();
      Object.assign(hero, { x: HERE.x, y: HERE.y, z: 0 });
      Object.assign(car, { x: HERE.x + car.long / 2 + off, y: HERE.y, dir: 0, h, vx: -8, vy: 0 });
      walk();
      return [hero.x - HERE.x, over.mock.calls.length];
    };
    // Closed: then no car can be in there.
    expect(at(0.1)).toEqual([near(0), 0]);
    shop.open = true;
    expect(at(0.1)).toEqual([near(0.1 - BODY), 1]);
    expect(over.mock.calls).toEqual([[car, -8, 0, false]]);
    expect([at(0.38), at(0.42)]).toEqual([
      [near(0), 1],
      [near(0), 0],
    ]);
    expect(at(0.1, APART + 0.1)).toEqual([near(0), 0]);
    // In the step that they come in they are as high as they were outside.
    const comesIn = (h: number) => {
      Object.assign(me, { inside: null });
      hero.h = 5;
      return at(0.1, h)[1];
    };
    expect([comesIn(5), comesIn(0)]).toEqual([1, 0]);
    hero.h = 0;
    shop.within.mockClear();
    at(0.1);
    expect(shop.within).toHaveBeenCalledTimes(1);
    // Thrown by it, they are in the air, and not on the way to anywhere.
    shop.within.mockClear();
    over.mockImplementation(() => {
      hero.z = 0.05;
    });
    at(0.1);
    expect(shop.within).not.toHaveBeenCalled();
    expect(town.loose).toEqual([car]);
  });

  test("onto an escalator, and against a door, by which way they push", () => {
    const { me, hero, shop, ride, force, walk } = shops();
    const lift = {};
    shop.liftAt.mockReturnValue(lift);
    me.rooms.kick = 0.5;
    // Along the front is 0.6, 0.8. So this is 0.96 along it and 0.28 inwards.
    const wish = { push: 0.5, turn: 0, toward: Math.atan2(0.936, 0.352) };
    walk(wish);
    const [p, da, db] = shop.liftAt.mock.lastCall ?? [];
    expect(p).toMatchObject({ a: near(hero.x - HERE.x), b: near(hero.y - HERE.y + 5) });
    expect([da, db]).toEqual([near(0.96), near(0.936 * 0.6 - 0.352 * 0.8)]);
    expect(ride.mock.calls).toEqual([[shop, lift]]);
    expect(force.mock.calls).toEqual([[shop, da, db]]);
    expect(me.rooms.kick).toBe(0.5);
    // A small push does not force anything, and is enough for an escalator.
    walk({ ...wish, push: 0.29 });
    expect([ride.mock.calls.length, force.mock.calls.length, me.rooms.kick]).toEqual([2, 1, 0]);
    walk({ ...wish, push: 0.31 });
    expect(force).toHaveBeenCalledTimes(2);
    // Who stands still is not taken along, and who is not in there yet neither.
    walk();
    expect([ride.mock.calls.length, shop.liftAt.mock.calls.length]).toEqual([3, 3]);
    shop.within.mockReturnValue(-9);
    walk(wish);
    expect(ride).toHaveBeenCalledTimes(3);
    shop.within.mockReturnValue(3);
    shop.liftAt.mockReturnValue(null);
    walk(wish);
    expect(ride).toHaveBeenCalledTimes(3);
  });

  test("there is no water in it, whatever lies below", () => {
    const { me, hero, shop, wets, walk } = shops();
    wets(true);
    Object.assign(me, { inside: shop });
    walk();
    expect(hero.swims).toBe(false);
    Object.assign(me, { inside: null });
    walk();
    expect(hero.swims).toBe(true);
  });
});
