/**
 * Somebody on something that floats: it takes them along, how they get on it and off it again, and how they jump from boat to boat. The
 * decks here are made up and lie on a street, so everything stands exactly where a test wants it. Real boats at sea: `decks.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import { ON_ROUND, vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { Rounder } from "../traffic/rounds";
import { boxOfRound, LEAPS } from "./afloat";
import { APART } from "./height";
import type { Wall } from "./kerb";
import type { Loose } from "./loose";
import type { Way } from "./ships";
import { BODY } from "./shove";
import { PLAIN, testSpot } from "./testspot";
import { asked, sameStreet } from "./teststreet";
import { when } from "./testwhen";
import type { Floating, Vessel } from "./vessel";
import type { Wish } from "./world";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const HANDS: Wish = {
  ...{ gas: 0, brake: 0, turn: 0, push: 0, toward: 0, hand: false, run: false },
};
/** Which way everything here lies: no sine or cosine of it is 0 or 1. */
const DIR = 2.2;

const start = sameStreet(city, HERE);
type Own = ReturnType<typeof start>;

/** From metres of its own to the map, and back. */
const lies = (x: number, y: number, way: number) => {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  return {
    way,
    toMap: (a: number, b: number): [number, number] => [x + c * a - s * b, y + s * a + c * b],
    toOwn: (px: number, py: number): [number, number] => [
      (px - x) * c + (py - y) * s,
      (py - y) * c - (px - x) * s,
    ],
  };
};
const turned = ([x, y]: readonly [number, number], by: number): [number, number] => [
  x * Math.cos(by) - y * Math.sin(by),
  x * Math.sin(by) + y * Math.cos(by),
];
const near = (all: readonly number[]) => all.map((n) => expect.closeTo(n, 6));

describe("what they stand on takes them along", () => {
  /** They stood at 2, 1 on something that moved so far since then, and turned. */
  const carries = ([mx, my] = [0.3, -0.2]) => {
    const own = start();
    const { me, hero, town } = own;
    const [was, now] = [lies(HERE.x, HERE.y, 0.5), lies(HERE.x + mx, HERE.y + my, 0.9)];
    vi.spyOn(town.ships, "now").mockImplementation((on) => (on === was ? now : on) as Floating);
    const afloat = vi.spyOn(town, "isAfloat").mockImplementation((on) => on === now);
    // Something else moved them a bit too.
    const [sx, sy] = [HERE.x + 1, HERE.y + 0.5];
    Object.assign(hero, { x: sx + 0.4, y: sy - 0.3, dx: 0.6, dy: 0.8 });
    me.goes = [0.8, -0.6];
    me.was = { x: hero.x, y: hero.y };
    me.stood = { on: was, a: 2, b: 1, way: 0.5, x: sx, y: sy, car: null };
    const [ax, ay] = now.toMap(2, 1);
    return { ...own, me, hero, town, now, afloat, sx, sy, to: [ax + 0.4, ay - 0.3] as const };
  };
  /** Whether it did: which way they walked turns with it. */
  const did = ({ me }: Own) => me.goes[0] !== 0.8;

  test("on foot, and they turn with it", () => {
    const own = carries();
    const { me, hero, to } = own;
    me.move(HANDS);
    expect([hero.x, hero.y]).toEqual(near(to));
    expect([hero.dx, hero.dy]).toEqual(near(turned([0.6, 0.8], 0.4)));
    expect(me.goes).toEqual(near(turned([0.8, -0.6], 0.4)));
  });

  test("however far that is, nobody sent them there", () => {
    const { me, hero, to } = carries([9, 0]);
    // Whoever is sent somewhere is on no fence any more.
    me.above = 0.4;
    me.move(HANDS);
    expect([hero.x, hero.y]).toEqual(near(to));
    expect(me.above).toBe(0.4);
  });

  test("but not when they were sent elsewhere since then", () => {
    const from = (far: number) => {
      const own = carries();
      const { me, hero } = own;
      me.was = { x: hero.x + far * 0.6, y: hero.y - far * 0.8 };
      me.move(HANDS);
      return did(own);
    };
    expect([from(5.9), from(6.1), from(-5.9), from(-6.1)]).toEqual([true, false, true, false]);
  });

  test("nor when it is gone, or they stand on nothing", () => {
    const gone = carries();
    gone.afloat.mockReturnValue(false);
    gone.me.move(HANDS);
    expect(did(gone)).toBe(false);
    const none = carries();
    none.me.stood = null;
    none.me.move(HANDS);
    expect(did(none)).toBe(false);
  });

  test("nor when they got in or out of a car, or sit beside somebody", () => {
    const out = carries();
    const car = out.seat();
    const { x, y } = car;
    out.hero.car = null;
    Object.assign(out.me.stood ?? {}, { car });
    out.me.move(HANDS);
    expect(did(out)).toBe(false);
    expect(car).toMatchObject({ x, y });
    const into = carries();
    vi.spyOn(into.town.depths, "takes").mockReturnValue(true);
    into.seat();
    into.me.move(HANDS);
    expect(did(into)).toBe(false);
    const beside = carries();
    const other = beside.seat();
    Object.assign(beside.hero, { car: null, rides: other });
    beside.me.move(HANDS);
    expect(did(beside)).toBe(false);
  });

  test("in the car that they drove on it, and then the car goes along", () => {
    const own = carries([9, 0]);
    const { me, hero, town, seat, now } = own;
    const car = seat("merrow", 0.7);
    Object.assign(car, { x: own.sx + 0.4, y: own.sy - 0.3, vx: 3, vy: -2, h: 2 });
    Object.assign(hero, { x: car.x, y: car.y });
    Object.assign(me.stood ?? {}, { car });
    me.was = { x: car.x, y: car.y };
    // In deep water it does not drive, so here it is as the deck left it.
    const seen: unknown[] = [];
    vi.spyOn(town.depths, "takes").mockImplementation((c) => {
      const { x, y, vx, vy, dir } = c as Loose;
      // As high as before: whoever is sent somewhere begins at the street.
      seen.push([x, y, vx, vy, dir, hero.h]);
      return true;
    });
    vi.spyOn(town.depths, "floats").mockImplementation(() => {});
    vi.spyOn(town.depths, "parts").mockImplementation(() => {});
    const look = vi.spyOn(me.near, "look");
    hero.h = 2;
    me.move(HANDS);
    const [vx, vy] = turned([3, -2], 0.4);
    expect(seen).toEqual([near([...own.to, vx, vy, 0.7 + now.way - 0.5, 2])]);
    expect(look.mock.calls[0]).toEqual(near(own.to));
    // They turned as the car did, and not once more by themselves.
    expect(me.goes).toEqual([0.8, -0.6]);
  });
});

describe("what they stand on is known after every step", () => {
  const stands = () => {
    const own = start();
    const { town, hero } = own;
    hero.car = null;
    const car = { vehicle: vehicleOf("bobber") };
    const ship = { ...lies(HERE.x + 3, HERE.y - 2, DIR), car };
    const raft = lies(HERE.x - 1, HERE.y + 4, 0.7);
    const under = vi.spyOn(town.ships, "under").mockReturnValue(ship as unknown as Vessel);
    const rafts = vi.spyOn(town.systems.rafts, "under").mockReturnValue(raft as never);
    return { ...own, ship, raft, under, rafts };
  };
  /** Exactly that, at that place, with that car. */
  const on = (what: ReturnType<typeof lies>, x: number, y: number, car: Loose | null = null) => {
    const [a, b] = what.toOwn(x, y);
    return { on: what, a: expect.closeTo(a, 6), b: expect.closeTo(b, 6), way: what.way, x, y, car };
  };

  test("a ship, or else a part of a pier, or nothing", () => {
    const { me, hero, ship, raft, under, rafts } = stands();
    me.move(HANDS);
    expect(me.stood).toEqual(on(ship, hero.x, hero.y));
    expect(under).toHaveBeenLastCalledWith(hero.x, hero.y, hero.h);
    under.mockReturnValue(null);
    me.move(HANDS);
    expect(me.stood).toEqual(on(raft, hero.x, hero.y));
    expect(rafts).toHaveBeenLastCalledWith(hero.x, hero.y, hero.h);
    rafts.mockReturnValue(null);
    me.move(HANDS);
    expect(me.stood).toBeNull();
  });

  test("with the car that they drive, as high as that is", () => {
    const { me, town, seat, ship, under } = stands();
    vi.spyOn(town.depths, "takes").mockReturnValue(true);
    vi.spyOn(town.depths, "floats").mockImplementation(() => {});
    vi.spyOn(town.depths, "parts").mockImplementation(() => {});
    const car = seat("merrow", 0.7);
    car.h = 2;
    me.move(HANDS);
    expect(me.stood).toEqual(on(ship, car.x, car.y, car));
    expect(under).toHaveBeenLastCalledWith(car.x, car.y, 2);
  });

  test("but not in a boat, beside somebody, or in a shop", () => {
    const boat = stands();
    vi.spyOn(boat.town, "sails").mockImplementation(() => {});
    boat.seat("bobber");
    boat.me.move(HANDS);
    expect(boat.me.stood).toBeNull();
    const beside = stands();
    const car = beside.seat();
    Object.assign(beside.hero, { car: null, rides: car });
    beside.me.move(HANDS);
    expect(beside.me.stood).toBeNull();
    const inside = stands();
    vi.spyOn(inside.me, "away", "get").mockReturnValue(true);
    inside.me.move(HANDS);
    expect(inside.me.stood).toBeNull();
  });
});

describe("up on a deck", () => {
  const starts = (low = true) => {
    const own = start();
    const { town, hero } = own;
    const get = vi.fn(() => ({}) as Loose);
    const way: Way = { x: hero.x + 4, y: hero.y - 3, h: 3.5, label: "Boat", low, get };
    const ladder = vi.spyOn(town.ships, "ladder").mockReturnValue(way);
    return { ...own, way, get, ladder };
  };

  test("from the water, from a pier, or from their boat", () => {
    const { me, hero, way, ladder, seat } = starts();
    expect(me.ladder()).toBe(way);
    expect(ladder).toHaveBeenLastCalledWith(hero.x, hero.y, false, null);
    hero.swims = true;
    expect(me.ladder()).toBe(way);
    expect(ladder).toHaveBeenLastCalledWith(hero.x, hero.y, true, null);
    hero.swims = false;
    const boat = seat("bobber");
    expect(me.ladder()).toBe(way);
    expect(ladder).toHaveBeenLastCalledWith(hero.x, hero.y, true, boat);
    // Who sails along in it can get on too.
    Object.assign(hero, { car: null, rides: boat });
    expect(me.ladder()).toBe(way);
    expect(ladder).toHaveBeenLastCalledWith(hero.x, hero.y, true, boat);
  });

  test("not out of a car or a ship, from a bridge, or when they cannot", () => {
    const { me, hero, way, seat } = starts();
    const can = () => me.ladder();
    const [car, ship] = [seat("merrow"), seat("debtor")];
    hero.car = null;
    const never = [
      [hero, { car }],
      [hero, { rides: car }],
      [hero, { car: ship }],
      [hero, { h: 0.65 }],
      [hero, { h: -0.65 }],
      [hero, { down: 0.1 }],
      [hero, { z: 0.1 }],
      [me, { arrested: true }],
    ] as const;
    for (const [of, so] of never) expect(when(of, so, can), Object.keys(so)[0]).toBeNull();
    const away = vi.spyOn(me, "away", "get").mockReturnValue(true);
    expect(can()).toBeNull();
    away.mockRestore();
    // From a quay that is a bit higher they do, and who swims below a bridge too.
    const boat = seat("bobber");
    hero.car = null;
    for (const so of [{ h: 0.55 }, { h: -0.55 }, { h: 3, swims: true }, { h: 3, car: boat }]) {
      expect(when(hero, so, can), JSON.stringify(Object.keys(so))).toBe(way);
    }
  });

  test("they stand on it at once, and it is a real one from then on", () => {
    const { me, hero, way, get, ladder, seat } = starts();
    const boat = seat("bobber");
    Object.assign(hero, { v: 3, vz: 2, z: -0.1, swims: true, rides: boat });
    expect(me.climbAboard()).toBe(true);
    expect(get).toHaveBeenCalledTimes(1);
    const { x, y, h } = way;
    const still = { v: 0, z: 0, vz: 0, swims: false, car: null, rides: null };
    expect(hero).toMatchObject({ x, y, h, ...still });
    expect(me.was).toEqual({ x, y });
    ladder.mockReturnValue(null);
    expect(me.climbAboard()).toBe(false);
  });

  test("the key for it is only for a low one, and gets them off it first", () => {
    const low = starts(true);
    expect(low.me.overTheSide()).toBe(true);
    expect(low.get).toHaveBeenCalledTimes(1);
    const high = starts(false);
    expect(high.me.overTheSide()).toBe(false);
    expect(high.get).not.toHaveBeenCalled();
    high.ladder.mockReturnValue(null);
    expect(high.me.overTheSide()).toBe(false);
    const on = starts(true);
    const off = vi.spyOn(on.me, "overSide").mockReturnValue({ x: 1, y: 2, dry: true });
    expect(on.me.overTheSide()).toBe(true);
    expect([off.mock.calls.length, on.get.mock.calls.length]).toEqual([1, 0]);
  });
});

describe("off a low deck", () => {
  /** Metres from the middle of the boat to its sides, its stern and its bow. */
  const [HALF, FROM, TO] = [4, -10, 12];
  /**
   * They stand at `a`, `b` on it. `dry`: where there is land, in metres of the boat. Behind each spot that it looks at it looks once more, a
   * bit further.
   */
  const stands = (a: number, b: number, dry: (a: number, b: number) => boolean, half = HALF) => {
    const own = start();
    const { me, hero, town } = own;
    const at = lies(HERE.x, HERE.y, DIR);
    const plan = { from: FROM, to: TO, half: (n: number) => half + n / 100, ladder: null };
    const deck = { ...at, plan, toShip: at.toOwn };
    const under = vi.spyOn(town.ships, "under").mockReturnValue(deck as unknown as Vessel);
    const own_ = (x: number, y: number) => at.toOwn(x, y);
    const ground = vi.spyOn(town.ground, "at");
    // A bridge over it is dry everywhere, and only who asks what lies below that knows better.
    ground.mockImplementation((x, y, below) => {
      return { water: below === true && !dry(...own_(x, y)) } as never;
    });
    const wet = vi.spyOn(town.ground, "wet").mockImplementation((x, y) => !dry(...own_(x, y)));
    me.near.walls = [];
    const [x, y] = at.toMap(a, b);
    Object.assign(hero, { x, y, h: 2.5 });
    /** Where they come down, in metres of the boat. */
    const off = () => {
      const to = me.overSide();
      return to && [...own_(to.x, to.y), to.dry];
    };
    return { ...own, me, hero, town, under, wet, plan, off, at };
  };
  /** The spots that it looks at, in metres from the edge. */
  const FAR = Array.from({ length: 7 }, (_, k) => 0.6 + k * 0.35);
  const is = (a: number, b: number, dry: boolean) => [
    ...[expect.closeTo(a, 6), expect.closeTo(b, 6), dry],
  ];
  const never = () => false;

  test("on the closest dry spot beside it, on both sides", () => {
    for (const side of [1, -1]) {
      const edge = HALF + 0.02;
      // Land from so far on.
      for (const [k, far] of FAR.entries()) {
        const { off } = stands(2, side * 3.5, (_, b) => b * side > edge + far - 0.05);
        expect(off(), `spot ${k}`).toEqual(is(2, side * (edge + far), true));
      }
      const { off } = stands(2, side * 3.5, (_, b) => b * side > edge + 2.8);
      expect(off()).toEqual(is(2, side * (edge + 0.8), false));
    }
  });

  test("not on something so narrow that they fall off it again", () => {
    const edge = HALF + 0.02;
    const strip = (wide: number) => (_: number, b: number) =>
      b > edge + 1.25 && b < edge + 1.25 + wide;
    expect(stands(2, 3.5, strip(0.3)).off()).toEqual(is(2, edge + 0.8, false));
    expect(stands(2, 3.5, strip(0.45)).off()).toEqual(is(2, edge + 1.3, true));
  });

  test("over the stern and over the bow", () => {
    const behind = stands(FROM + 1, 1, (a) => a < FROM - 0.9);
    expect(behind.off()).toEqual(is(FROM - 0.95, 1, true));
    const ahead = stands(TO - 1, 1, (a) => a > TO + 0.9);
    expect(ahead.off()).toEqual(is(TO + 0.95, 1, true));
    // In the corner over whichever is closer to land, and the side goes first.
    const corner = (dry: (a: number, b: number) => boolean) => stands(FROM + 1, 3.5, dry).off();
    const side = HALF + (FROM + 1) / 100;
    expect(corner((a) => a < FROM - 0.5)).toEqual(is(FROM - 0.6, 3.5, true));
    expect(corner((a, b) => a < FROM - 0.5 || b > side + 0.5)).toEqual(
      is(FROM + 1, side + 0.6, true),
    );
    expect(corner((a, b) => a < FROM - 0.5 || b > side + 1.2)).toEqual(is(FROM - 0.6, 3.5, true));
  });

  test("only for who stands close to its edge", () => {
    const side = HALF + 0.02;
    for (const [far, is] of [
      [1.25, true],
      [1.35, false],
    ] as const) {
      expect(stands(2, side - far, never).off() !== null, `side ${far}`).toBe(is);
      expect(stands(2, far - side, never).off() !== null, `other side ${far}`).toBe(is);
      expect(stands(FROM + far, 0.5, never).off() !== null, `stern ${far}`).toBe(is);
      expect(stands(TO - far, 0.5, never).off() !== null, `bow ${far}`).toBe(is);
    }
    // Right in the middle of a narrow one they go to the right.
    expect(stands(0, 0, never, 1).off()).toEqual(is(0, 1.8, false));
  });

  test("not into a wall, but through what only stops who falls", () => {
    const { me, off, at } = stands(2, 3.5, () => true);
    const edge = HALF + 0.02;
    /** One whose side lies so far from the first spot. */
    const wall = (far: number, more: Partial<Wall> = {}) => {
      const [x, y] = at.toMap(2, edge + 0.6 - far - 0.5);
      const box = { x, y, dir: DIR, long: 6, wide: 1, vx: 0, vy: 0, spin: 0, mass: 0 };
      me.near.walls = [{ ...box, ...more } as Wall];
    };
    wall(BODY + 0.02);
    expect(off()).toEqual(is(2, edge + 0.6, true));
    wall(BODY - 0.02);
    expect(off()).toEqual(is(2, edge + 0.95, true));
    wall(BODY - 0.02, { bar: true });
    expect(off()).toEqual(is(2, edge + 0.6, true));
    // One high above the street stops nobody down there, and one a bit below it does.
    wall(BODY - 0.02, { h: 4 });
    expect(off()).toEqual(is(2, edge + 0.6, true));
    wall(BODY - 0.02, { h: 0.1 - APART });
    expect(off()).toEqual(is(2, edge + 0.95, true));
  });

  test("into the water where there is some, and nowhere when it lies on land that is full of walls", () => {
    const { me, off, wet, at } = stands(FROM + 1, 3.5, () => true);
    const [x, y] = at.toMap(0, 0);
    me.near.walls = [
      { x, y, dir: DIR, long: 90, wide: 90, vx: 0, vy: 0, spin: 0, mass: 0 } as Wall,
    ];
    expect(off()).toBeNull();
    // Only behind the stern.
    wet.mockImplementation((px, py) => at.toOwn(px, py)[0] < FROM - 0.7);
    expect(off()).toEqual(is(FROM - 0.8, 3.5, false));
  });

  test("not when they cannot, and not off a high one: that has a ladder", () => {
    const { me, hero, under, plan, seat, off } = stands(2, 3.5, () => true);
    const car = seat("merrow");
    hero.car = null;
    expect(off()).not.toBeNull();
    const ways = [
      [hero, { car }],
      [hero, { rides: car }],
      [hero, { down: 0.1 }],
      [hero, { z: 0.1 }],
      [me, { arrested: true }],
      [plan, { ladder: { a: 1, open: 2 } }],
    ] as const;
    for (const [of, so] of ways) expect(when(of, so, off), Object.keys(so)[0]).toBeNull();
    const away = vi.spyOn(me, "away", "get").mockReturnValue(true);
    expect(off()).toBeNull();
    away.mockRestore();
    under.mockReturnValue(null);
    expect(off()).toBeNull();
    expect(under).toHaveBeenLastCalledWith(hero.x, hero.y, 2.5);
  });

  test("then they stand there or swim there, and that splashes", () => {
    const { me, hero, town } = start();
    const at = vi.spyOn(me, "overSide").mockReturnValue(null);
    const flash = vi.spyOn(town, "flash").mockImplementation(() => {});
    expect(me.stepsOff()).toBe(false);
    for (const dry of [true, false]) {
      const [x, y] = [HERE.x + 3, HERE.y + (dry ? 1 : 2)];
      at.mockReturnValue({ x, y, dry });
      Object.assign(hero, { h: 3, z: -0.1, vz: 2, v: 4, swims: dry });
      expect(me.stepsOff()).toBe(true);
      expect(hero).toMatchObject({ x, y, h: 0, z: 0, vz: 0, v: 0, swims: !dry });
      expect(me.was).toEqual({ x, y });
      expect(flash.mock.calls).toEqual(dry ? [] : [["plunge", x, y]]);
    }
  });
});

describe("from boat to boat", () => {
  const sails = () => {
    const own = start();
    const { town, me } = own;
    const boat = own.seat("splashback", DIR);
    Object.assign(boat, { vx: 1, vy: 2 });
    const rounds = vi.spyOn(town, "floaters").mockReturnValue([]);
    const it = lies(boat.x, boat.y, DIR);
    /** Another boat, with one corner so many metres within reach of only the spot at `k` of theirs. */
    const corner = (box: { long: number; wide: number }, k: number, deep: number) => {
      const reach = boat.wide / 2 + LEAPS;
      const [cx, cy] = it.toMap(k * boat.long, deep);
      const [ox, oy] = lies(0, 0, DIR + Math.PI / 4).toMap(
        box.long / 2 + reach,
        box.wide / 2 + reach,
      );
      return { x: cx + ox, y: cy + oy, dir: DIR + Math.PI / 4 };
    };
    const other = town.free(vehicleOf("bobber"), [9, 9, 9], 0.4, HERE.x, HERE.y, 0);
    Object.assign(other, { ...it.toMap(0, 3), driven: false, vx: 1, vy: 2 });
    Object.assign(other, { x: it.toMap(0, 3)[0], y: it.toMap(0, 3)[1], dir: DIR });
    const next = () => me.alongside();
    return { ...own, boat, other, rounds, corner, next };
  };

  test("the one within reach of any of five spots along theirs", () => {
    const { boat, other, corner, next } = sails();
    for (const k of [-0.4, -0.2, 0, 0.2, 0.4]) {
      // Not so deep that a spot beside it reaches it too.
      Object.assign(other, corner(other, k, -0.08));
      expect(next()?.get(), `at ${k}`).toBe(other);
      Object.assign(other, corner(other, k, 0.08));
      expect(next(), `beside ${k}`).toBeNull();
    }
    expect(boat.long * 0.2).toBeGreaterThan(0.5);
  });

  test("says what it is, for who sails along too", () => {
    const { me, hero, boat, other, next } = sails();
    expect(next()?.label).toBe(other.vehicle.label);
    Object.assign(hero, { car: null, rides: boat });
    expect(me.alongside()?.get()).toBe(other);
  });

  test("as fast as theirs, or nobody lands on it", () => {
    const { boat, other, next } = sails();
    const [vx, vy] = [boat.vx, boat.vy];
    for (const [by, is] of [
      [4.9, true],
      [5.1, false],
      [-4.9, true],
      [-5.1, false],
    ] as const) {
      Object.assign(other, { vx: vx + by * 0.6, vy: vy + by * 0.8 });
      expect(next() !== null, `${by}`).toBe(is);
      Object.assign(other, { vx: vx + by * 0.6, vy: vy - by * 0.8 });
      expect(next() !== null, `${by} the other way`).toBe(is);
    }
  });

  test("not out of anything else, and not when they cannot", () => {
    const { me, hero, seat, boat, next } = sails();
    const [car, ship] = [seat("merrow", DIR), seat("debtor", DIR)];
    hero.car = boat;
    const never = [
      [hero, { car: null }],
      [hero, { car }],
      [hero, { car: ship }],
      [me, { arrested: true }],
    ] as const;
    for (const [of, so] of never) {
      for (const c of [car, ship]) Object.assign(c, { vx: 1, vy: 2 });
      expect(when(of, so, next), JSON.stringify(Object.keys(so))).toBeNull();
    }
    vi.spyOn(me, "away", "get").mockReturnValue(true);
    expect(next()).toBeNull();
  });

  test("not to one that is lost, held, taken or full, nor to what is no boat", () => {
    const { town, other, next } = sails();
    expect(next()).not.toBeNull();
    expect(when(other, { damage: 100 }, next)).toBeNull();
    expect(when(other, { damage: 99 }, next)).not.toBeNull();
    expect(when(other, { vehicle: vehicleOf("merrow") }, next)).toBeNull();
    expect(when(other, { vehicle: vehicleOf("debtor") }, next)).toBeNull();
    const held = vi.spyOn(town, "isHeld").mockImplementation((c) => c === other);
    expect(next()).toBeNull();
    held.mockRestore();
    const driven = vi
      .spyOn(town, "driverOf")
      .mockImplementation((c) => (c === other ? {} : null) as never);
    expect(next()).toBeNull();
    driven.mockRestore();
    const crewed = vi.spyOn(town, "crewed").mockImplementation((c) => c === other);
    expect(next()).toBeNull();
    crewed.mockRestore();
    const seat = vi.spyOn(town, "hasSeat").mockImplementation((c) => c !== other);
    expect(next()).toBeNull();
    seat.mockRestore();
    expect(next()).not.toBeNull();
  });

  test("one that sails its round comes off it only when they land on it", () => {
    const { me, town, boat, other, rounds, next, run } = sails();
    town.remove(other);
    const round = (boatName: Rounder["boat"], x = boat.x, y = boat.y): Rounder => ({
      ...{ id: "r", x, y, dx: 0.6, dy: 0.8, v: 3, dice: 0.5, tractor: null },
      boat: boatName,
    });
    const off = vi.spyOn(town, "offRound").mockReturnValue(other);
    const [far, tug] = [round("tug", boat.x + 90), round("tug")];
    expect(Math.hypot(boxOfRound(tug).vx - boat.vx, boxOfRound(tug).vy - boat.vy)).toBeLessThan(5);
    rounds.mockReturnValue([far]);
    expect(next()).toBeNull();
    rounds.mockReturnValue([far, tug]);
    const to = next();
    expect(rounds).toHaveBeenLastCalledWith(boat.x, boat.y);
    expect(to?.label).toBe(vehicleOf(ON_ROUND.tug ?? "").label);
    expect(off).not.toHaveBeenCalled();
    expect(to?.get()).toBe(other);
    expect(off.mock.calls).toEqual([[tug]]);
    rounds.mockReturnValue([round(null)]);
    expect(next()?.label).toBe(vehicleOf("splashback").label);
    rounds.mockReturnValue([tug]);
    vi.spyOn(me, "drives").mockImplementation(() => {});
    off.mockClear();
    expect(me.jumpsOver()).toBe(true);
    const lost = [1, 2, 3, 4].map(() => {
      run(STEP / 2);
      return off.mock.calls.length;
    });
    expect(lost).toEqual([0, 0, 1, 1]);
  });

  test("the one that came loose first, and before any that sails its round", () => {
    const { town, other, rounds, next } = sails();
    const second = town.free(vehicleOf("bobber"), [9, 9, 9], 0.4, other.x, other.y, DIR);
    Object.assign(second, { driven: false, vx: 1, vy: 2 });
    const { x, y } = other;
    const round = { id: "r", x, y, dx: 0.6, dy: 0.8, v: 3, dice: 0.5, tractor: null, boat: "tug" };
    rounds.mockReturnValue([round as Rounder]);
    expect(next()?.get()).toBe(other);
    town.remove(other);
    expect(next()?.get()).toBe(second);
  });

  test("they let go of theirs first, and have the wheel of the other in the third step", () => {
    const { me, hero, other, boat, run } = sails();
    Object.assign(hero, { v: 2, z: -0.1, vz: 1, h: 1, rides: boat });
    const drives = vi.spyOn(me, "drives").mockImplementation(() => {});
    expect(me.jumpsOver()).toBe(true);
    const still = { v: 0, z: 0, vz: 0, h: 0, swims: true };
    expect(hero).toMatchObject({ ...still, car: null, rides: null });
    const after = [1, 2, 3, 4, 5].map(() => {
      run(STEP / 2);
      return drives.mock.calls.length;
    });
    expect(after).toEqual([0, 0, 1, 1, 1]);
    expect(drives.mock.calls).toEqual([[other]]);
    // Now there is none beside theirs: they have none.
    expect(me.jumpsOver()).toBe(false);
  });

  test("unless it is lost or taken by then, or they are not there any more", () => {
    const lands = (changes: (own: ReturnType<typeof sails>) => void) => {
      const own = sails();
      const drives = vi.spyOn(own.me, "drives").mockImplementation(() => {});
      own.me.jumpsOver();
      own.run(STEP / 2);
      own.run(STEP / 2);
      changes(own);
      own.run(STEP / 2);
      const many = drives.mock.calls.length;
      // A jump that went wrong is over: they do not get that wheel later, when nothing is in the way any more.
      Object.assign(own.hero, { down: 0, car: null, rides: null });
      own.other.damage = 0;
      vi.spyOn(own.town, "driverOf").mockReturnValue(null);
      for (let k = 0; k < 5; k++) own.run(STEP / 2);
      expect(drives).toHaveBeenCalledTimes(many);
      return many;
    };
    expect(lands(() => {})).toBe(1);
    expect(lands(({ other }) => Object.assign(other, { damage: 100 }))).toBe(0);
    expect(lands(({ other }) => Object.assign(other, { damage: 99 }))).toBe(1);
    expect(lands(({ hero }) => Object.assign(hero, { down: 0.2 }))).toBe(0);
    expect(lands(({ hero, boat }) => Object.assign(hero, { car: boat }))).toBe(0);
    expect(lands(({ hero, boat }) => Object.assign(hero, { rides: boat }))).toBe(0);
    expect(
      lands(({ town, other }) => {
        vi.spyOn(town, "driverOf").mockImplementation((c) => (c === other ? {} : null) as never);
      }),
    ).toBe(0);
  });
});

test("the container beside their boat, that they can pull open", () => {
  const { me, town } = start();
  const box = {} as Loose;
  const beside = vi.spyOn(town.spills, "beside").mockReturnValue(null);
  const opens = vi.spyOn(town.systems.ships, "opens").mockImplementation(() => {});
  expect([me.floating(), me.pullsOpen()]).toEqual([null, false]);
  expect(opens).not.toHaveBeenCalled();
  beside.mockReturnValue(box);
  expect(me.floating()).toBe(box);
  expect(asked(beside, { me }).at(-1)).toEqual(["me"]);
  expect(me.pullsOpen()).toBe(true);
  expect(asked(opens, { me })).toEqual([["me", box]]);
  expect(when(me, { arrested: true }, () => me.floating())).toBeNull();
  vi.spyOn(me, "away", "get").mockReturnValue(true);
  expect(me.floating()).toBeNull();
});
