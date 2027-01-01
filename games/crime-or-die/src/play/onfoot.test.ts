/**
 * One step on foot: how fast, which way, and what stops them, in the open and in the water. Everything here is made up and stands on an
 * empty floor. Who drives into them, and in a shop: `onfoot-pushed.test.ts`. Real streets, houses and stairs: `world.test.ts`,
 * `height.test.ts` and `shore.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { type Box, STEP } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { Body } from "../traffic/body";
import { boxOfCart, boxOfTractor } from "./boxes";
import { APART } from "./height";
import type { Kerb, Wall } from "./kerb";
import { boxOfKerb } from "./nearby";
import { BODY } from "./shove";
import type { Wish } from "./world";
import { nothing, none, near, boxAt, onFoot } from "./testonfoot";


vi.setConfig({ testTimeout: 60_000 });

const { HERE, HANDS, start } = onFoot();
type Own = ReturnType<typeof start>;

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
