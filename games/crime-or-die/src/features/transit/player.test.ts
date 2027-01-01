/**
 * Somebody and public transport: walking in a station, the stations close by, a train that comes, and what the signs say. The timetable
 * and the stations are made up here, so everything is exactly where a test wants it. Real ones: `incity.test.ts` and `play/railway.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { painOf } from "../../people/health";
import { Guide } from "../../play/guide";
import { APART } from "../../play/height";
import { PLAIN, testSpot } from "../../play/testspot";
import { sameStreet } from "../../play/teststreet";
import { when } from "../../play/testwhen";
import type { Town } from "../../play/town";
import type { Wish } from "../../play/wish";
import { World } from "../../play/world";
import { Flow } from "../../traffic/flow";
import { belowAt, type Paper, paperLines, STOP, spotAt } from "./testtransit";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const HANDS: Wish = {
  ...{ gas: 0, brake: 0, turn: 0, push: 0, toward: 0, hand: false, run: false },
};
const nothing = () => {};
const street = sameStreet(city, HERE);

type Me = ReturnType<typeof street>["me"];
type Travels = NonNullable<Me["travels"]>;
const hallOf = (more: object = {}) => ({
  ...{ id: -5, deep: false, ready: true, people: [], step: vi.fn() },
  ...{ shoulder: vi.fn(() => ({ a: 0, b: 0 })), covers: () => false, hosts: () => false },
  ...more,
});
/** With trains to travel with. They are in a station, unless a test says `now: null`. */
const start = (more: object = {}) => {
  const own = street();
  const { me } = own;
  const travels = {
    ...{ now: { kind: "station" }, hit: null, high: null, level: null, hall: null, onRails: false },
    ...{
      step: vi.fn((..._: unknown[]) => true),
      nudge: vi.fn(),
      hallsNear: vi.fn(() => [] as unknown[]),
    },
    ...{ blocks: () => false, enter: () => false, ...more },
  };
  Object.assign(me, { travels, time: 77 });
  const fling = vi.spyOn(me, "fling").mockImplementation(nothing);
  const move = (wish: Partial<Wish> = {}) => me.move({ ...HANDS, ...wish });
  return {
    ...own,
    me,
    travels: travels as typeof travels & Omit<Travels, keyof typeof travels>,
    fling,
    move,
  };
};

describe("walking in a station", () => {
  test("as fast and the way that they want, over the floor that is there", () => {
    const { me, hero, travels, move } = start();
    const goes = (wish: Partial<Wish>) => {
      const from = hero.steps;
      move(wish);
      const [who, walk, dt, time] = travels.step.mock.lastCall ?? [];
      expect([who, dt, time]).toEqual([hero, STEP, 77]);
      return { walk, steps: hero.steps - from };
    };
    const way = { ax: expect.closeTo(Math.cos(0.7), 9), ay: expect.closeTo(Math.sin(0.7), 9) };
    for (const [wish, v] of [
      [{ push: 0.5 }, 2],
      [{ push: 0.5, run: true }, 3.5],
      [{ push: 1 }, 7],
    ] as const) {
      const { walk, steps } = goes({ toward: 0.7, ...wish });
      expect(walk).toEqual({ ...way, v: expect.closeTo(v, 9) });
      expect(steps).toBeCloseTo(v * STEP, 9);
      expect(me.goes).toEqual([way.ax, way.ay]);
    }
    // Who stands still looks where they went last.
    expect(goes({})).toEqual({ walk: { ax: 0, ay: 0, v: 0 }, steps: 0 });
    expect(me.goes).toEqual([way.ax, way.ay]);
  });

  test("when the station has nothing for them, they walk on the street in that step", () => {
    const { hero, travels, move } = start();
    travels.step.mockReturnValue(false);
    const from = hero.x;
    move({ push: 0.5, toward: 0 });
    expect(hero.x).toBeGreaterThan(from);
  });

  test("as high as the floor under their feet, also after they moved", () => {
    const { hero, travels, move } = start({ high: (x: number) => (x - HERE.x) * 0.5 });
    const heights: number[] = [];
    hero.x = HERE.x + 4;
    travels.step.mockImplementation(() => {
      heights.push(hero.h);
      hero.x += 1;
      return true;
    });
    move();
    expect([...heights, hero.h]).toEqual([expect.closeTo(2, 9), expect.closeTo(2.5, 9)]);
  });

  test("past the others in there, who make some room", () => {
    const hall = hallOf({ shoulder: vi.fn(() => ({ a: 0.1, b: -0.2 })) });
    const { hero, travels, move } = start({ hall, high: (x: number) => (x - HERE.x) * 0.5 });
    hero.x = HERE.x + 4;
    travels.nudge.mockImplementation((who, a) => {
      who.x += a;
    });
    move();
    expect(travels.nudge).not.toHaveBeenCalled();
    move({ push: 0.5 });
    expect(hall.shoulder.mock.calls).toEqual([[HERE.x + 4, hero.y, 2]]);
    expect(travels.nudge.mock.calls).toEqual([[hero, 0.1, -0.2]]);
    expect(hero.h).toBeCloseTo(2.05, 9);
    // However slowly they walk.
    move({ push: 0.1 });
    expect(travels.nudge).toHaveBeenCalledTimes(2);
    // With nobody in there, such as on board, there is nobody to make room.
    travels.hall = null;
    move({ push: 0.5 });
    expect(travels.nudge).toHaveBeenCalledTimes(2);
  });

  test("a train that comes in throws them", () => {
    const { travels, move, fling } = start();
    // It is in this step that it hits them.
    travels.step.mockImplementation(() => {
      Object.assign(travels, { hit: { ux: 0.6, uy: 0.8, v: 9, side: -1 } });
      return true;
    });
    move();
    expect(fling.mock.calls).toEqual([[0.6, 0.8, 9, -1]]);
    travels.step.mockImplementation(() => {
      travels.hit = null;
      return true;
    });
    move();
    expect(fling).toHaveBeenCalledTimes(1);
  });

  test("out of it they are on the street, or down in the cutting that they walked into", () => {
    const leaves = (h: number) => {
      const { flow, hero, travels, move } = start({ high: () => h });
      const { x } = hero;
      // Only where they come out it is that deep.
      vi.spyOn(flow.hollows, "at").mockImplementation(
        (hx) => ({ z: hx === x + 1 ? -3 : -9 }) as never,
      );
      travels.step.mockImplementation(() => {
        hero.x = x + 1;
        Object.assign(travels, { now: null, high: null });
        return true;
      });
      move();
      return hero.h;
    };
    expect([leaves(-APART - 0.1), leaves(0.1 - APART), leaves(APART + 1)]).toEqual([-3, 0, 0]);
  });

  test("a hole without a floor of its own is as high as the street", () => {
    const { flow, hero, travels, move } = start({ high: () => -5 });
    vi.spyOn(flow.hollows, "at").mockReturnValue(null);
    travels.step.mockImplementation(() => {
      Object.assign(travels, { now: null, high: null });
      return true;
    });
    move();
    expect(hero.h).toBe(0);
  });

  test("in a shop there is no floor of a station", () => {
    const { me, hero } = start({ high: () => 4 });
    hero.h = 0;
    Object.assign(me, { inside: {} });
    me.transit.rises();
    expect(hero.h).toBe(0);
    Object.assign(me, { inside: null });
    me.transit.rises();
    expect(hero.h).toBe(4);
    Object.assign(me, { travels: null });
    hero.h = 1;
    me.transit.rises();
    expect(hero.h).toBe(1);
  });
});

describe("the stations close by", () => {
  test("are looked for every 20 steps, and when somebody sent them elsewhere", () => {
    const { me, hero, travels, move } = start({ now: null });
    const at: number[] = [];
    for (let k = 0; k < 61; k++) {
      travels.hallsNear.mockClear();
      move();
      if (travels.hallsNear.mock.calls.length > 0) at.push(k);
    }
    expect(at.length).toBeGreaterThanOrEqual(3);
    expect(at.slice(1).map((k, n) => k - (at[n] ?? 0))).toEqual(at.slice(1).map(() => 20));
    // Right after that it is not their turn yet.
    while (travels.hallsNear.mock.calls.length === 0) move();
    travels.hallsNear.mockClear();
    move();
    expect(travels.hallsNear).not.toHaveBeenCalled();
    me.was = { x: hero.x + 7, y: hero.y };
    move();
    expect(travels.hallsNear.mock.calls).toEqual([[hero.x, hero.y, 22]]);
    // In a station or a train they are further apart.
    Object.assign(travels, { now: { kind: "ride" } });
    me.was = { x: hero.x + 7, y: hero.y };
    move();
    expect(travels.hallsNear).toHaveBeenLastCalledWith(hero.x, hero.y, 45);
  });

  test("a step in which somebody sent them is not one of those twenty", () => {
    const { me, hero, travels, move } = start({ now: null });
    const looks = (many: number) => {
      travels.hallsNear.mockClear();
      for (let k = 0; k < many; k++) move();
      return travels.hallsNear.mock.calls.length;
    };
    expect([looks(1), looks(5)]).toEqual([1, 0]);
    me.was = { x: hero.x + 7, y: hero.y };
    expect([looks(1), looks(14), looks(1)]).toEqual([1, 0, 1]);
  });

  test("in a shop there are none", () => {
    const { me, hero, travels, move } = start({ now: null });
    me.halls = [hallOf() as never];
    me.was = { x: hero.x + 7, y: hero.y };
    // The first thing in a step that does not mind what kind of shop it is.
    vi.spyOn(me as unknown as { peep(): void }, "peep").mockImplementation(() => {
      const nerves = { blows: [] };
      const place = { toRoom: () => ({ a: 1, b: 1 }), holds: () => false };
      const inside = { unit: {}, people: [], nerves, ...place };
      Object.assign(me, { inside });
    });
    move();
    expect(me.halls).toEqual([]);
    expect(travels.hallsNear).not.toHaveBeenCalled();
  });

  test("go on with their day, and know who walks in there", () => {
    const [own, other] = [hallOf(), hallOf({ deep: true })];
    const { me, hero, flow, travels, move } = start({ hall: own, high: () => 3 });
    me.halls = [own, other] as never;
    travels.hallsNear.mockReturnValue([own, other]);
    flow.hour = 13;
    move();
    expect(own.step.mock.calls).toEqual([[STEP, { a: hero.x, b: hero.y, h: 3 }, 77, 13]]);
    expect(other.step.mock.calls).toEqual([[STEP, null, 77, 13]]);
  });

  test("stay as they are in a city where nothing drives", () => {
    const hall = hallOf();
    const { me, hero, move } = start();
    Object.assign(me, { travels: null, halls: [hall] });
    me.was = { x: hero.x + 7, y: hero.y };
    move();
    expect([me.halls, hall.step.mock.calls.length]).toEqual([[hall], 0]);
  });

  test("of the metro they only get ready, as long as nobody walks down", () => {
    const all = [
      [hallOf({ deep: true, ready: true }), 0],
      [hallOf({ deep: true, ready: false }), 1],
      [hallOf({ deep: false, ready: true }), 1],
    ] as const;
    const { me, travels, move } = start({ now: null });
    const halls = all.map(([hall]) => hall);
    me.halls = halls as never;
    travels.hallsNear.mockReturnValue(halls);
    move();
    expect(halls.map((h) => h.step.mock.calls.length)).toEqual(all.map(([, times]) => times));
  });
});

describe("on the tracks of the railway", () => {
  /** On something `h` metres high, with a train of so many metres per second over them. */
  const tracks = (h = 2, [vx, vy] = [6, 8]) => {
    const own = start({ now: null });
    const { town, me, hero } = own;
    const over = vi.fn(() => ({ high: h, vx, vy }) as never as object | null);
    Object.assign(town, { trains: { over } });
    vi.spyOn(town.floors, "at").mockReturnValue({ z: h, gx: 0, gy: 0 });
    hero.h = h;
    me.goes = [0.6, -0.8];
    return { ...own, me, hero, town, over };
  };

  test("a train throws them, to the side that they were going", () => {
    const { me, hero, move, fling, over } = tracks();
    move();
    expect(over).toHaveBeenLastCalledWith(hero.x, hero.y, 77, "train");
    // -0.8 * 0.6 - 0.6 * 0.8.
    expect(fling.mock.calls).toEqual([[0.6, 0.8, 10, expect.closeTo(-0.96, 9)]]);
    me.goes = [0.8, 0.6];
    move();
    expect(fling.mock.lastCall?.[3]).toBeCloseTo(0.6 * 0.6 - 0.8 * 0.8, 9);
    over.mockReturnValue(null);
    move();
    expect(fling).toHaveBeenCalledTimes(2);
  });

  test("one that stands there is a wall", () => {
    const { hero, move, fling } = tracks(2, [0.3, 0.4]);
    const { x, y } = hero;
    hero.v = 0.001;
    move();
    expect([hero.x, hero.y, hero.v]).toEqual([
      ...[expect.closeTo(x - 0.6 * 0.12, 6), expect.closeTo(y + 0.8 * 0.12, 6), 0],
    ]);
    expect(fling).not.toHaveBeenCalled();
  });

  test("only up there or down in the cutting, and only when they stand in its way", () => {
    const thrown = (h: number, change: (own: ReturnType<typeof tracks>) => void = nothing) => {
      const own = tracks(h);
      change(own);
      own.move();
      return own.fling.mock.calls.length;
    };
    expect([thrown(0.25), thrown(0.35), thrown(-0.25), thrown(-0.35)]).toEqual([0, 1, 0, 1]);
    // On the way down from it they fall already.
    expect(thrown(2, ({ hero }) => Object.assign(hero, { down: 0.5 }))).toBe(0);
    const swims = ({ town }: ReturnType<typeof tracks>) => {
      vi.spyOn(town.ground, "at").mockReturnValue({ water: true, grip: 1, drag: 0 } as never);
    };
    expect(thrown(2, swims)).toBe(0);
    expect(thrown(2, ({ town }) => Object.assign(town, { trains: null }))).toBe(0);
    // In a station a train has its own way to hit them, and beside somebody in a car it hits the car.
    expect(thrown(2, ({ travels }) => Object.assign(travels, { now: {}, high: () => 2 }))).toBe(0);
    const rides = ({ hero, seat }: ReturnType<typeof tracks>) => {
      const car = seat();
      Object.assign(car, { h: 2 });
      Object.assign(hero, { car: null, rides: car });
    };
    expect(thrown(2, rides)).toBe(0);
    const inside = ({ me }: ReturnType<typeof tracks>) => {
      // After all that asks what kind of shop it is.
      vi.spyOn(me.fight, "step").mockImplementation(nothing);
      vi.spyOn(me.helping, "tend").mockImplementation(() => {
        const shop = { unit: {}, people: [], toRoom: () => ({ a: 1, b: 1 }), covers: () => false };
        Object.assign(me, { inside: shop });
        return true;
      });
    };
    expect(thrown(2, inside)).toBe(0);
  });

  test("in their car it hurts as hard as the train hits it, and they fly no way of their own", () => {
    const { me, town, seat, move, fling } = tracks();
    const car = seat();
    car.h = 2;
    for (const what of ["heave", "crash", "couple"] as const) {
      vi.spyOn(town, what).mockImplementation(nothing);
    }
    const hurt = vi.spyOn(me, "hurt").mockImplementation(nothing);
    const rammed = vi.spyOn(town, "rammed").mockReturnValue(7);
    move();
    expect(rammed.mock.calls).toEqual([[car]]);
    expect(hurt).toHaveBeenLastCalledWith(painOf("crash", 7), "crash");
    expect(hurt).toHaveBeenCalledTimes(2);
    expect([me.shake, me.hardest]).toEqual([0.5, 7]);
    // Never more than that, and it takes nothing away.
    rammed.mockReturnValue(70);
    move();
    expect(me.shake).toBe(1);
    me.shake = 9;
    rammed.mockReturnValue(7);
    move();
    expect(me.shake).toBeGreaterThan(1);
    me.shake = 0;
    hurt.mockClear();
    rammed.mockReturnValue(0);
    move();
    expect([me.shake, me.hardest, hurt.mock.calls.length]).toEqual([0, 0, 1]);
    expect(fling).not.toHaveBeenCalled();
  });
});

describe("what the signs say", () => {
  /** A line of ferries, with a landing where they stand and one far away. */
  const ferries = () => {
    const landing = (x: number) => ({ x, y: HERE.y, dx: 1, dy: 0 });
    const ends = [
      { island: 0, name: "Here", x: 1, y: 2 },
      { island: 1, name: "There", x: 3, y: 4 },
    ];
    const line = {
      ...{ ends, takes: 60, every: 300, many: 2, missing: 0 },
      ferry: { landings: [landing(HERE.x + 1), landing(HERE.x + 9000)] },
      next: (_: number, now: number) => ({ here: false, seconds: now, after: 500 }),
    };
    return { many: 1, lines: [line], lineOf: () => line };
  };
  const signs = () => {
    const board = vi.fn(() => ({ name: "Stop", list: [] }) as object | null);
    const own = start({ now: null, board });
    Object.assign(own.hero, { x: HERE.x, y: HERE.y });
    const islands = [{ name: "Main" }, { name: "Other" }];
    const { flow, me } = own;
    const under = vi.spyOn(own.town.systems.ships, "ferryUnder").mockReturnValue(null);
    /** With that ferry line, or with none. */
    const says = (sails = true) => {
      const { many, ...more } = ferries();
      const so = { ferries: { ...more, many: sails ? many : 0 }, city: { ...flow.city, islands } };
      return when(flow, so, () => me.board());
    };
    return { ...own, board, under, says };
  };

  test("the ferry goes first, by the clock of the timetable, and then the stop where they stand", () => {
    const { hero, board, says } = signs();
    expect(says()).toMatchObject({
      name: "Here",
      list: [{ towards: "Other", in: 77, after: 500 }],
    });
    expect(board).not.toHaveBeenCalled();
    expect(says(false)?.name).toBe("Stop");
    expect(board.mock.calls).toEqual([[hero, 77]]);
    board.mockReturnValue(null);
    expect(says(false)).toBeNull();
  });

  test("who drives there only gets that of the ferry, and in a shop there is none", () => {
    const { me, seat, says } = signs();
    const car = seat();
    expect([says()?.name, says(false)]).toEqual(["Here", null]);
    Object.assign(me.hero, { car: null, rides: car });
    expect([says()?.name, says(false)]).toEqual(["Here", null]);
    Object.assign(me.hero, { rides: null });
    Object.assign(me, { inside: {} });
    expect([says(), says(false)]).toEqual([null, null]);
    // A city without anything that drives by a timetable.
    Object.assign(me, { inside: null, travels: null });
    expect([says()?.name, says(false)]).toEqual(["Here", null]);
  });

  test("in a station it is that of the station", () => {
    const { travels, says } = signs();
    Object.assign(travels, { now: { kind: "station" } });
    expect(says()?.name).toBe("Stop");
  });

  test("on board it says when it leaves, for who sits in a car on it too", () => {
    const { me, hero, under, seat, says } = signs();
    under.mockReturnValue({ n: 0, to: 1, at: null, left: 40 } as never);
    expect(says()).toMatchObject({ name: "On board", list: [{ towards: "Other", in: 40 }] });
    expect(under).toHaveBeenLastCalledWith(hero);
    const car = seat();
    me.ferry();
    expect(under).toHaveBeenLastCalledWith(car);
    Object.assign(hero, { car: null, rides: car });
    me.ferry();
    expect(under).toHaveBeenLastCalledWith(car);
  });

  test("where the ferries leave, and to which island", () => {
    const { me, flow } = signs();
    const [line] = ferries().lines;
    const far = {
      ends: [
        { island: 1, x: 5, y: 6 },
        { island: 7, x: 7, y: 8 },
      ],
    };
    const islands = [{ name: "Main" }, { name: "Other" }];
    const so = { ferries: { lines: [line, far] }, city: { islands } };
    expect(when(flow, so, () => me.landings)).toEqual([
      { n: 0, to: "Other", x: 1, y: 2 },
      { n: 1, to: "Main", x: 3, y: 4 },
      { n: 2, to: "", x: 5, y: 6 },
      { n: 3, to: "Other", x: 7, y: 8 },
    ]);
  });

  test("what they can do at a stop, when they stand there and nothing holds them", () => {
    const all = [{ label: "Get on" }];
    const choices = vi.fn(() => all);
    const { me, hero, seat } = start({ now: null, choices });
    const can = () => me.choices();
    expect(can()).toBe(all);
    expect(choices.mock.calls).toEqual([[hero, 77]]);
    const car = seat();
    hero.car = null;
    const never = [
      [hero, { car }],
      [hero, { rides: car }],
      [hero, { down: 0.1 }],
      [hero, { swims: true }],
      [me, { inside: {} }],
      [me, { travels: null }],
    ] as const;
    for (const [of, so] of never) expect(when(of, so, can), Object.keys(so)[0]).toEqual([]);
  });

  test("whether the city has a railway", () => {
    const { me, flow } = signs();
    const has = (...systems: string[][]) => {
      const islands = systems.map((all) => ({
        transit: { lines: all.map((system) => ({ system })) },
      }));
      return when(flow, { city: { islands } }, () => me.railway);
    };
    expect([has(["tram", "bus"], []), has(["tram"], ["metro", "train"])]).toEqual([false, true]);
  });
});

describe("what somebody gets when they come into a city", () => {
  /** A city on paper where the railway lies in its cutting, as in the game: there it is the flow that knows how deep that is. */
  const arrives = (paper = paperLines(), vehicles: Paper["rides"] | null = paper.rides) => {
    const flow = new Flow(paper.city);
    const deep = (x: number, y: number) => (belowAt(x, y) ? { z: -belowAt(x, y) } : null);
    vi.spyOn(flow.hollows, "at").mockImplementation(deep as never);
    const joins = (town?: Town) =>
      new World(flow, ...spotAt(100, 30), parkedIn, undefined, vehicles, town);
    return { ...paper, flow, joins };
  };

  test("trips of their own, that stay the same ones: two in one town do not share them", () => {
    const { rides, joins } = arrives();
    const ann = joins();
    const bob = joins(ann.town);
    expect(bob.town).toBe(ann.town);
    const { travels } = ann;
    if (!travels || !bob.travels) throw new Error("Nothing drives here");
    expect(bob.travels).not.toBe(travels);
    for (const who of [ann, bob]) who.move({ ...HANDS });
    expect(ann.travels).toBe(travels);
    // The same trains, and the town knows of those too.
    expect(ann.town.trains).toBe(rides);
    const hall = (who: World) => who.travels?.hallsNear(...spotAt(200, 0), 5)[0];
    expect(hall(ann)).toBeDefined();
    expect(hall(ann)).toBe(hall(ann));
    expect(hall(ann)).not.toBe(hall(bob));
  });

  test("in the next city they have other trips, about that one", () => {
    const [first, next] = [arrives(), arrives()];
    const [then, now] = [first.joins(), next.joins()];
    const at = spotAt(200, 0);
    const [old, own] = [then, now].map((who) => who.travels?.hallsNear(...at, 5)[0]);
    expect(own).not.toBe(old);
    expect(own?.walk).not.toBe(old?.walk);
    expect(own?.walk).toBe(now.travels?.walkOf(0, STOP.north));
  });

  test("where nothing drives they have none", () => {
    const { joins } = arrives(paperLines(), null);
    const ann = joins();
    expect([ann.travels, ann.town.trains, ann.hall, ann.choices()]).toEqual([null, null, null, []]);
  });

  test("the floor of the cutting is the ground round a station of the railway", () => {
    const { joins } = arrives();
    const ann = joins();
    // Onto the tracks beside its platform. On the street above nobody gets in there.
    const [x, y] = spotAt(900, 1600 + 2.1);
    Object.assign(ann.hero, { x, y });
    expect(ann.travels?.enter(ann.hero)).toBe(true);
    expect(ann.travels?.onRails).toBe(true);
  });

  test("a plan for each who asks, over their own guide, about who plays", () => {
    const { joins } = arrives();
    const [ann, bob] = [joins(), joins()];
    const guide = new Guide(ann);
    const plans = [
      ann.transit.plans(guide),
      ann.transit.plans(guide),
      bob.transit.plans(new Guide(bob)),
    ];
    expect(new Set(plans).size).toBe(3);
    const [own, other] = plans;
    const [x, y] = spotAt(300, 200);
    own?.go({ name: "Home", x, y });
    own?.look(5);
    expect([guide.goal?.name, own?.goal?.name, other?.goal]).toEqual(["Home", "Home", null]);
    // It looks at who asked for it, and at nobody else.
    Object.assign(bob.hero, { x, y });
    guide.look(6);
    own?.look(6);
    expect(own?.news).toBeNull();
    Object.assign(ann.hero, { x, y });
    guide.look(7);
    own?.look(7);
    expect(own?.news).toEqual({ name: "Home", why: "there" });
  });
});
