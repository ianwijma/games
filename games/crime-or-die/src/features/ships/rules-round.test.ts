/** What goes along with a deck, and how a ship goes on its round, comes off it and goes back. See `rules.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { colourOf } from "../../drive/vehicles";
import type { Loose } from "../../play/loose";
import { BREAKS } from "../../play/shipwreck";
import { sinksFor } from "../../play/sinking";
import { SHIP } from "../../play/vessel";
import { CRAFT, type Sailing } from "../../traffic/ferries";
import type { Walker } from "../../traffic/walker";
import { paperShips, straight } from "./testships";


type Sea = ReturnType<typeof paperShips>;
/** Which way most things here lie: no sine or cosine of it is 0 or 1. */
const DIR = -2.2;
const near = (all: readonly number[]) => all.map((n) => expect.closeTo(n, 6));
/** From metres of something that lies there to the map. */
const on = (x: number, y: number, dir: number, a: number, b: number): [number, number] => [
  x + Math.cos(dir) * a - Math.sin(dir) * b,
  y + Math.sin(dir) * a + Math.cos(dir) * b,
];
/** A ferry that lies or sails there, whatever the clock says. It lies at the first landing with its ramp down, when nothing else is said. */
const sailing = (n: number, more: Partial<Sailing> = {}): Sailing => ({
  ...{ n, x: 0, y: 0, dir: 0, v: 0, at: 0, to: 1, left: 20 },
  ...more,
});
/** A ship that broke in two: so far down is it then. */
const broken = (car: Loose) => ({ damage: 100, fuse: -2, sunk: BREAKS / sinksFor(car) + 1e-6 });

describe("what goes along with a deck", () => {
  const [BEFORE, AFTER] = [
    { x: 40, y: -30, dir: DIR },
    { x: 46, y: -25, dir: DIR + 0.3 },
  ];
  const was = (a: number, b: number) => on(BEFORE.x, BEFORE.y, BEFORE.dir, a, b);
  const is = (a: number, b: number) => near(on(AFTER.x, AFTER.y, AFTER.dir, a, b));
  /** A ship that moved and turned since somebody asked last. */
  const moved = () => {
    const sea = paperShips();
    const { car, vessel } = sea.ship(BEFORE.x, BEFORE.y, BEFORE.dir);
    return { sea, car, vessel, moves: () => Object.assign(car, AFTER) };
  };
  const spot = (o: { x: number; y: number }) => [o.x, o.y];

  test("people who stand there, and they turn with it", () => {
    const { sea, moves } = moved();
    const at = (a: number, b: number, low: number) =>
      sea.walker(...was(a, b), { low, dx: 0.6, dy: 0.8 });
    const [here, edge, beside, below] = [
      ...[at(-20, 4, 6), at(0, 11.25, 6), at(0, 11.35, 6), at(-20, 4, 0)],
    ] as Walker[];
    if (!here || !edge || !beside || !below) throw new Error("They are there");
    const [old, low] = [spot(beside), spot(below)];
    moves();
    sea.ships.drags(sea.walkers as never);
    expect([spot(here), spot(edge)]).toEqual([is(-20, 4), is(0, 11.25)]);
    expect([spot(beside), spot(below)]).toEqual([old, low]);
    expect([here.dx, here.dy]).toEqual(near(on(0, 0, 0.3, 0.6, 0.8)));
    expect([beside.dx, beside.dy]).toEqual([0.6, 0.8]);
    // What was in between for the picture goes along as well.
    expect([here.px, here.py]).toEqual(is(-20, 4));
    // Once: from there it has not moved.
    sea.ships.drags(sea.walkers as never);
    expect(spot(here)).toEqual(is(-20, 4));
  });

  test("two of everything that lies there, and on a second ship too", () => {
    const sea = paperShips();
    const FAR = { x: 400, y: 90, dir: 0 };
    const [{ car }, { car: other }] = [
      sea.ship(BEFORE.x, BEFORE.y, BEFORE.dir),
      sea.ship(FAR.x, FAR.y, FAR.dir),
    ];
    const lie = () => {
      const [x, y] = was(10, -3);
      const [u, v] = was(-12, 5);
      return [
        { x, y, h: SHIP.deck },
        { x: u, y: v, h: SHIP.deck },
        { x: FAR.x + 7, y: FAR.y + 2, h: SHIP.deck },
      ];
    };
    const [finds, pools, stains] = [lie(), lie(), lie()];
    sea.finds.all.push(...(finds as never[]));
    sea.shells.pools.push(...pools);
    sea.mess.stains.push(...stains);
    Object.assign(car, AFTER);
    other.x += 3;
    sea.ships.drags();
    for (const all of [finds, pools, stains])
      expect(all.map(spot)).toEqual([is(10, -3), is(-12, 5), near([FAR.x + 10, FAR.y + 2])]);
  });

  test("bodies, bags, fire and blood, and the cash that a page knows without its height", () => {
    const { sea, moves } = moved();
    const [x, y] = was(10, -3);
    const own = { x, y, h: SHIP.deck };
    const things = [{ ...own }, { ...own }, { ...own }, { ...own, turned: 0 }] as const;
    const [bag, pool, stain, body] = things;
    const cash: { x: number; y: number; h?: number } = { x, y };
    const below = { x, y, h: 0 };
    sea.finds.all.push(bag as never, below as never);
    sea.shells.pools.push(pool);
    sea.mess.stains.push(stain);
    sea.bodies.push(body);
    moves();
    sea.ships.drags([], [cash]);
    for (const o of [...things, cash]) expect(spot(o)).toEqual(is(10, -3));
    // They look nowhere, and get no such thing.
    expect([Object.keys(bag), Object.keys(cash)]).toEqual([
      ["x", "y", "h"],
      ["x", "y"],
    ]);
    const half: { x: number; y: number; dx: number } = { x: AFTER.x, y: AFTER.y, dx: 0.5 };
    sea.ships.drags([], [half]);
    expect(half.dx).toBe(0.5);
    expect(spot(below)).toEqual([x, y]);
    expect(body.turned).toBeCloseTo(0.3, 9);
  });

  test("cars that nobody drives, with the way they slide, and no boats", () => {
    const { sea, car, moves } = moved();
    const put = (name: string) =>
      Object.assign(sea.boat(name, ...was(-20, 4), 1), { h: SHIP.deck, vx: 2, vy: 0 });
    const [loose, driven, boat] = [put("merrow"), put("merrow"), put("splashback")];
    sea.guest(0, 0, { car: driven });
    const low = Object.assign(put("merrow"), { h: 0 });
    moves();
    sea.ships.drags();
    expect(spot(loose)).toEqual(is(-20, 4));
    expect([loose.dir, loose.vx, loose.vy]).toEqual(
      near([1.3, 2 * Math.cos(0.3), 2 * Math.sin(0.3)]),
    );
    for (const o of [driven, boat, low]) {
      expect([...spot(o), o.dir, o.vx]).toEqual([...was(-20, 4), 1, 2]);
    }
    expect(car).toMatchObject(AFTER);
    // With some speed to its side too.
    const other = moved();
    const two = Object.assign(other.sea.boat("merrow", ...was(0, 0)), { h: SHIP.deck, vy: 3 });
    other.moves();
    other.sea.ships.drags();
    expect([two.vx, two.vy]).toEqual(near([-3 * Math.sin(0.3), 3 * Math.cos(0.3)]));
  });

  test("on a ferry with a timetable too", () => {
    const sea = paperShips();
    sea.timetable.set(0, (now) => sailing(0, { x: now * 10, at: null }));
    sea.ships.begin();
    sea.ships.drags();
    const w = sea.walker(75, 2, { low: CRAFT.deck });
    sea.waits(0.5);
    sea.ships.begin();
    sea.ships.drags(sea.walkers as never);
    expect(spot(w)).toEqual(near([80, 2]));
  });
});

describe("one on its round", () => {
  const start = () => {
    const sea = paperShips();
    sea.courses.set("s1", straight(-40));
    const r = sea.round("s1", 30, -40, { dx: 0.6, dy: -0.8, dice: 0.7 });
    const steps = (n: number) => {
      for (let k = 0; k < n; k++) sea.ships.step(STEP);
    };
    return { sea, r, steps };
  };

  test("becomes a real one when somebody comes close, and looks for that twice a second", () => {
    const { sea, steps } = start();
    const who = sea.guest(30 + 190.1, -40);
    steps(1);
    expect(sea.loose).toEqual([]);
    who.hero.x = 30 + 189.9;
    steps(29);
    expect(sea.loose).toEqual([]);
    steps(2);
    expect(sea.loose).toHaveLength(1);
    expect(sea.told).toEqual([
      ["leaves its round", "s1"],
      ["took", "field:s1", 30, -40],
    ]);
    const [car] = sea.loose as [Loose];
    const own = { x: 30, y: -40, dice: 0.7, from: "field:s1", driven: false, aboard: [] };
    expect(car).toMatchObject(own);
    expect([car.vehicle.name, car.colour]).toEqual([SHIP.name, colourOf(car.vehicle, 0.7)]);
    expect([car.dir, car.vx, car.vy]).toEqual(near([Math.atan2(-0.8, 0.6), 2.76, -3.68]));
    expect(sea.ships.of(car)).not.toBeNull();
    expect(sea.ships.has(car)).toBe(true);
    // It is there once.
    steps(60);
    expect(sea.loose).toHaveLength(1);
  });

  test("one of two players is enough, above or beside it", () => {
    for (const [x, y] of [
      [30, -40 + 189],
      [30, -40 - 189],
      [30 - 189, -40],
    ] as const) {
      const { sea, steps } = start();
      sea.guest(9000, 0);
      sea.guest(x, y);
      steps(1);
      expect(sea.loose).toHaveLength(1);
    }
  });

  test("not when it has no way to sail, or is a real one already", () => {
    const { sea, r } = start();
    expect(sea.ships.wake({ ...r, id: "s2" })).toBeNull();
    const car = sea.ships.wake(r);
    expect(car).not.toBeNull();
    expect(sea.ships.wake(r)).toBeNull();
    expect(sea.loose).toEqual([car]);
    expect(sea.ships.courseOf(car as Loose)).toBe(sea.courses.get("s1"));
    expect(sea.ships.courseOf(sea.boat("debtor", 0, 0))).toBeNull();
  });

  test("whoever stands on it goes along in every step", () => {
    const { sea, r, steps } = start();
    const car = sea.ships.wake(r) as Loose;
    const w = sea.walker(car.x, car.y, { low: SHIP.deck });
    steps(1);
    car.x += 3;
    steps(1);
    expect(w.x).toBeCloseTo(car.x, 6);
  });
});

describe("back to its round", () => {
  /** A real one, 1000 metres from somebody who plays. */
  const start = (far = 1000) => {
    const sea = paperShips();
    sea.courses.set("s1", straight());
    const car = sea.ships.wake(sea.round("s1", 0, 0)) as Loose;
    const who = sea.guest(far, 0);
    const renews = vi.spyOn(sea.crews, "renews");
    sea.told.length = 0;
    return { sea, car, who, renews, looks: () => sea.ships.step(0.5) };
  };
  const gone = (sea: Sea) => sea.told.filter(([what]) => what === "gone");

  test("as soon as nobody is within 430 metres, with all that stands on it", () => {
    const { sea, car, who, renews, looks } = start(429.9);
    const at = (x: number, h: number) => Object.assign(sea.boat("merrow", x, 0), { h });
    const [on, below, beside] = [at(5, SHIP.deck), at(5, 0), at(60, SHIP.deck)];
    looks();
    expect(sea.told).toEqual([]);
    who.hero.x = 430.1;
    looks();
    expect(sea.told).toEqual([
      ["remove", on.id],
      ["remove", car.id],
      ["gone", "back:field:s1", 0, 0],
    ]);
    expect(sea.loose).toEqual([below, beside]);
    expect([sea.ships.has(car), sea.gone.has("s1")]).toEqual([false, false]);
    expect(renews).not.toHaveBeenCalled();
    looks();
    expect(gone(sea)).toHaveLength(1);
  });

  test("with nobody in the city at all", () => {
    const { sea, looks } = start();
    sea.guests.length = 0;
    looks();
    expect(gone(sea)).toHaveLength(1);
  });

  test("but not while somebody has the wheel, or a job needs it", () => {
    const { sea, car, who, looks } = start();
    who.hero.car = car;
    looks();
    expect(sea.told).toEqual([]);
    who.hero.car = null;
    sea.kept.add(car);
    looks();
    expect(sea.told).toEqual([]);
    sea.kept.clear();
    looks();
    expect(gone(sea)).toHaveLength(1);
  });

  test("one that sank only when nobody can see that, and then with a new crew", () => {
    const { sea, car, who, renews, looks } = start(429.9);
    Object.assign(car, broken(car));
    sea.town.remove(car);
    sea.told.length = 0;
    looks();
    expect(sea.told).toEqual([]);
    who.hero.x = 430.1;
    looks();
    expect(sea.told).toEqual([["gone", "back:field:s1", 0, 0]]);
    expect(renews.mock.calls).toEqual([["field:s1", car]]);
    // One that went without being lost is back at once. A smaller boat never is.
    for (const [name, many] of [
      ["debtor", 1],
      ["ferrywell", 0],
    ] as const) {
      const other = start(100);
      const boat = name === "debtor" ? other.car : other.sea.boat(name, 0, 0, 0, "field:f");
      other.sea.courses.set("f", straight());
      if (boat !== other.car) other.sea.ships.sailsOn(boat, other.sea.round("f", 0, 0));
      other.sea.town.remove(boat);
      other.sea.told.length = 0;
      other.looks();
      expect(gone(other.sea), name).toHaveLength(many);
    }
  });

  test("a ferry only when nobody would see it come out of nothing at its place in the timetable", () => {
    const sea = paperShips();
    sea.timetable.set(12, (now) => sailing(12, { x: 3000 + (now - 7) * 10, y: 50 }));
    const car = sea.ships.offLine(12);
    Object.assign(car, { x: 0, y: 0 });
    const who = sea.guest(3000 + 189.9, 50);
    sea.told.length = 0;
    sea.ships.step(0.5);
    expect(sea.told).toEqual([]);
    who.hero.x = 3000 + 190.1;
    sea.ships.step(0.5);
    expect(sea.told).toEqual([
      ["remove", car.id],
      ["gone", "back:ferry:12", 0, 0],
    ]);
    expect(sea.lines.size).toBe(0);
  });
});

describe("along its round by itself", () => {
  /** How far down the map its way is. `y` of a ship is counted from there. */
  const WAY = 15;
  const start = ({ y = 0, ...more }: Partial<Loose> = {}) => {
    const sea = paperShips();
    // At the seventh second it is 32.2 metres along.
    sea.courses.set("s1", straight(WAY, 400));
    const car = sea.ships.wake(sea.round("s1", 32.2, WAY)) as Loose;
    Object.assign(car, { vx: 0, vy: 0, y: WAY + y, ...more });
    return { sea, car };
  };
  const TURN = (off: number, spin: number) => Math.max(-1, Math.min(1, off * 3 - spin * 12));

  test("it steers for a spot 95 metres ahead, and less when it turns already", () => {
    for (const [y, dir, spin] of [
      [6, 0.1, 0],
      [-9, 0, 0.02],
      [-9, -0.2, -0.01],
      [40, 0.3, 0],
      [-40, -0.3, 0],
    ] as const) {
      const { sea, car } = start({ y, dir, spin });
      const turn = TURN(Math.atan2(-y, 95) - dir, spin);
      const wish = sea.ships.wishOf(car);
      expect(wish).toEqual({ ...HANDS_OFF, gas: 1, turn: expect.closeTo(turn, 9) });
    }
  });

  test("with the engine on only below its own pace, along the way that it points", () => {
    const gas = (vx: number, vy: number, dir = 0) => {
      const { sea, car } = start({ vx, vy, dir });
      return sea.ships.wishOf(car).gas;
    };
    expect([gas(4.55, 0), gas(4.65, 0), gas(0, 9), gas(0, 4.65, Math.PI / 2)]).toEqual([
      ...[1, 0, 1, 0],
    ]);
    expect(gas(0, 4.55, Math.PI / 2)).toBe(1);
    // At a slant only what goes ahead counts.
    expect([gas(5.2, 0, 0.5), gas(5.3, 0, 0.5)]).toEqual([1, 0]);
  });

  test("it knows how far it came by what is closest, twelve metres in a step at most, and round again", () => {
    /** Where on its way it thinks that it is: from the side it looks at a slant. */
    const at = (sea: Sea, car: Loose) => {
      const { turn } = sea.ships.wishOf(Object.assign(car, { y: WAY + 5, dir: 0 }));
      return car.x + 5 / Math.tan(-turn / 3) - 95;
    };
    const { sea, car } = start();
    expect(at(sea, Object.assign(car, { x: 32.2 }))).toBeCloseTo(32.2, 6);
    // Two metres further as soon as that is closer.
    expect(at(sea, Object.assign(car, { x: 33.1 }))).toBeCloseTo(32.2, 6);
    expect(at(sea, Object.assign(car, { x: 33.3 }))).toBeCloseTo(34.2, 6);
    expect(at(sea, Object.assign(car, { x: 60 }))).toBeCloseTo(46.2, 6);
    expect(at(sea, Object.assign(car, { x: 60 }))).toBeCloseTo(58.2, 6);
    expect(at(sea, Object.assign(car, { x: 60 }))).toBeCloseTo(60.2, 6);
    // Never back.
    expect(at(sea, Object.assign(car, { x: 40 }))).toBeCloseTo(60.2, 6);
    // At the end of its way the next metre is the first one again.
    const short = paperShips();
    const spots: number[] = [];
    const way = straight(0, 34);
    const spot = (s: number) => {
      spots.push(s);
      return way.spot(s);
    };
    short.courses.set("s1", { ...way, spot });
    const small = short.ships.wake(short.round("s1", 32.2, 0)) as Loose;
    Object.assign(small, { x: 0.3, y: 0 });
    short.ships.wishOf(small);
    expect(spots.at(-1)).toBeCloseTo(0.2 + 95, 6);
  });

  test("until somebody has the wheel, and one that nobody knows does nothing", () => {
    const { sea, car } = start();
    expect(sea.ships.has(car)).toBe(true);
    sea.ships.letGo(car);
    expect(sea.ships.has(car)).toBe(false);
    expect(sea.ships.wishOf(car)).toBe(HANDS_OFF);
  });

  test("a smaller boat goes on at its own pace, and turns quicker", () => {
    const sea = paperShips();
    sea.courses.set("f", straight(0, 400));
    const sails = (name: string, more: Partial<Loose>) => {
      const boat = Object.assign(sea.boat(name, 32.2, 0), more);
      sea.ships.sailsOn(boat, sea.round("f", 32.2, 0, { v: 3 }));
      return [boat, sea.ships.wishOf(boat)] as const;
    };
    const is = (gas: number, turn: number) => ({
      ...{ ...HANDS_OFF, gas: expect.closeTo(gas, 9), turn: expect.closeTo(turn, 9) },
    });
    // As far ahead as nine tenths of its length, and 16 metres at least.
    const [barge, wish] = sails("dead-weight", { y: 4, spin: 0.1, vx: 2 });
    const ahead = barge.long * 0.9;
    expect(ahead).toBeGreaterThan(20);
    expect(wish).toEqual(is(0.6, Math.atan2(-4, ahead) * 2.4 - 0.07));
    expect(sails("pushover", { y: -4, vx: 1.5 })[1]).toEqual(is(0.9, Math.atan2(4, 16) * 2.4));
    expect(sails("pushover", { vx: 3.5 })[1].gas).toBe(0);
    expect(sails("pushover", {})[1].gas).toBe(1);
    expect(sails("pushover", { y: 30, dir: 0.3 })[1].turn).toBe(-1);
    expect(sails("pushover", { y: -30, dir: -0.3 })[1].turn).toBe(1);
    // Without a way it is a boat like any other.
    const lost = sea.boat("pushover", 0, 0);
    sea.ships.sailsOn(lost, sea.round("nowhere", 0, 0));
    expect(sea.ships.has(lost)).toBe(false);
    sea.told.length = 0;
    sea.ships.step(0.5);
    expect(sea.told).not.toContainEqual(["remove", lost.id]);
    expect(sea.told).toContainEqual(["remove", barge.id]);
  });
});

test("its crew does something ten times a second, and a container is opened by how one is lost", () => {
  const sea = paperShips();
  const ticks = vi.spyOn(sea.crews, "tick").mockImplementation(() => {});
  const opens = vi.spyOn(sea.spills, "opens").mockImplementation(() => {});
  sea.ships.begin();
  sea.ships.step(STEP);
  expect(ticks).not.toHaveBeenCalled();
  sea.ships.tick();
  expect(ticks).toHaveBeenCalledTimes(1);
  const [who, box] = [sea.guest(0, 0), sea.boat("steelbox1", 0, 0)];
  sea.ships.opens(who, box);
  expect(opens.mock.calls).toEqual([[who, box]]);
});

test("the hardest bump of each one since somebody asked last", () => {
  const sea = paperShips();
  const [one, two] = [sea.boat("debtor", 0, 0), sea.boat("debtor", 300, 0)];
  expect(sea.ships.bumpOf(one)).toBe(0);
  for (const hard of [1.4, 3, 2]) sea.ships.bumped(one, hard);
  sea.ships.bumped(two, 0.5);
  expect([sea.ships.bumpOf(one), sea.ships.bumpOf(one), sea.ships.bumpOf(two)]).toEqual([
    3, 0, 0.5,
  ]);
});
