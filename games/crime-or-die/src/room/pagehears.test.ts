/**
 * What a page does with a message of the owner's device, and in which order: which car is theirs, who is at the wheel, what came loose out
 * of the traffic, and what it does not believe any more after a break in the connection or a night. What it holds of single features is in
 * `pagepieces.test.ts`, and what the owner's device says in `gathers.test.ts`.
 *
 * It gives a page a message and looks at what is there then, and not at who took it in. So it stays as it is when that code moves.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { FLEET } from "../drive/vehicles";
import { hashText } from "../map/num";
import { withQuays } from "../map/quays";
import { FOLK } from "../people/folk";
import type { Kind } from "../people/look";
import { badgeOf } from "../play/garage";
import { noLaw } from "../play/law";
import type { Loose } from "../play/loose";
import { Town } from "../play/town";
import type { Service } from "../traffic/body";
import { body, car, carLook, folkLook, HERE, near, pierCity, quiet, walker } from "./testnear";
import { Page } from "./testroom";
import { type Near, type NearCar, packNear } from "./wire";

const city = withQuays(pierCity(HERE.x + 20, HERE.y));

afterEach(() => {
  vi.restoreAllMocks();
});

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
const numberOf = (name: string) => FLEET.findIndex((v) => v.name === name);
const [LORRY, CAB, YACHT, CRATE] = ["goliard", "cab", "tax-haven", "steelbox1"].map(numberOf) as [
  ...[number, number, number, number],
];

/** The page of somebody out at sea at 100 seconds. From then on it hears exactly what a test says, without the rounding of the wire. */
function open(first: Partial<Near> = {}) {
  const page = new Page("ann", city);
  page.hears(100, 100, packNear(quiet(first)).text, "", []);
  const { mirror, me, flow } = page;
  const shows = (now: number) =>
    flow.advance(now, { x0: HERE.x, y0: HERE.y, x1: HERE.x, y1: HERE.y });
  shows(100);
  const hears = (t: number, more: Partial<Near> = {}) => mirror.hear(t, quiet(more));
  const says = () => mirror.controls([60, 40]);
  const numbered = (id: number) => must(mirror.numbered(id));
  const knows = (c: Loose) => must(mirror.cars.get(c));
  /** One that this page took loose itself, so the town has no number for it yet. */
  const pulls = (vehicle = LORRY, from = "") =>
    mirror.free(must(FLEET[vehicle]), [1, 2, 3], 0.5, HERE.x + 5, HERE.y, 0, from);
  /** They get in, as `World` does that. */
  const drives = (c: Loose) => {
    mirror.board(me, c);
    me.hero.car = c;
  };
  return { page, mirror, me, flow, shows, hears, says, numbered, knows, pulls, drives };
}
type Own = ReturnType<typeof open>;
/** Two cars, 7 and 8, with nobody in them. */
const cars = [7, 8].map((id) => car(id, { look: carLook({ was: id, aboard: 0, mates: 0 }) }));
/** What they said since, by its name. */
const words = ({ says }: Own) => says().r.map(([k]) => k);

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
  called(mirror.shells.pools, "splice", "fire");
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
    expect(mirror.shells.pools).toMatchObject([{ by: null, left: 3 }]);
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
    expect(own.mirror.shells.pools).toEqual([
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

describe("a loose car", () => {
  const first = (
    own: Own,
    more: Partial<NearCar> = {},
    looks: Parameters<typeof carLook>[0] = {},
  ) => own.hears(101, { cars: [car(7, { look: carLook({ was: 7, ...looks }), ...more })] });

  test("is made from its looks, with what the town says of it", () => {
    const own = open();
    own.hears(101, { cars: [car(7)] });
    expect(own.mirror.loose).toEqual([]);
    first(own, { ...near(3, 4), dir: 2, police: "on", driver: 2, along: 1, load: 3, mends: 9 });
    const c = own.numbered(7);
    expect(c).toMatchObject({ ...near(3, 4), dir: 2, colour: [11, 22, 33], dice: 0.2, load: 3 });
    expect(c).toMatchObject({ aboard: [], driven: true, mates: 3, mends: 9, trailer: null });
    expect(c.vehicle.name).toBe("goliard");
    expect(own.knows(c)).toMatchObject({ id: 7, was: 7, driver: 2, along: 1, police: "on" });
    expect(own.knows(c)).toMatchObject({ held: false, own: Number.NEGATIVE_INFINITY });
    expect(own.mirror.byId.get(7)).toBe(c);
    // Everybody got out, and it was painted.
    first(own, {}, { aboard: 0, mates: 1, colour: [4, 5, 6] });
    expect(own.numbered(7)).toBe(c);
    expect(c).toMatchObject({ driven: false, mates: 1, colour: [4, 5, 6] });
    expect(own.knows(c)).toMatchObject({ driver: null, along: 0, police: null });
    // Without its looks that stays as it was.
    own.hears(102, { cars: [car(7)] });
    expect(c).toMatchObject({ driven: false, mates: 1, colour: [4, 5, 6] });
    first(own, {}, { aboard: 1 });
    expect(c.driven).toBe(true);
  });

  test("of a kind that this page does not know is not there", () => {
    const own = open();
    first(own, {}, { vehicle: 9999 });
    expect(own.mirror.loose).toEqual([]);
  });

  test("of the team has its badge, and of all others nobody here knows whose it is", () => {
    const own = open();
    const was = (name: string) => hashText(name) >>> 0;
    own.hears(101, {
      cars: [badgeOf(1), "thing:1"].map((name, k) =>
        car(7 + k, { look: carLook({ was: was(name) }) }),
      ),
    });
    expect([own.numbered(7).from, own.numbered(8).from]).toEqual([badgeOf(1), ""]);
  });

  test("with another kind of car under that number is another one", () => {
    const own = open({ cars });
    const old = own.numbered(7);
    first(own, {}, { vehicle: CAB });
    expect(own.mirror.loose).not.toContain(old);
    expect(own.numbered(7).vehicle.name).toBe("cab");
    expect(own.mirror.loose).toHaveLength(2);
  });

  test("the one they drive stays theirs then, and waits for its new number", () => {
    const own = open({ cars });
    const old = own.numbered(7);
    own.drives(old);
    first(own, {}, { vehicle: CAB });
    expect(own.mirror.loose).toContain(old);
    expect(own.knows(old).id).toBe(0);
    expect(own.numbered(7).vehicle.name).toBe("cab");
    expect(own.me.hero.car).toBe(old);
    // The town has them in number 7, and that is not another car than theirs.
    const cab = [car(7, { look: carLook({ was: 7, vehicle: CAB }) })];
    const next = open({ cars });
    const mine = next.numbered(7);
    next.drives(mine);
    next.hears(101, { car: 7, cars: cab, ack: 1 });
    expect([next.me.hero.car, next.knows(mine).id]).toEqual([mine, 0]);
    next.hears(102, { car: 7, cars: [car(7)], ack: 1 });
    expect([next.me.hero.car, next.knows(mine).id]).toEqual([mine, 7]);
    expect(next.mirror.loose).toHaveLength(2);
  });

  test("that they took loose themselves is not there twice", () => {
    const own = open();
    const mine = own.pulls(LORRY, "thing:9");
    mine.aboard = [{} as never];
    const other = own.pulls(LORRY, "thing:8");
    first(own, near(40, 4), { was: hashText("thing:9") });
    expect(own.numbered(7)).toBe(mine);
    expect(own.knows(mine)).toMatchObject({ id: 7, was: hashText("thing:9") });
    // It moves on by itself for a moment, from where it is here.
    expect(mine).toMatchObject({ ...near(5, 0), aboard: [], driven: true });
    expect(own.knows(mine).own).toBeCloseTo(100.45, 6);
    expect(own.knows(other).id).toBe(0);
    expect(own.mirror.loose).toHaveLength(2);
    // Now that it has a number, another one that came from there is another car.
    own.hears(102, { cars: [car(8, { look: carLook({ was: hashText("thing:9") }) })] });
    expect(own.numbered(8)).not.toBe(mine);
    expect(own.mirror.loose).toHaveLength(3);
  });

  test("of two that were called the same, the last one that they took gets the number", () => {
    const own = open();
    const [before, last] = [own.pulls(LORRY, "thing:9"), own.pulls(LORRY, "thing:9")];
    first(own, near(40, 4), { was: hashText("thing:9") });
    expect(own.numbered(7)).toBe(last);
    expect([own.knows(before).id, own.knows(last).id]).toEqual([0, 7]);
    // The next one with that name is the other.
    own.hears(102, { cars: [car(8, { look: carLook({ was: hashText("thing:9") }) })] });
    expect(own.numbered(8)).toBe(before);
    expect(own.mirror.loose).toEqual([before, last]);
  });

  test("that came from nothing is none of those that they took", () => {
    const own = open();
    const mine = own.pulls(LORRY, "");
    first(own, {}, { was: 0 });
    expect(own.numbered(7)).not.toBe(mine);
    expect(own.mirror.loose).toHaveLength(2);
  });

  test("a boat that exploded before they came lies under water already", () => {
    const sunk = (vehicle: number, damage: number) => {
      const own = open();
      first(own, { damage }, { vehicle });
      return own.numbered(7).sunk;
    };
    expect(sunk(YACHT, 100)).toBe(0.15);
    expect([sunk(YACHT, 99), sunk(LORRY, 100)]).toEqual([undefined, undefined]);
  });

  test("its trailer: hangs there from the first moment, and goes when the town says so", () => {
    const own = open();
    const trailer = { ...near(-9, 1), dir: 0.5 };
    first(own, { dir: 2, trailer }, { trailer: "logs" });
    const c = own.numbered(7);
    expect(c.trailer).toMatchObject({ kind: "logs", dir: 0.5 });
    // Without its looks nobody knows what it would be.
    own.hears(102, { cars: [car(7)] });
    expect(c.trailer).toBeNull();
    own.hears(103, { cars: [car(7, { trailer })] });
    expect(c.trailer).toBeNull();
    first(own, { trailer }, { trailer: "logs" });
    expect(c.trailer).toMatchObject({ kind: "logs", dir: 0.5 });
    const same = c.trailer;
    first(own, { trailer: { ...trailer, dir: 0.9 } }, { trailer: "logs", dice: 0.9 });
    expect(c.trailer).toBe(same);
    expect(c.dice).toBe(0.2);
    // The town knows that there is one before it says where.
    const next = open();
    first(next, { dir: 2 }, { trailer: "box" });
    expect(next.numbered(7).trailer).toBeNull();
  });

  test("something else on its trailer: it looks the same way, and other dice", () => {
    const own = open();
    const trailer = { ...near(-9, 1), dir: 0.5 };
    first(own, { trailer }, { trailer: "low" });
    const c = own.numbered(7);
    must(c.trailer).dir = 0.7;
    first(own, { trailer }, { trailer: "box", dice: 0.6 });
    expect(c.trailer).toMatchObject({ kind: "box", dir: 0.7 });
    expect(c.dice).toBe(0.6);
  });

  test("a crate that falls on it is on it then, when it is close and still falls", () => {
    /** Whether a loose thing is still there after a lorry beside it got something on its trailer. */
    const stays = (vehicle: number, dx: number, falls: boolean) => {
      const own = open();
      const trailer = { ...near(-9, 1), dir: 0 };
      first(own, { trailer }, { trailer: "low" });
      const thing = own.pulls(vehicle);
      const at = must(own.numbered(7).trailer);
      Object.assign(thing, { x: at.x + dx, y: at.y });
      if (!falls) own.knows(thing).own = 100;
      first(own, { trailer }, { trailer: "box" });
      return own.mirror.loose.includes(thing);
    };
    expect([stays(CRATE, 3.9, true), stays(CRATE, 4.1, true)]).toEqual([false, true]);
    expect([stays(CRATE, 0, false), stays(CAB, 0, true)]).toEqual([true, true]);
  });

  test("how a boat is held, unless they did that themselves a moment ago", () => {
    const own = open();
    const says = (moor: "tie" | "anchor" | null) => {
      first(own, {}, { vehicle: YACHT, moor });
      return own.numbered(7).moor?.rope ?? null;
    };
    expect(says("tie")).toBe(0);
    // About where the boat is.
    const { x, y, moor } = own.numbered(7);
    expect(moor).toEqual({ x, y, rope: 0 });
    expect(says(null)).toBeNull();
    expect(says("anchor")).toBeGreaterThan(0);
    own.mirror.now = 50;
    own.mirror.moors(own.me, own.numbered(7), null);
    own.mirror.now = 51.9;
    expect(says("anchor")).toBeNull();
    own.mirror.now = 52.1;
    expect(says("anchor")).toBeGreaterThan(0);
  });

  test("an anchor lies where the boat was when they first heard of it, wherever that drifts to after", () => {
    const own = open();
    /** The town says it again, and by now the boat is somewhere else on this page. */
    const says = (moor: "anchor" | null, x: number, y: number) => {
      Object.assign(own.numbered(7), { x, y });
      first(own, {}, { vehicle: YACHT, moor });
      const { moor: now } = own.numbered(7);
      return now && { x: now.x, y: now.y };
    };
    first(own, {}, { vehicle: YACHT });
    const here = { x: 3010, y: 2005 };
    expect(says("anchor", 3010, 2005)).toEqual(here);
    expect(says("anchor", 3014, 2001)).toEqual(here);
    expect(says("anchor", 3018, 1999)).toEqual(here);
    // Once it was loose, the next one lies somewhere else.
    expect(says(null, 3018, 1999)).toBeNull();
    expect(says("anchor", 3018, 1999)).toEqual({ x: 3018, y: 1999 });
  });

  test("on a hook, but not what they just let go of", () => {
    const own = open({ cars });
    const held = (c = own.numbered(7)) => {
      own.hears(101, { cars: cars.map((o) => ({ ...o, held: true })) });
      return own.mirror.isHeld(c);
    };
    expect(held()).toBe(true);
    own.knows(own.numbered(7)).own = 100.01;
    expect(held()).toBe(false);
    own.knows(own.numbered(7)).own = 100;
    expect(held()).toBe(true);
  });

  test("how it is: the town knows best, but for the car that they drive", () => {
    const own = open({ cars });
    const [other, mine] = [own.numbered(8), own.numbered(7)];
    own.drives(mine);
    const says = (more: Partial<NearCar>) =>
      own.hears(101, { car: 7, cars: cars.map((c) => ({ ...c, ...more })) });
    for (const c of [other, mine]) Object.assign(c, { damage: 50, mends: 3, flat: false });
    says({ damage: 30, mends: 3 });
    expect([other.damage, mine.damage]).toEqual([30, 50]);
    says({ damage: 60, mends: 3 });
    expect([other.damage, mine.damage]).toEqual([60, 60]);
    // The wire has 255 steps for 100, so it can come out a bit lower.
    says({ damage: 99, mends: 3 });
    expect([other.damage, mine.damage]).toEqual([99, 99]);
    says({ damage: 99.6, mends: 3 });
    expect([other.damage, mine.damage]).toEqual([99.6, 100]);
    // Somebody hosed it down, or mended it.
    says({ damage: 10, mends: 4 });
    expect([other.damage, mine.damage, other.mends, mine.mends]).toEqual([10, 10, 4, 4]);
    // They mended it here, and the town does not know it yet.
    Object.assign(mine, { damage: 0, mends: 260 });
    says({ damage: 0, mends: 3, flat: true });
    expect([other.flat, mine.flat, other.mends, mine.mends]).toEqual([true, false, 3, 260]);
    says({ damage: 0, mends: 4, flat: true });
    expect([mine.flat, mine.mends]).toEqual([true, 260]);
    says({ mends: 4, load: 5 });
    expect([mine.flat, mine.load, other.load]).toEqual([false, 5, 5]);
  });

  test("what only who drives it does, they know themselves", () => {
    const own = open({ cars });
    const [other, mine] = [own.numbered(8), own.numbered(7)];
    own.drives(mine);
    const more = { braking: true, burst: true, locks: true, dim: true };
    const trailer = { ...near(-9, 1), dir: 0.5 };
    own.hears(101, {
      car: 7,
      cars: cars.map((c) => ({ ...c, ...more, trailer, look: carLook({ trailer: "box" }) })),
    });
    expect(other).toMatchObject(more);
    expect([mine.braking, mine.burst === true, mine.locks === true, mine.dim === true]).toEqual([
      ...[false, false, false, false],
    ]);
    expect([other.trailer?.kind, mine.trailer]).toEqual(["box", null]);
    // And each of them is its own.
    for (const word of ["braking", "burst", "locks", "dim"] as const) {
      own.hears(101, { car: 7, cars: cars.map((c) => ({ ...c, [word]: true })) });
      const { braking, burst, locks, dim } = other;
      const all = Object.entries({ braking, burst, locks, dim });
      expect(all.filter(([, on]) => on)).toEqual([[word, true]]);
    }
    own.hears(102, { car: 7, cars: cars.map((c) => ({ ...c, look: null })) });
    expect(other).toMatchObject({ braking: false, burst: false, locks: false, dim: false });
  });

  test.each([
    ["of another", 0],
    ["that they drive", 7],
  ])(
    "the fuse of a car %s: it burns for at most nine seconds, was over long ago, or does not burn",
    (_, mine) => {
      const own = open({ cars });
      const c = own.numbered(7);
      if (mine) own.drives(c);
      const fuse = (more: Partial<NearCar>) => {
        own.hears(101, { car: mine, cars: [car(7, more)] });
        return c.fuse;
      };
      expect(fuse({ fuse: true, damage: 90 })).toBe(9);
      c.fuse = 4;
      expect(fuse({ fuse: true, damage: 90 })).toBe(4);
      expect(fuse({ damage: 99.5 })).toBe(-2);
      expect(fuse({ damage: 99 })).toBe(Number.POSITIVE_INFINITY);
      expect(c.doused).toBe(false);
      fuse({ doused: true });
      expect(c.doused).toBe(true);
      // They drive it still.
      expect(own.me.hero.car).toBe(mine ? c : null);
    },
  );

  test("the water hears of it, with how it was here until now", () => {
    const own = open();
    const hears = vi.spyOn(own.mirror.depths, "hears").mockImplementation(() => {});
    first(own, { damage: 40 });
    first(own, { damage: 70 });
    const c = own.numbered(7);
    expect(hears.mock.calls).toEqual([
      [c, expect.objectContaining({ id: 7, damage: 40 }), null, 0.15],
      [c, expect.objectContaining({ id: 7, damage: 70 }), 40, 0.15],
    ]);
    // One that is in the water here goes down here, whatever the town says of its fire.
    Object.assign(c, { sunk: 0.3, fuse: 5, doused: true });
    first(own, { damage: 80, load: 4 });
    expect(c).toMatchObject({ sunk: 0.3, fuse: 5, doused: true, damage: 80, load: 4 });
    expect(hears).toHaveBeenCalledTimes(2);
  });
});

describe("whose car it is", () => {
  test("a new page sits in the car they were in, as soon as its looks are here", () => {
    const own = open({ car: 7, cars: [car(7)] });
    expect(own.me.hero.car).toBeNull();
    own.hears(101, { car: 7, cars });
    const c = own.numbered(7);
    expect(own.me.hero.car).toBe(c);
    expect(own.knows(c).own).toBe(Number.POSITIVE_INFINITY);
    expect(words(own)).toEqual([]);
    // They drive it at once: getting out now is news.
    own.me.hero.car = null;
    own.mirror.step();
    expect(words(own)).toEqual(["out"]);
    // And nobody puts them back in it.
    own.hears(102, { car: 7, cars, ack: 1 });
    expect([own.me.hero.car, words(own), own.says().n]).toEqual([null, ["out"], 2]);
  });

  test("or beside who drives it", () => {
    const own = open({ along: 7, cars: [car(7)] });
    own.hears(101, { along: 7, cars });
    expect(own.me.hero.rides).toBe(own.numbered(7));
    expect(words(own)).toEqual([]);
    own.me.hero.rides = null;
    own.mirror.step();
    expect(words(own)).toEqual(["off"]);
    own.hears(102, { along: 7, cars, ack: 1 });
    expect([own.me.hero.rides, words(own), own.says().n]).toEqual([null, ["off"], 2]);
  });

  test("not when the town had them in none in between, and not once they are in one", () => {
    const own = open({ car: 7, cars: [car(7)] });
    own.hears(101);
    own.hears(102, { car: 7, cars });
    expect(own.me.hero.car).toBeNull();
    // They got out, and the town did not hear it.
    expect(words(own)).toEqual(["out"]);
    own.hears(103, { car: 7, cars });
    expect(words(own)).toEqual(["out"]);
    own.hears(104, { car: 7, cars, ack: 1 });
    expect(words(own)).toEqual(["out"]);
    expect(own.says().n).toBe(2);
    const next = open({ car: 7, cars });
    next.me.hero.car = null;
    next.mirror.wheel = null;
    next.hears(101, { car: 7, cars });
    expect([next.me.hero.car, words(next)]).toEqual([null, ["out"]]);
  });

  test("beside somebody: the same", () => {
    const own = open({ along: 7, cars: [car(7)] });
    own.hears(101);
    own.hears(102, { along: 7, cars });
    own.hears(103, { along: 7, cars });
    expect([own.me.hero.rides, words(own)]).toEqual([null, ["off"]]);
    own.hears(104, { along: 7, cars, ack: 1 });
    expect([words(own), own.says().n]).toEqual([["off"], 2]);
    // Who drives does not sit beside anybody.
    const next = open({ cars });
    next.drives(next.numbered(8));
    next.hears(101, { car: 8, along: 7, cars, ack: 1 });
    expect([next.me.hero.rides, words(next)]).toEqual([null, []]);
  });

  test("while they are getting out of it nothing is sent twice", () => {
    const own = open({ cars });
    own.drives(own.numbered(7));
    own.hears(101, { car: 7, cars, ack: 1 });
    own.me.hero.car = null;
    own.hears(102, { car: 7, cars, ack: 1 });
    expect(words(own)).toEqual([]);
    own.mirror.step();
    own.hears(103, { car: 7, cars, ack: 1 });
    expect(words(own)).toEqual(["out"]);
  });

  test("a car that they took loose gets its number as soon as the town has them in it", () => {
    const own = open();
    const mine = own.pulls();
    own.drives(mine);
    const known = [car(9, { look: carLook({ was: 5 }) })];
    own.hears(101, { cars: known, car: 9 });
    // That is from before they got in.
    expect(own.knows(mine).id).toBe(0);
    const other = own.numbered(9);
    own.hears(102, { cars: known, car: 9, ack: 1 });
    expect(own.numbered(9)).toBe(mine);
    expect(own.mirror.loose).toEqual([mine]);
    expect(other).not.toBe(mine);
    expect([own.knows(mine).id, own.me.hero.car]).toEqual([9, mine]);
    // The same when nothing under that number was here yet.
    const next = open();
    const theirs = next.pulls();
    next.drives(theirs);
    next.hears(101, { car: 9, ack: 1 });
    expect(next.numbered(9)).toBe(theirs);
    expect(next.mirror.loose).toEqual([theirs]);
  });

  test("no car at all is not number 0 for the one that they took", () => {
    const own = open();
    const mine = own.pulls();
    own.drives(mine);
    const numbers = vi.spyOn(own.mirror.byId, "set");
    const f = own.knows(mine);
    own.hears(101, { car: 0, ack: 1 });
    // It goes in the same message, and its number with it. So look at what was written down meanwhile.
    expect(numbers.mock.calls).toEqual([]);
    expect(f.id).toBe(0);
    expect(own.mirror.numbered(0)).toBeNull();
    expect([own.me.hero.car, own.mirror.loose]).toEqual([null, []]);
  });

  test("the very first car of a town is as good as any other", () => {
    const one = [car(1, { look: carLook({ was: 1, aboard: 0 }) })];
    const own = open();
    const mine = own.pulls();
    own.drives(mine);
    for (const t of [101, 102]) own.hears(t, { car: 1, cars: [car(1)], ack: 1 });
    expect([own.me.hero.car, own.numbered(1)]).toEqual([mine, mine]);
    own.mirror.forget();
    expect(own.numbered(1)).toBe(mine);
    // It is another kind of car there now, and they are still in this one.
    const cab = [car(1, { look: carLook({ was: 1, vehicle: CAB }) })];
    own.hears(103, { car: 1, cars: cab, ack: 1 });
    expect([own.me.hero.car, own.knows(mine).id]).toEqual([mine, 0]);

    const next = open({ cars: one });
    next.mirror.rideAlong(next.me, next.numbered(1));
    next.hears(101, { along: 1, cars: one, ack: 1 });
    expect(next.me.hero.rides).toBe(next.numbered(1));

    const last = open({ cars: one });
    last.drives(last.numbered(1));
    last.hears(101, { cars: one, ack: 1 });
    expect(last.me.hero.car).toBeNull();
    expect(last.mirror.loose).toHaveLength(1);
  });

  test("somebody else was first: they stand beside it, and it goes where the town has it", () => {
    const own = open({ cars });
    const c = own.numbered(7);
    own.drives(c);
    // The town did not hear of it yet.
    own.hears(101, { cars });
    expect(own.me.hero.car).toBe(c);
    own.hears(102, { cars, ack: 1 });
    expect(own.me.hero).toMatchObject({ car: null, x: c.x + 1.5, y: c.y + 1.5 });
    expect(own.numbered(7)).toBe(c);
    expect(own.knows(c).own).toBe(100);
    // They did not get out of it themselves.
    own.mirror.step();
    expect(words(own)).toEqual([]);
  });

  test("the town has them in another one, or theirs is gone", () => {
    const own = open({ cars });
    const c = own.numbered(7);
    own.drives(c);
    own.hears(101, { cars, car: 7, ack: 1 });
    expect(own.me.hero.car).toBe(c);
    own.hears(102, { cars, car: 8, ack: 1 });
    expect(own.me.hero.car).toBeNull();
    const next = open({ cars });
    const gone = next.numbered(7);
    next.drives(gone);
    next.hears(101, { cars: cars.slice(1), ack: 1 });
    expect(next.me.hero.car).toBeNull();
    expect(next.mirror.loose).not.toContain(gone);
  });

  test("its looks are not here, so nobody knows its number yet", () => {
    const own = open();
    const mine = own.pulls();
    own.me.hero.car = mine;
    own.hears(101, { car: 0 });
    // The town has them in none.
    expect(own.me.hero.car).toBeNull();
    expect(own.mirror.loose).toEqual([]);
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

describe("a town that counted further than this page did", () => {
  const HIGH = 50;
  test("takes what waits here for old news, so that gets the numbers after those", () => {
    const own = open();
    own.mirror.pay(1);
    own.mirror.pay(2);
    own.hears(101, { ack: 2 });
    own.mirror.pay(3);
    expect(own.says()).toMatchObject({ n: 3, r: [["pay", 3]] });
    // All of it arrived: that is no such town.
    own.hears(102, { ack: 3 });
    expect(own.says()).toMatchObject({ n: 4, r: [] });
    own.mirror.pay(4);
    own.hears(103, { ack: 5 });
    expect(own.says()).toMatchObject({ n: 6, r: [["pay", 4]] });
    own.hears(104, { ack: 6 });
    expect(own.says()).toMatchObject({ n: 7, r: [] });
  });

  test("and so does the report with which they got in", () => {
    const own = open({ cars });
    own.drives(own.numbered(7));
    own.hears(101, { cars, ack: HIGH });
    expect(own.me.hero.car).toBe(own.numbered(7));
    expect(own.says()).toMatchObject({ n: HIGH + 1, r: [["in", "c:7"]] });
    own.hears(102, { cars, ack: HIGH + 1 });
    expect(own.me.hero.car).toBeNull();
  });

  test("the one with which they got out, or off, and the last one about money", () => {
    const own = open({ cars });
    own.hears(101, { cars, car: 7 });
    expect(words(own)).toEqual(["out"]);
    own.hears(102, { cars, car: 7, ack: HIGH });
    expect(words(own)).toEqual(["out"]);
    own.hears(103, { cars, car: 7, ack: HIGH + 1 });
    expect([words(own), own.says().n]).toEqual([["out"], HIGH + 2]);

    const next = open({ cars });
    next.mirror.rideAlong(next.me, next.numbered(7));
    next.hears(101, { cars, ack: HIGH });
    expect(next.me.hero.rides).toBe(next.numbered(7));
    next.hears(102, { cars, ack: HIGH + 1 });
    expect(next.me.hero.rides).toBeNull();

    const last = open();
    last.me.score = 100;
    last.mirror.pay(1);
    last.hears(101, { ack: HIGH, money: 7 });
    expect(last.me.score).toBe(100);
    last.hears(102, { ack: HIGH + 1, money: 7 });
    expect(last.me.score).toBe(7);
  });
});

describe("after a break in the connection", () => {
  test("how they were counts for a new page, and not for one that was away", () => {
    const own = open({ health: 40, armour: 30, jails: 2, helped: 3 });
    const { me } = own;
    expect([Math.round(me.vitals.health), Math.round(me.vitals.armour)]).toEqual([40, 30]);
    const back = vi.spyOn(me, "comeBack");
    const [jailed, getUp] = [vi.spyOn(me, "jailed"), vi.spyOn(me, "getUp")];
    own.mirror.forget();
    own.hears(101, { health: 90, armour: 90, jails: 4, helped: 5 });
    for (const spy of [back, jailed, getUp]) expect(spy).not.toHaveBeenCalled();
    own.hears(102, { jails: 4, helped: 6 });
    for (const t of [103, 104]) own.hears(t, { jails: 5, helped: 6 });
    expect([jailed.mock.calls.length, getUp.mock.calls.length]).toEqual([1, 1]);
  });

  test("as long as nothing came in, what waits here stays here", () => {
    const own = open();
    own.mirror.pay(1);
    own.mirror.forget();
    expect(own.says().r).toEqual([]);
    own.hears(101);
    expect(own.says()).toMatchObject({ n: 1, r: [["pay", 1]] });
  });

  /** Three reports, of which the town knew two. Then it is away, and comes back with this number. */
  function away(ack: number) {
    const own = open();
    own.mirror.pay(1);
    own.mirror.pay(2);
    own.hears(101, { ack: 2, money: 50 });
    own.mirror.pay(3);
    own.mirror.forget();
    own.me.score = 40;
    own.hears(102, { ack, money: 60 });
    return own;
  }
  test("the same town: what waited goes there after all", () => {
    const own = away(2);
    expect(own.says()).toMatchObject({ n: 3, r: [["pay", 3]] });
    expect(own.me.score).toBe(40);
  });
  test("one that began again from a save: what waited was about a town that is gone", () => {
    for (const ack of [0, 1]) {
      const own = away(ack);
      expect(own.says()).toMatchObject({ n: ack + 1, r: [] });
      expect(own.me.score).toBe(60);
    }
  });

  /** They did this as the third thing, and then the town begins again from a save before that. */
  function again(does: (own: Own) => void, message: Partial<Near>) {
    const own = open({ cars });
    own.mirror.pay(1);
    own.mirror.pay(2);
    own.hears(101, { ack: 2, cars });
    does(own);
    own.mirror.forget();
    own.hears(102, { ack: 0, cars, ...message });
    return own;
  }
  test("it does not know that they got in, got out or sit beside somebody", () => {
    const drove = again((own) => own.drives(own.numbered(7)), {});
    expect(drove.me.hero.car).toBeNull();
    // In the save they drove that same one.
    const same = again((own) => own.drives(own.numbered(7)), { car: 7 });
    expect([same.me.hero.car, words(same)]).toEqual([same.numbered(7), []]);
    const got = again(
      (own) => {
        own.drives(own.numbered(7));
        own.me.hero.car = null;
        own.mirror.step();
      },
      { car: 7 },
    );
    // It has them in there, so it hears again that they got out.
    expect([words(got), got.says().n]).toEqual([["out"], 1]);
    const rode = again((own) => own.mirror.rideAlong(own.me, own.numbered(7)), {});
    expect(rode.me.hero.rides).toBeNull();
  });

  test("a car that it never heard of has no number to ask for", () => {
    let mine: Loose | null = null;
    const own = again(
      (o) => {
        mine = o.pulls();
        o.drives(mine);
      },
      // In the save they drove another one.
      { car: 8 },
    );
    expect(own.me.hero.car).toBeNull();
    expect(own.mirror.loose).not.toContain(mine);
    expect(own.mirror.loose).toHaveLength(2);
    expect(own.me.hero.x).toBeCloseTo(HERE.x + 6.5, 6);
  });

  test("everything that is loose is made again, but for what is theirs", () => {
    const all = [7, 8, 9, 10].map((id) => car(id, { look: carLook({ was: id, aboard: 0 }) }));
    const own = open({ cars: all });
    const { hero, machines } = own.me;
    const [drives, rides, holds, other] = all.map((c) => own.numbered(c.id)) as Loose[];
    Object.assign(hero, { car: drives, rides });
    machines.holds = must(holds);
    const mine = own.pulls();
    own.shows(100.2);
    own.mirror.forget();
    expect(own.mirror.loose).toEqual([drives, rides, holds]);
    expect(own.mirror.loose).not.toContain(other);
    expect(own.mirror.loose).not.toContain(mine);
    // Under the numbers that they had. Who sits beside a driver does not move that car by themselves.
    expect([...own.mirror.byId]).toEqual([
      [7, drives],
      [8, rides],
      [9, holds],
    ]);
    const until = [drives, rides, holds].map((c) => own.knows(must(c)).own);
    const [ever, never] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    expect(until).toEqual([ever, never, ever]);
  });

  test("one without a number has none after it either", () => {
    const own = open();
    const mine = own.pulls();
    own.me.hero.car = mine;
    own.mirror.forget();
    expect(own.mirror.byId.size).toBe(0);
    expect(own.knows(mine).id).toBe(0);
  });

  test("nobody is in the picture until there is news, and what came before does not count", () => {
    const looks = { look: folkLook(FOLK[0] as Kind), hangs: false };
    const look = { vehicle: CAB, colour: [9, 8, 7] as [number, number, number], dice: 0.3 };
    const all = {
      bodies: [body(1, { look: { ...look, trailer: null } })],
      walkers: [walker(3, { look: looks })],
    };
    const own = open(all);
    const there = () => [own.flow.bodies.length, own.flow.people.walkers.length];
    expect(there()).toEqual([1, 1]);
    own.mirror.forget();
    own.shows(100);
    expect(there()).toEqual([0, 0]);
    // Of an earlier moment than what was heard before: a town goes on from a save.
    own.hears(50, all);
    own.shows(50);
    expect(there()).toEqual([1, 1]);
    own.shows(60);
    expect(there()).toEqual([1, 1]);
  });
});

test("the first picture after a break moves nothing by itself: nobody knows how long that took", () => {
  const own = open();
  const air = {
    ...{ ...near(0, 0), h: 9, dir: 1, lx: 0, ly: 0, sees: false, whole: 1, falls: false },
    ...{ army: false, gun: "off" as const, gx: 0, gy: 0 },
  };
  own.hears(100.1, { air });
  own.shows(100.1);
  own.hears(100.2, { air: { ...air, ...near(10, 0) } });
  own.mirror.forget();
  own.shows(101);
  expect(own.mirror.systems.helicopters.flying).toMatchObject(near(0, 0));
  own.shows(101.05);
  expect(own.mirror.systems.helicopters.flying?.x).toBeGreaterThan(HERE.x + 3);
});

test("only the last eight messages say that something is gone", () => {
  const own = open();
  own.hears(101, { cars });
  for (let t = 102; t <= 110; t++) own.hears(t);
  // The picture is so far behind that nobody knows any more what was there then.
  own.shows(102.5);
  expect(own.mirror.loose).toHaveLength(2);
  own.shows(103.5);
  expect(own.mirror.loose).toEqual([]);
});

describe("after a night", () => {
  test("nothing of yesterday is left, and what was gone is back", () => {
    const own = open({ cars });
    const { mirror, me } = own;
    const [clean, overnight, forgets, back] = [
      vi.spyOn(mirror.mess, "clean"),
      vi.spyOn(mirror.systems.dealers, "overnight"),
      vi.spyOn(mirror.systems.callers, "forgets"),
      vi.spyOn(mirror.stands, "bringBack"),
    ];
    mirror.names.set("thing:1", { x: 1, y: 2, epoch: 0 }).set("thing:2", { x: 3, y: 4, epoch: -1 });
    mirror.systems.fire.all.push({} as never);
    mirror.effects.push({ kind: "glass", ...HERE, since: 0, size: 1 });
    mirror.shells.all.push({} as never);
    mirror.shells.pools.push({} as never);
    mirror.pay(1);
    mirror.pay(2);
    mirror.dawn();
    expect(mirror.loose).toEqual([]);
    expect([
      mirror.systems.fire.all,
      mirror.effects,
      mirror.shells.all,
      mirror.shells.pools,
    ]).toEqual([...[[], [], [], []]]);
    for (const spy of [clean, overnight, forgets]) expect(spy).toHaveBeenCalledTimes(1);
    expect(back.mock.calls).toEqual([
      ["thing:1", 1, 2],
      ["thing:2", 3, 4],
    ]);
    expect(mirror.names.size).toBe(0);
    // What was not told yet was about yesterday, and the numbers go on.
    own.hears(101, { ack: 0 });
    expect(own.says()).toMatchObject({ n: 1, r: [] });
    expect(me.hero.car).toBeNull();
  });

  test("the numbers of their reports go on, so nothing they do next is old news", () => {
    const own = open();
    for (const price of [1, 2, 3]) own.mirror.pay(price);
    own.mirror.dawn();
    expect(own.says()).toMatchObject({ n: 4, r: [] });
    own.hears(101, { ack: 3 });
    own.mirror.pay(4);
    expect(own.says()).toMatchObject({ n: 4, r: [["pay", 4]] });
  });

  test("the car they drove, and the one they sat in, are not something that they got out of", () => {
    const own = open({ cars });
    own.drives(own.numbered(7));
    own.me.hero.rides = own.numbered(8);
    own.mirror.step();
    Object.assign(own.me.hero, { car: null, rides: null });
    own.mirror.dawn();
    own.mirror.step();
    // The town goes on counting after a night. One that began again would make them forget what waits here, and hide it.
    own.hears(101, { ack: 1 });
    expect(own.says()).toMatchObject({ n: 2, r: [] });
  });
});
