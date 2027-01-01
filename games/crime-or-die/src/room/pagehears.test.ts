/**
 * What a page does with a message of the owner's device, and in which order: what goes in as it is, the traffic, the people, and who is at
 * the wheel. Loose cars, and whose each is: `pagehears-cars.test.ts`. What it does not believe any more after a break in the connection or a
 * night: `pagehears-break.test.ts`. What it holds of single features is in `pagepieces.test.ts`, and what the owner's device says in
 * `gathers.test.ts`.
 *
 * It gives a page a message and looks at what is there then, and not at who took it in. So it stays as it is when that code moves.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { hashText } from "../map/num";
import { FOLK } from "../people/folk";
import type { Kind } from "../people/look";
import { noLaw } from "../play/law";
import type { Loose } from "../play/loose";
import { Town } from "../play/town";
import type { Service } from "../traffic/body";
import { body, car, carLook, folkLook, HERE, near, quiet, walker } from "./testnear";
import { must, onPage } from "./testpagehears";
import { Page } from "./testroom";

const { city, CAB, open, cars, words } = onPage();

afterEach(() => {
  vi.restoreAllMocks();
});
type Own = ReturnType<typeof open>;

/** A line of buses straight to the east, that is on no map here. */
const LINE = {
  ...{ id: 4, kind: "bus", long: 12, wide: 2.5, count: 3, round: 100, phases: [] },
  legs: [{ long: 500, ring: false, spot: (s: number) => [HERE.x + s, HERE.y + 9] }],
  ...{ timeOf: () => 0, place: () => null },
} as unknown as Service;

test("the order in which a page takes a message in", () => {
  const { mirror, me, flow } = open({ cars });
  const said: string[] = [];
  const says = (word: string) => {
    if (said.at(-1) !== word) said.push(word);
  };
  /** Says it when somebody asks for this, or sets it. */
  const touched = (o: object, name: string, word: string, how: "get" | "set") => {
    let own = (o as Record<string, unknown>)[name];
    Object.defineProperty(o, name, {
      configurable: true,
      get() {
        if (how === "get") says(word);
        return own;
      },
      set(v) {
        if (how === "set") says(word);
        own = v;
      },
    });
  };
  /** Says it when somebody calls this, and lets them. */
  const called = <T extends object>(o: T, name: keyof T & string, word: string) => {
    const run = o[name] as (...given: unknown[]) => unknown;
    vi.spyOn(o, name as never).mockImplementation(function (this: unknown, ...given: unknown[]) {
      says(word);
      return run.apply(this, given);
    } as never);
  };

  (flow.timetable as Map<number, Service>).set(4, LINE);
  // They sit in no car, and the town thinks they do: at the wheel of one and beside who drives the other.
  mirror.pay(1);

  touched(me.law, "heat", "law", "set");
  touched(me, "ups", "what is better about them", "set");
  called(mirror.systems.desk.strips, "splice", "spikes");
  called(mirror.systems.desk.closed, "splice", "bridges");
  // What these do themselves is not about the message.
  vi.spyOn(me, "jailed").mockImplementation(() => says("brought to a station"));
  vi.spyOn(me, "getUp").mockImplementation(() => says("helped up"));
  vi.spyOn(me, "score", "set").mockImplementation(() => {
    says(`money, with ${mirror.controls([60, 40]).r.length} reports on their way`);
  });
  touched(flow, "absent", "buses that are gone", "set");
  touched(flow.brigade, "jets", "water", "set");
  called(flow.timetable as Map<number, Service>, "get", "the traffic");
  called(mirror.ground.planks, "of", "rafts");
  called(mirror.systems.oil.all, "push", "oil");
  called(Town.prototype, "free", "a new car");
  touched(flow.works, "mine", "cranes", "get");
  called(mirror.trailers, "push", "trailers");
  called(mirror.systems.fire.all, "push", "trees that burn");
  vi.spyOn(mirror.systems.ships, "all", "get").mockImplementation(() => {
    says("what sails");
    return [];
  });
  called(mirror.systems.finds.all, "splice", "things to pick up");
  called(mirror.systems.shells.pools, "splice", "fire");
  vi.spyOn(mirror, "send").mockImplementation(([k]) => {
    says(`sends ${k}`);
    return 9;
  });
  vi.spyOn(mirror.systems.races, "hears").mockImplementation(() => says("the race"));

  const message = quiet({
    ...{ ack: 1, jails: 1, helped: 1, money: 5, cars: [...cars, car(9, { look: carLook() })] },
    ...{ bodies: [body(3, { line: { service: 4, number: 1, leg: 0, at: 5 } })], car: 7, along: 8 },
    rafts: [
      {
        ...{ id: 5, ...near(23, 1.5), dir: 0, vx: 0, vy: 0, spin: 0 },
        look: { stamp: 9, keys: ["pier:0:0:0:0"] },
      },
    ],
    oil: [{ id: 6, ...near(-9, 9), wide: 5, old: 1, lit: -1, burns: 50 }],
    trailers: [{ id: 40, kind: "box", ...near(3, 3), dir: 0 }],
    fires: [{ ...near(1, 1), h: 0, left: 5, water: 0 }],
    drops: [{ id: 1, what: "health", ...near(2, 1), h: 0 }],
    pools: [{ ...near(4, 1), h: 0, left: 3, wide: 2, mine: false }],
  });
  // Of these there is nothing else to see at that moment.
  me.seat = { place: {} } as never;
  for (const [name, word] of [
    ["air", "the helicopter"],
    ["table", "the table"],
    ["job", "the job"],
    ["hoses", "hoses"],
    ["walkers", "people"],
    ["bags", "bags"],
  ] as const) {
    touched(message, name, word, "get");
  }
  mirror.hear(101, message);
  expect(said).toEqual([
    ...["law", "what is better about them", "spikes", "bridges", "the helicopter"],
    ...["brought to a station", "helped up", "money, with 0 reports on their way", "the table"],
    ...["the job", "buses that are gone", "water", "hoses", "the traffic", "people"],
    ...["rafts", "oil", "a new car", "cranes", "trailers", "trees that burn", "what sails"],
    ...["things to pick up", "bags", "fire", "sends out", "sends off", "the race"],
  ]);
});

describe("what goes in as it is", () => {
  test("the law, spikes, bridges, water, hoses and buses that are gone, in the place of what was there", () => {
    const strip = (id: number) => ({ id, ...near(id, 0), dir: 0, long: 5, out: true });
    const mouth = { ...near(9, 9), dx: 1, dy: 0, half: 6 };
    const own = open({
      strips: [strip(1)],
      closed: [mouth],
      jets: [{ ...near(1, 1), tx: 0, ty: 0 }],
    });
    const { mirror, me, flow, hears } = own;
    // Others hold on to these.
    const [law, strips, closed] = [me.law, mirror.systems.desk.strips, mirror.systems.desk.closed];
    expect([strips.length, closed.length, flow.brigade.jets.length]).toEqual([1, 1, 1]);
    const ups = { body: 1, vest: 2, aid: 3, bag: 4 };
    const jets = [2, 3].map((dx) => ({ ...near(dx, 1), tx: 1, ty: 2 }));
    const hoses = [{ line: [near(1, 1), near(2, 2)], spray: null }];
    hears(101, {
      ...{ law: { ...noLaw(), heat: 3, seen: true }, ups, jets, hoses },
      ...{ strips: [strip(2), strip(3)], missing: [{ service: 4, number: 2 }] },
    });
    expect(me.law).toBe(law);
    expect(law).toMatchObject({ heat: 3, seen: true });
    expect(me.ups).toEqual(ups);
    expect(mirror.systems.desk.strips).toBe(strips);
    expect(strips).toEqual([strip(2), strip(3)]);
    expect(mirror.systems.desk.closed).toBe(closed);
    expect(closed).toEqual([]);
    expect(flow.brigade.jets).toEqual(jets);
    expect(mirror.systems.fire.hosesFor()).toEqual(hoses);
    expect([flow.missing(4, 2), flow.missing(4, 1), flow.missing(2, 2)]).toEqual([
      ...[true, false, false],
    ]);
  });

  test("a page without anybody on it yet does not mind", () => {
    const { mirror, flow } = new Page("ann", city);
    const all = {
      ...{ ack: 0, jails: 2, helped: 3, money: 9, car: 7, along: 8, cars },
      ...{ law: { ...noLaw(), cuffs: true }, drops: [{ id: 1, what: "health", ...HERE, h: 0 }] },
      pools: [{ ...near(4, 1), h: 0, left: 3, wide: 2, mine: true }],
    } as const;
    for (const t of [100, 101]) mirror.hear(t, quiet({ ...all, cars, jails: t } as never));
    flow.advance(101, { x0: 0, y0: 0, x1: 0, y1: 0 });
    expect(mirror.loose).toHaveLength(2);
    expect(mirror.systems.finds.all).toEqual([
      { ...must(all.drops[0]), much: 0, from: "", shop: 0 },
    ]);
    expect(mirror.systems.shells.pools).toMatchObject([{ by: null, left: 3 }]);
    expect(mirror.controls([60, 40]).r).toEqual([]);
    mirror.forget();
    expect(mirror.loose).toEqual([]);
  });

  test("what lies in the shop where they are is of that shop", () => {
    const own = open();
    Object.defineProperty(own.me, "shop", { value: 77 });
    const pool = { ...near(4, 1), h: 0, left: 3, wide: 2, mine: true };
    const drop = { id: 1, what: "health" as const, ...near(2, 1), h: 0 };
    own.hears(101, { drops: [drop], pools: [pool, { ...pool, mine: false }] });
    expect(own.mirror.systems.finds.all).toEqual([{ ...drop, much: 0, from: "", shop: 77 }]);
    const { mine, ...fire } = pool;
    expect(own.mirror.systems.shells.pools).toEqual([
      { ...fire, by: own.me, shop: 77 },
      { ...fire, by: null, shop: 77 },
    ]);
  });
});

describe("trailers and trees that burn", () => {
  test("a trailer that is there already only moves", () => {
    const own = open();
    const trailer = (id: number, dx: number) =>
      ({ id, kind: "tank", ...near(dx, dx * 2), dir: dx }) as const;
    const { trailers } = own.mirror;
    own.hears(101, { trailers: [trailer(40, 1), trailer(41, 2)] });
    const [first, second] = trailers;
    expect(first).toMatchObject({ ...trailer(40, 1), near: false });
    own.hears(102, { trailers: [trailer(41, 5), trailer(42, 3)] });
    expect(trailers).toHaveLength(2);
    expect(trailers[0]).toBe(second);
    expect(second).toMatchObject(trailer(41, 5));
    expect(trailers[1]).toMatchObject(trailer(42, 3));
    expect(first).toMatchObject(trailer(40, 1));
  });

  test("a tree burns on, and another one more than half a metre from there is another fire", () => {
    const own = open();
    const { mirror } = own;
    const fire = (dx: number, left: number) => ({ ...near(dx, 1), h: 2, left, water: left / 10 });
    mirror.now = 50;
    own.hears(101, { fires: [fire(1, 20)] });
    const fires = mirror.systems.fire.all;
    const [first] = fires;
    const tree = { ...near(1, 1), h: 2 };
    expect(first).toEqual({ ...fire(1, 20), tree, car: null, since: 50, high: 4.4, size: 2.6 });
    mirror.now = 51;
    own.hears(102, { fires: [fire(9, 5), fire(1.49, 18)] });
    expect(mirror.systems.fire.all).toBe(fires);
    expect(fires).toHaveLength(2);
    expect(fires[0]).toMatchObject({ ...fire(9, 5), since: 51 });
    expect(fires[1]).toBe(first);
    // It stays where it was.
    expect(first).toMatchObject({ ...near(1, 1), left: 18, water: 1.8, since: 50 });
    own.hears(103, { fires: [fire(1.51, 17)] });
    expect(fires).toHaveLength(1);
    expect(fires[0]).not.toBe(first);
  });
});

describe("in the traffic", () => {
  test("something new is there when its looks are, and a bus of the timetable without", () => {
    const own = open();
    const { flow, hears, shows } = own;
    (flow.timetable as Map<number, Service>).set(4, LINE);
    const line = { service: 4, number: 2, leg: 0, at: 30 };
    const look = { vehicle: CAB, colour: [9, 8, 7] as const, dice: 0.3, trailer: null } as const;
    const all = [body(1), body(2, { line: { ...line, service: 5 } }), body(3, { line })];
    hears(101, { bodies: all });
    shows(101);
    expect(flow.bodies.map((b) => [b.id, b.number, b.vehicle])).toEqual([[3, 2, undefined]]);
    expect(flow.riding(4, 2)).toEqual({ leg: 0, at: 30 });
    const [bus] = flow.bodies;
    const paint = { ...look, colour: [9, 8, 7] as [number, number, number] };
    hears(102, {
      bodies: [body(1, { look: paint, line: { ...line, service: 5 } }), body(3, { line })],
    });
    shows(102);
    // Of a line that nobody here knows it is an ordinary car.
    expect(flow.bodies.map((b) => [b.id, b.number, b.vehicle?.name])).toEqual([
      [3, 2, undefined],
      [1, 0, "cab"],
    ]);
    expect(flow.bodies[0]).toBe(bus);
    const second = { ...line, number: 1 };
    hears(103, { bodies: [body(6, { line: second, look: paint }), body(3, { line })] });
    shows(103);
    expect(flow.bodies.map((b) => [b.id, b.number, b.vehicle?.name])).toEqual([
      [3, 2, undefined],
      [6, 1, "cab"],
    ]);
  });

  const look = { vehicle: CAB, colour: [9, 8, 7] as [number, number, number], dice: 0.3 };
  const cab = (id: number, more = {}) =>
    body(id, { look: { ...look, trailer: null }, ...near(12, 3), dir: 1, ...more });

  test("one that they took stays away until the town knows it too", () => {
    const own = open();
    const { flow, hears, shows } = own;
    const there = (now: number) => {
      shows(now);
      return flow.bodies.map((b) => b.id);
    };
    hears(101, { bodies: [cab(1), cab(2)] });
    expect(there(101)).toEqual([1, 2]);
    flow.take(must(flow.bodies[0]));
    expect(flow.bodies.map((b) => b.id)).toEqual([2]);
    // The town did not hear of it yet.
    hears(102, { bodies: [cab(1), cab(2)] });
    expect(there(102)).toEqual([2]);
    expect(flow.took.has(1)).toBe(true);
    hears(103, { bodies: [cab(2)] });
    expect(flow.took.size).toBe(0);
    // The picture is a bit behind the messages, and it does not come back for that long.
    expect(there(102.5)).toEqual([2]);
    // Later there can be another one with that number.
    hears(104, { bodies: [cab(1), cab(2)] });
    expect(there(104)).toEqual([2, 1]);
    // Also when there is no traffic left at all.
    flow.take(must(flow.bodies[0]));
    expect(flow.took.has(2)).toBe(true);
    hears(105, { bodies: [] });
    expect(flow.took.size).toBe(0);
    hears(106, { bodies: [cab(2)] });
    expect(there(106)).toEqual([2]);
  });

  test("what came loose there goes on from where it was in the picture", () => {
    const own = open();
    const { mirror, flow, hears, shows, numbered, knows } = own;
    const spot = near(12, 3);
    hears(101, { bodies: [cab(1), cab(2, near(30, 3))] });
    shows(101);
    const loose = (id: number, from: string, dx: number) =>
      car(id, { ...near(dx, 3), dir: 2, look: carLook({ was: hashText(from), aboard: 1 }) });
    hears(102, { bodies: [], cars: [loose(7, "b:1", 20), loose(9, "b:6", 40)] });
    const own7 = numbered(7);
    // It stands there, looks that way, and slides to where the town has it from the next picture on.
    expect([own7.x, own7.y, own7.dir]).toEqual([spot.x, spot.y, expect.closeTo(1, 6)]);
    expect(knows(own7).own).toBe(101);
    expect(flow.bodies.map((b) => b.id)).toEqual([2]);
    // Nobody here ever saw the other one.
    expect(numbered(9)).toMatchObject({ ...near(40, 3), dir: 2 });
    expect(knows(numbered(9)).own).toBe(Number.NEGATIVE_INFINITY);
    shows(101.5);
    expect(flow.bodies.map((b) => b.id)).toEqual([2]);
    expect(mirror.wasOf(own7)).toBe(hashText("b:1"));
  });

  test("one that was never in a picture has no spot to go on from", () => {
    const own = open();
    const { flow, hears, shows, numbered, knows } = own;
    hears(101, { bodies: [cab(1)] });
    hears(102, {
      ...{ bodies: [cab(1)] },
      cars: [car(7, { ...near(20, 3), dir: 2, look: carLook({ was: hashText("b:1") }) })],
    });
    expect(numbered(7)).toMatchObject({ ...near(20, 3), dir: 2 });
    expect(knows(numbered(7)).own).toBe(Number.NEGATIVE_INFINITY);
    shows(102);
    // And it does not drive there as well.
    expect(flow.bodies).toEqual([]);
  });

  test("the middle of the map is a spot as any other", () => {
    for (const spot of [
      { x: 0, y: 5 },
      { x: 5, y: 0 },
    ]) {
      const { hears, shows, numbered } = open();
      hears(101, { bodies: [cab(1, spot)] });
      shows(101);
      hears(102, { cars: [car(7, { look: carLook({ was: hashText("b:1") }) })] });
      expect(numbered(7)).toMatchObject(spot);
    }
  });
});

describe("people on the street", () => {
  test("somebody new is there when their looks are, and lets go of what they had", () => {
    const own = open();
    const { flow, hears, shows } = own;
    const kind = must(FOLK.find((k) => k.item !== "none")) as Kind;
    const looks = { look: folkLook(kind), hangs: true };
    hears(101, { walkers: [walker(3), walker(4, { look: looks })] });
    shows(101);
    const [w, ...more] = flow.people.walkers;
    expect(more).toEqual([]);
    expect(w).toMatchObject({ hangs: true, look: { item: kind.item } });
    // Without looks it is still the same one, and other looks only say what is not in their hands any more.
    hears(102, { walkers: [walker(4, near(9, 9))] });
    shows(102);
    expect(flow.people.walkers).toEqual([w]);
    expect(flow.people.walkers[0]).toBe(w);
    expect(w).toMatchObject(near(9, 9));
    const other = { ...looks.look, size: 1.3 };
    hears(103, { walkers: [walker(4, { look: { look: other, hangs: false } })] });
    expect(w).toMatchObject({ hangs: true, look: { item: kind.item, size: 1.05 } });
    hears(104, {
      walkers: [walker(4, { look: { look: { ...other, item: "none" }, hangs: true } })],
    });
    expect(w?.look.item).toBe("none");
  });
});

describe("beside somebody who drives", () => {
  const rides = (own: Own, c: Loose) => own.mirror.rideAlong(own.me, c);

  test("they stay as long as the town did not hear of it, and when it agrees", () => {
    const own = open({ cars });
    const c = own.numbered(7);
    rides(own, c);
    own.hears(101, { cars });
    expect(own.me.hero.rides).toBe(c);
    own.hears(102, { cars, along: 7, ack: 1 });
    expect(own.me.hero.rides).toBe(c);
    own.hears(103, { cars, along: 8, ack: 1 });
    expect(own.me.hero).toMatchObject({ rides: null, x: c.x + c.wide / 2 + 0.6, y: c.y });
    // The town knows that already.
    own.mirror.step();
    expect(words(own)).toEqual([]);
  });

  test("a car without a number is not the one that the town has them in, which is none", () => {
    const own = open();
    const mine = own.pulls();
    rides(own, mine);
    own.hears(101, { along: 0, ack: 1 });
    expect(own.me.hero.rides).toBeNull();
  });

  test("caught: they are in the back of that car, whatever they were doing", () => {
    const own = open({ cars });
    const cuffed = vi.spyOn(own.me, "cuffed");
    const law = { ...noLaw(), cuffs: true };
    own.mirror.pay(1);
    rides(own, own.numbered(8));
    own.hears(101, { cars, law, along: 7 });
    expect(own.me.hero.rides).toBe(own.numbered(7));
    own.hears(102, { cars, law, along: 7 });
    expect(cuffed.mock.calls).toEqual([[own.numbered(7)]]);
    // Not known here yet: then nothing changes.
    own.hears(103, { cars, law, along: 9 });
    expect(own.me.hero.rides).toBe(own.numbered(7));
    own.me.hero.rides = null;
    own.mirror.step();
    expect(words(own)).toEqual(["pay", "along", "off"]);
    // Who sat nowhere before gets out of that one too.
    const next = open({ cars });
    next.hears(101, { cars, law, along: 7 });
    next.me.hero.rides = null;
    next.mirror.step();
    expect(words(next)).toEqual(["off"]);
  });
});
