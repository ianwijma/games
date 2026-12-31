/**
 * Piers that break and float away, on the town alone: what goes along with a piece, what stays, what lies on a part that floats, and which
 * pieces a boat goes through. The sea is made by hand: see `testsea.ts`. How a pier is cut and what hangs on what is in
 * `traffic/planks.test.ts`, and how one floats in `play/rafts.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { LEE } from "../../drive/drift";
import type { Cart } from "../../shops/carts";
import type { Plank } from "../../traffic/planks";
import type { Rounder } from "../../traffic/rounds";
import { boxOfRound } from "../afloat";
import type { Guest } from "../guest";
import type { Loose } from "../loose";
import { MOST_RAFTS, type Raft } from "../rafts";
import { at, DIR, deck, guest, inner, type Sea, start } from "./testsea";

vi.setConfig({ testTimeout: 60_000 });
const near6 = (n: number) => expect.closeTo(n, 6);
/** Somebody else, who had to do with a boat before. */
const OTHER = guest();

/** All that a piece does to the town, in one list. What it takes is really gone. */
function breaking(sea = start()) {
  const { town, stands, flow, rafts, listens } = sea;
  const take = stands.take.bind(stands);
  const launch = rafts.launch.bind(rafts);
  const drop = rafts.drop.bind(rafts);
  for (const name of ["rubble", "show", "flash", "unpark", "slips"]) listens(town, name);
  listens(stands, "take", take as never);
  listens(rafts, "launch", launch as never);
  listens(rafts, "drop", drop as never);
  listens(flow.people, "leave", ((w: never) => {
    const { walkers } = flow.people;
    walkers.splice(walkers.indexOf(w), 1);
  }) as never);
  return sea;
}
const boards = (p: { x: number; y: number }, vx: number, vy: number) => ({
  ...{ kind: "shatter", x: p.x, y: p.y, h: 0, vx, vy, made: "boards" },
});
const takes = (o: { key: string; x: number; y: number }) => ["take", o.key, o.x, o.y];

// --- What never breaks ---

test("a hatch and the foot of who buys boats hold the piece they are on, up to 1.4 metres beside it", () => {
  const sea = start();
  const { town, piece } = sea;
  const doors = vi.spyOn(town, "waterDoors", "get").mockReturnValue([]);
  const pads = vi.spyOn(town.dealers, "all", "get").mockReturnValue([]);
  // From 9 to 12 metres out, and 3 metres wide.
  const p = piece(4);
  const holds = (hatches: object[], buyers: object[]) => {
    Object.assign(town, { sturdy: null });
    doors.mockReturnValue(hatches as never);
    pads.mockReturnValue(buyers as never);
    return town.isSturdy(p);
  };
  const tries = (a: number, b: number) => {
    const by = holds([at(a, b)], []);
    expect(holds([], [{ what: "dock", foot: at(a, b) }])).toBe(by);
    // It is not only the first one that counts.
    expect(holds([at(90), at(a, b)], [])).toBe(by);
    return by;
  };
  expect([tries(10.5, 1.5), tries(13.39, 1.5), tries(7.61, 1.5)]).toEqual([true, true, true]);
  expect([tries(10.5, 4.39), tries(10.5, -1.39)]).toEqual([true, true]);
  expect([tries(13.41, 1.5), tries(7.59, 1.5)]).toEqual([false, false]);
  expect([tries(10.5, 4.41), tries(10.5, -1.41)]).toEqual([false, false]);
  expect(holds([], [])).toBe(false);
  // Who buys cars has nothing to do with it, and one that has no foot does not end the list.
  const foot = at(10.5, 1.5);
  expect(holds([], [{ what: "press", foot }])).toBe(false);
  expect(holds([], [{ what: "dock" }])).toBe(false);
  expect(holds([], [{ what: "press" }, { what: "dock" }, { what: "dock", foot }])).toBe(true);
});

test("which those are is looked up once", () => {
  const { town, piece } = start();
  const doors = vi.spyOn(town, "waterDoors", "get").mockReturnValue([at(10.5, 1.5)] as never);
  const pads = vi.spyOn(town.dealers, "all", "get").mockReturnValue([]);
  expect([4, 7, 4].map((n) => town.isSturdy(piece(n)))).toEqual([true, false, true]);
  expect([doors.mock.calls.length, pads.mock.calls.length]).toEqual([1, 1]);
});

// --- One piece ---

test("a piece breaks with what stands on it, and whoever walks there falls in the water", () => {
  for (const by of [guest(), null]) {
    const sea = breaking();
    const { town, stands, piece, lays, walks, log, listens, kerbsNear } = sea;
    listens(town, "hangsLoose");
    const p = piece(4);
    const gone = lays(10, 1);
    stands.taken.add(gone.key);
    lays(10, 1.2, { what: "car" });
    lays(12.01, 1.5);
    lays(10, 3.01);
    const [bench, tree] = [lays(11.99, 2.99, { pole: true }), lays(9.01, 0.01, { what: "tree" })];
    // On a bridge over it, in a tunnel below it, and beside it.
    walks(10, 1, { low: 1.01 });
    walks(10, 1, { low: -1.01 });
    walks(12.01, 1);
    const [one, two] = [walks(10, 1, { low: 1 }), walks(11, 2, { low: -1 })];
    town.splinter(p, 3, 4, by);
    expect(log).toEqual([
      ["rubble", by, "pier", 8, p.x, p.y],
      takes(p),
      ["show", boards(p, 3, 4)],
      ["flash", "plunge", p.x, p.y],
      ...[bench, tree].map(takes),
      ...[one, two].flatMap((w) => [
        ["leave", w],
        ["flash", "plunge", w.x, w.y, 2 + w.look.dice],
      ]),
      ["hangsLoose", p],
    ]);
    expect(kerbsNear.mock.calls).toEqual([[p.x, p.y]]);
  }
});

test("one that floats breaks where it is by now, and only the raft hears of it", () => {
  for (const by of [guest(), null]) {
    const { town, piece, floats, lays, walks, log, listens } = breaking();
    const raft = floats(5, 10);
    raft.place({ ...at(60, 20), dir: 1.1 });
    const p = piece(6);
    lays(16.5, 1.5);
    walks(16.5, 1.5);
    listens(town, "comesOff");
    listens(town, "hangsLoose");
    log.length = 0;
    town.splinter(p, 3, 4, by);
    const [x, y] = raft.toMap(p.x, p.y);
    expect(Math.hypot(x - p.x, y - p.y)).toBeGreaterThan(20);
    expect(log).toEqual([
      ["rubble", by, "pier", 8, x, y],
      ["show", boards({ x, y }, 3, 4)],
      ["flash", "plunge", x, y],
      ["comesOff", p.key],
    ]);
  }
});

test("one that is gone already does nothing more", () => {
  const { town, stands, piece, walks, log } = breaking();
  walks(10, 1);
  stands.taken.add(piece(4).key);
  town.splinter(piece(4), 3, 4, null);
  expect(log).toEqual([]);
});

test("a piece that breaks off a raft is the business of the rafts", () => {
  const { town, rafts, log, listens } = start();
  listens(rafts, "loses");
  town.comesOff("pier:j:6:0");
  expect(log).toEqual([["loses", "pier:j:6:0"]]);
});

// --- What nothing holds any more ---

test("a part floats away whole, unless one of its pieces has to stay. The next part goes all the same", () => {
  const { town, planks, piece, log } = breaking();
  const [stays, goes, last] = [[1, 2, 3], [5, 6], [8]].map((all) => all.map(piece));
  const loosened = vi.spyOn(planks, "loosenedBy").mockReturnValue([stays, goes, last] as never);
  const sturdy = vi.spyOn(town, "isSturdy").mockImplementation((p) => p === piece(3));
  town.hangsLoose(piece(4));
  expect(loosened.mock.calls).toEqual([[piece(4)]]);
  expect(log.filter(([name]) => name === "launch")).toEqual([
    ["launch", goes],
    ["launch", last],
  ]);
  expect(sturdy.mock.calls.map(([p]) => p)).toEqual([1, 2, 3, 5, 6, 8].map(piece));
});

/** Breaks the fifth piece, so what lies behind it comes loose: from 15 metres out to 30. */
function loosens(sea: Sea) {
  const { town, planks, piece } = sea;
  vi.spyOn(town, "isSturdy").mockReturnValue(false);
  planks.tell(piece(5).key, true);
  sea.stands.taken.add(piece(5).key);
  town.hangsLoose(piece(5));
  return [6, 7, 8, 9, 10].map(piece);
}

test("first it floats, then what stands on it falls over and who walks there jumps off", () => {
  const sea = breaking();
  const { stands, lays, walks, log, kerbsNear } = sea;
  const gone = lays(16, 1);
  stands.taken.add(gone.key);
  lays(16, 1, { what: "car", key: "car" });
  lays(14, 1.5);
  lays(20, 3.01, { pole: true });
  // On the first piece and on the last one. Only a lamp is seen when it falls.
  const [bench, lamp] = [lays(29, 1), lays(16, 2, { pole: true, h: 0.3 })];
  walks(20, 1, { low: 1.01 });
  walks(20, 1, { low: -1.01 });
  walks(20, 1, { state: "lie" });
  walks(14, 1);
  const [one, two] = [walks(29, 1, { low: 1 }), walks(16, 2, { low: -1 })];
  const part = loosens(sea);
  expect(log).toEqual([
    ["launch", part],
    ...part.map(takes),
    takes(lamp),
    ["show", { kind: "topple", x: lamp.x, y: lamp.y, h: 0.3, vx: 1, vy: 1 }],
    takes(bench),
    ...[one, two].flatMap((w) => [
      ["leave", w],
      ["flash", "plunge", w.x, w.y, 2 + w.look.dice],
    ]),
  ]);
  expect(kerbsNear.mock.calls).toEqual(part.map((p) => [p.x, p.y]));
});

/** Two piers beside each other, with room for one boat in between. */
const TWO = [
  ["j", deck(-3, 0, 30, 3)],
  ["k", deck(-3, 6.4, 30, 9.4)],
] as const;

test("the boats that were tied to it come loose, and those that something else still holds do not", () => {
  const sea = breaking(start(TWO));
  const { stands, berths, boat, log } = sea;
  const tied = { x: 0, y: 0, rope: 0 };
  // Between the two piers, at the part that stays, and out at sea. And one that somebody took.
  for (const [a, b] of [
    [24, 4.7],
    [5, -1.7],
    [26, -9],
  ] as const) {
    berths(a, b);
    boat(a, b, { moor: tied });
  }
  stands.taken.add(berths(19, -1.7).key);
  const lies = [berths(26, -1.7), berths(20, -1.7)];
  // At anchor, or not held at all.
  boat(26, -1.7, { moor: { ...tied, rope: 5 } });
  boat(26, -1.7, { moor: null });
  boat(26, -1.7);
  const own = [boat(26, -1.7, { moor: tied }), boat(20, -1.7, { moor: tied })];
  // Somebody sits at the wheel of the first one. That holds it no better.
  vi.spyOn(sea.town, "driverOf").mockImplementation((c) => (c === own[0] ? OTHER : null));
  loosens(sea);
  expect(log.filter(([name]) => name === "unpark" || name === "slips")).toEqual([
    ...lies.map((k) => ["unpark", k]),
    ...own.map((c) => ["slips", c]),
  ]);
});

test("only the boats up to 60 metres from it are looked at", () => {
  const sea = breaking();
  const { rafts, berths, boat, log } = sea;
  const tied = { x: 0, y: 0, rope: 0 };
  const [far, close] = [berths(26, -1.7), berths(20, -1.7)];
  const own = [boat(26, -1.7, { moor: tied }), boat(20, -1.7, { moor: tied })];
  const near = vi.spyOn(rafts, "near").mockImplementation((x) => x === close.x);
  loosens(sea);
  expect(near.mock.calls).toEqual([far, close, ...own].map(({ x, y }) => [x, y, 60]));
  expect(log.slice(-2)).toEqual([
    ["unpark", close],
    ["slips", own[1]],
  ]);
});

test("with too many of them the smallest ones fall apart, the first of two that are as small", () => {
  const tries = (others: number[]) => {
    const sea = breaking();
    const { rafts, log } = sea;
    const old = others.map((size, k) => {
      return { planks: { size }, ...at(500 + k, k), far: 1 } as unknown as Raft;
    });
    rafts.all.push(...old);
    loosens(sea);
    const said = log.slice(log.findIndex(([name]) => name === "launch"));
    const [seen, dropped] = ["show", "drop"].map((n) => said.filter(([name]) => name === n));
    const gone = dropped?.map(([, raft]) => raft as Raft) ?? [];
    expect(seen).toEqual(gone.map((raft) => ["show", boards(raft, 0, 0)]));
    // The others stay as they were, and in that order.
    const left = rafts.all.filter((raft) => old.includes(raft));
    expect(left).toEqual(old.filter((raft) => !gone.includes(raft)));
    expect(rafts.all.length).toBe(Math.min(MOST_RAFTS, others.length + 1));
    return gone.map((raft) => (old.includes(raft) ? old.indexOf(raft) : "new"));
  };
  // The new one has five pieces.
  const many = Array.from({ length: MOST_RAFTS - 1 }, (_, k) => 20 + (k % 3));
  expect(tries(many)).toEqual([]);
  expect(tries([...many, 30])).toEqual(["new"]);
  expect(tries([9, ...many.slice(1), 4])).toEqual([MOST_RAFTS - 1]);
  expect(tries([9, 4, 4, ...many])).toEqual([1, 2, "new"]);
});

// --- What floats ---

test("somebody can stand on a ship and on a part of a pier, for as long as those are there", () => {
  const { town, rafts, floats } = start();
  const ship = {} as never;
  vi.spyOn(town.ships, "decks", "get").mockReturnValue([{} as never, ship]);
  const [first, raft] = [floats(1, 2), floats(5, 10)];
  expect([ship, first, raft].map((on) => town.isAfloat(on))).toEqual([true, true, true]);
  rafts.drop(raft);
  expect([town.isAfloat(raft), town.isAfloat({} as never)]).toEqual([false, false]);
});

test("a boat that slips is nobody's any more, and all others stay tied up", () => {
  const { town, boat } = start();
  const tied = { x: 1, y: 2, rope: 0 };
  const [own, next] = [boat(5, 5, { moor: tied }), boat(9, 9, { moor: tied })];
  const [a, b, c] = [guest(), guest(), guest()];
  for (const [who, car] of [
    [a, own],
    [b, next],
    [c, own],
  ] as const) {
    town.moored.set(who, car);
  }
  town.slips(own);
  expect([...town.moored]).toEqual([[b, next]]);
  expect([own.moor, next.moor]).toEqual([null, tied]);
  // One that is on nobody's list, because whoever tied it up has another one by now.
  const first = boat(12, 12, { moor: tied });
  town.slips(first);
  expect([first.moor, [...town.moored]]).toEqual([null, [[b, next]]]);
});

/** One that only says who lies on it, and what it is asked to carry. `lies`: which spots are on it. */
function fakeRaft(a: number, b: number, lies: (x: number, y: number) => boolean = () => false) {
  const carry = vi.fn();
  const on = (x: number, y: number) => (lies(x, y) ? {} : null);
  return { ...at(a, b), dir: 0.3, far: 9, carry, at: on } as unknown as Raft & {
    carry: typeof carry;
  };
}
/** The step of the rafts itself: each goes a metre. */
function stepping(sea: Sea) {
  const { rafts } = sea;
  return vi.spyOn(rafts, "step").mockImplementation(() => {
    for (const r of rafts.all) [r.x, r.y, r.dir] = [r.x + 1, r.y + 2, r.dir + 0.1];
  });
}

test("each takes along what lies on it, from where it was before the step", () => {
  const sea = start();
  const { town, rafts, walks, boat } = sea;
  const step = stepping(sea);
  const own = (n: number) => (x: number, _y: number) => Math.abs(x - at(n).x) < 0.01;
  const [one, two] = [fakeRaft(40, 0, own(41)), fakeRaft(80, 0, own(81))];
  // Once it moved, it is no longer below what lay on it.
  for (const raft of [one, two]) {
    const lies = raft.at;
    Object.assign(raft, { at: (x: number, y: number) => (raft.dir === 0.3 ? lies(x, y) : null) });
  }
  rafts.all.push(one, two);
  const was = [one, two].map(({ x, y, dir }) => ({ x, y, dir }));
  const w = walks(41, 0);
  const car = boat(81, 0, { h: 0 }, "merrow");
  town.goesAdrift();
  expect(one.carry.mock.calls).toEqual([[was[0], [w]]]);
  expect(two.carry.mock.calls).toEqual([[was[1], [car]]]);
  expect(step).toHaveBeenCalledTimes(1);
  // One that is gone since is not carried on.
  rafts.all.shift();
  town.goesAdrift();
  expect([one.carry.mock.calls.length, two.carry.mock.calls.length]).toEqual([1, 2]);
});

test("what lies on two at once goes along with both", () => {
  const sea = start();
  const { town, rafts, walks } = sea;
  stepping(sea);
  const both = [fakeRaft(40, 0, () => true), fakeRaft(42, 0, () => true)];
  rafts.all.push(...both);
  const w = walks(41, 0);
  town.goesAdrift();
  expect(both.map((raft) => raft.carry.mock.calls[0]?.[1])).toEqual([[w], [w]]);
});

test("without one there is no step at all, and with one there is", () => {
  const sea = start();
  const { town, rafts, berths, listens, log } = sea;
  const step = stepping(sea);
  listens(town, "unpark");
  berths(40, 0);
  town.goesAdrift();
  expect([step.mock.calls, log]).toEqual([[], []]);
  rafts.all.push(fakeRaft(40, 0));
  town.goesAdrift();
  expect(step).toHaveBeenCalledTimes(1);
});

test("it feels the wind behind houses, and gives way to boats that somebody steers or that go their round", () => {
  const sea = start();
  const { town, rafts, boat, roundsAt, ground, flow } = sea;
  const step = stepping(sea);
  const windAt = vi.spyOn(sea.sea, "windAt").mockReturnValue([4, 5]);
  const [one, two] = [fakeRaft(40, 0), fakeRaft(80, 0)];
  rafts.all.push(one, two);
  const areas = [one, two].map(({ x, y }) => [flow.time, x - 29, y - 29, x + 29, y + 29]);
  const sailing = { ...at(50), dx: 0.6, dy: 0.8, v: 3, boat: "tug" } as unknown as Rounder;
  const ploughing = { ...sailing, boat: null } as Rounder;
  roundsAt.mockReturnValueOnce([]).mockReturnValueOnce([ploughing, sailing]);
  boat(45, 0);
  const [car, own, next] = [boat(46, 0, {}, "merrow"), boat(47, 0), boat(48, 0)];
  const steered = [car, own, next];
  vi.spyOn(town, "driverOf").mockImplementation((c) => (steered.includes(c) ? OTHER : null));
  town.goesAdrift();
  const [wet, wind, boats] = step.mock.calls[0] ?? [];
  expect(wet).toBe(ground.wet);
  expect(wind?.(3, 7)).toEqual([4, 5]);
  expect(windAt.mock.calls).toEqual([[3, 7, LEE]]);
  expect(boats).toEqual([own, next, boxOfRound(sailing)]);
  expect(boats?.[0]).toBe(own);
  expect(roundsAt.mock.calls).toEqual(areas);
});

test("about once a second a boat at a pier that one floats against comes loose too", () => {
  const tries = (now: number) => {
    const sea = start();
    const { town, rafts, stands, berths, listens, log } = sea;
    stepping(sea);
    listens(town, "unpark");
    rafts.all.push(
      fakeRaft(300, 0),
      fakeRaft(40, 0, () => true),
    );
    // One that is gone, one that nothing touches, and two that it lies against.
    stands.taken.add(berths(40, 1).key);
    berths(40, 40);
    const all = [berths(40, 2), berths(41, 2)];
    town.now = now;
    town.goesAdrift();
    expect(log).toEqual(log.length > 0 ? all.map((k) => ["unpark", k]) : []);
    return log.length > 0;
  };
  expect([50, 50.016, 50.017, 50.5, 50.99, 51.001].map(tries)).toEqual([
    ...[true, true, false, false, false, true],
  ]);
});

test("for that only boats up to 40 metres from one are looked at", () => {
  const sea = start();
  const { town, rafts, berths, listens, log } = sea;
  stepping(sea);
  listens(town, "unpark");
  rafts.all.push(fakeRaft(40, 0, () => true));
  const [far, close] = [berths(40, 1), berths(41, 1)];
  const near = vi.spyOn(rafts, "near").mockImplementation((x) => x === close.x);
  town.goesAdrift();
  expect(near.mock.calls).toEqual([far, close].map(({ x, y }) => [x, y, 40]));
  expect(log).toEqual([["unpark", close]]);
});

test("what lies on one: blood, fire, what is there to pick up, people, and cars that nobody drives", () => {
  const sea = start();
  const { town, rafts, walks, boat } = sea;
  stepping(sea);
  const raft = fakeRaft(40, 0, (x) => x > at(40).x);
  rafts.all.push(raft);
  const { mess, shells, supplies } = town;
  // Too high, too low, just not on it, and then one that is.
  const each = <T>(make: (a: number, h: number) => T): T[] => {
    for (const [a, h] of [
      [41, 0.6],
      [41, -0.6],
      [39, 0],
    ] as const) {
      make(a, h);
    }
    return [make(41, 0.59), make(42, -0.59)];
  };
  const puts = (list: object[]) => {
    list.length = 0;
    return each((a, h) => {
      const o = { ...at(a), h };
      list.push(o);
      return o;
    });
  };
  const lists = [mess.stains, shells.pools, supplies.all] as object[][];
  const things = lists.flatMap(puts);
  // Also whoever was knocked down there.
  const people = [...each((a, low) => walks(a, 0, { low })), walks(41, 0, { state: "lie" })];
  const driven = boat(41, 0, { h: 0 }, "merrow");
  vi.spyOn(town, "driverOf").mockImplementation((c) => (c === driven ? OTHER : null));
  boat(41, 0, { h: 0 });
  // And one with somebody in it who does not play.
  const sits = { h: 0, driven: true, aboard: [{} as never] };
  const cars = [...each((a, h) => boat(a, 0, { h }, "merrow")), boat(41, 0, sits, "merrow")];
  town.goesAdrift();
  const [, riders] = raft.carry.mock.calls[0] as [unknown, object[]];
  const all = [...things, ...people, ...cars];
  expect(riders).toHaveLength(all.length);
  all.forEach((o, k) => {
    expect(riders[k], String(k)).toBe(o);
  });
  for (const list of lists) list.length = 0;
});

// --- A boat through a pier ---

const wood = (key: string, holds: number) => ({ key, holds }) as Plank;
interface Hits {
  /** What lies below the spots of the boat that are asked, one after the other. */
  below?: (Plank | null)[];
  floating?: ({ plank: Plank; raft: { mass: number } } | null)[];
  near?: boolean;
  adrift?: boolean;
  driver?: Guest;
}
/** One step of a boat, and which pieces it breaks. It goes straight along the map, so its speed is a whole number. */
function ploughs(more: Partial<Loose>, hits: Hits = {}, name = "splashback") {
  const { below = [], floating = [], near = true, adrift = false, driver = guest() } = hits;
  const sea = start();
  const { town, planks, rafts, boat, log, listens } = sea;
  const car = boat(20, 10, { dir: 0, vx: 10, mass: 1800, by: OTHER, ...more }, name);
  const was = { x: car.x, y: car.y };
  listens(town, "splinter");
  const spies = {
    near: vi.spyOn(planks, "near").mockReturnValue(near ? [wood("x", 1)] : []),
    adrift: vi.spyOn(rafts, "near").mockReturnValue(adrift),
    at: vi.spyOn(planks, "at").mockImplementation(() => below.shift() ?? null),
    plankAt: vi
      .spyOn(rafts, "plankAt")
      .mockImplementation(() => (floating.shift() ?? null) as never),
    ashore: vi.spyOn(planks, "isAshore").mockReturnValue(false),
    sturdy: vi.spyOn(town, "isSturdy").mockReturnValue(false),
  };
  const go = () => inner(sea).ploughs(car, driver);
  return { car, was, driver, log, go, ...spies };
}

test("it looks at spots all over the boat, narrow at its bow, and a bit ahead of it", () => {
  const spots = (name: string, speed: number, ahead: number) => {
    for (const dir of [0, 0.7, -2]) {
      const [c, s] = [Math.cos(dir), Math.sin(dir)];
      // It slides to its right as well.
      const [vx, vy] = [speed * (c * 0.8 - s * 0.6), speed * (s * 0.8 + c * 0.6)];
      const { was, at: asked, go, log } = ploughs({ dir, vx, vy }, {}, name);
      go();
      const own = asked.mock.calls.map(([x, y]) => {
        const [ex, ey] = [x - was.x - vx * ahead, y - was.y - vy * ahead];
        return [ex * c + ey * s, ey * c - ex * s];
      });
      expect(own).toEqual(SPOTS[name]?.map(([a, b]) => [near6(a), near6(b)]));
      expect(log).toEqual([]);
    }
  };
  // Twelve tenths of a second at a metre per second, and never less than two steps.
  spots("splashback", 10, 0.12);
  spots("splashback", 2.5, 0.48);
  spots("splashback", 50, STEP * 2);
  spots("bobber", 20, 0.06);
  spots("jet-lag", 10, 0.12);
});
const across = (along: number, half: number) => [-half, 0, half].map((b) => [along, b] as const);
/** Metres to the bow, and to the right. */
const SPOTS: Record<string, (readonly [number, number])[]> = {
  splashback: [
    ...[...across(3.5, 0.264), ...across(2.1, 0.888), ...across(0.7, 1.2)],
    ...[...across(-0.7, 1.2), ...across(-2.1, 1.2), ...across(-3.5, 1.2)],
  ],
  bobber: [
    ...[...across(2.4, 0.209), ...across(1.2, 0.8265), ...across(0, 0.95)],
    ...[...across(-1.2, 0.95), ...across(-2.4, 0.95)],
  ],
  // So narrow that one row more is close.
  "jet-lag": [
    ...[...across(1.65, 0.1375), ...across(0.55, 0.625)],
    ...[...across(-0.55, 0.625), ...across(-1.65, 0.625)],
  ],
};

test("slow, or with no pier close by, it looks at nothing", () => {
  const asks = (vx: number, near: boolean, adrift: boolean) => {
    const o = ploughs({ vx }, { near, adrift });
    o.go();
    const { x, y } = o.was;
    if (vx > 2.19) expect(o.adrift.mock.calls).toEqual([[x, y, 5.5]]);
    if (o.near.mock.calls.length > 0) expect(o.near.mock.calls).toEqual([[x, y, 5.5]]);
    return [o.at.mock.calls.length, o.plankAt.mock.calls.length];
  };
  expect([asks(2.19, true, true), asks(2.2, true, false)]).toEqual([
    [0, 0],
    [18, 0],
  ]);
  expect(asks(10, false, false)).toEqual([0, 0]);
  // What floats is looked for first, and below that there can still be a pier.
  expect([asks(10, false, true), asks(10, true, true)]).toEqual([
    [18, 18],
    [18, 18],
  ]);
});

test("a piece breaks when the boat brings as much as it holds, and that costs speed and a dent", () => {
  // Half of 1.8 tonnes, times ten times ten.
  const tries = (holds: number, more: Partial<Loose> = {}) => {
    const { car, driver, log, go } = ploughs(more, { below: [null, wood("a", holds)] });
    go();
    const { vx, vy, damage } = car;
    return { hits: log.length, vx, vy, damage, shake: driver.shake };
  };
  expect(tries(90.01)).toEqual({ hits: 0, vx: 10, vy: 0, damage: 0, shake: 0 });
  expect(tries(90)).toMatchObject({ hits: 1, vx: near6(10 * (1 - 0.45 / 4.8 - 0.3)), damage: 12 });
  const half = { hits: 1, damage: near6(5 + 8 / 3.8), shake: 0.1 };
  expect(tries(45)).toEqual({ ...half, vx: near6(7.5625), vy: 0 });
  expect(tries(45, { vx: 0, vy: -10 })).toEqual({ ...half, vx: near6(0), vy: near6(-7.5625) });
  // The least and the most of it.
  const heavy = tries(0.001, { mass: 100_000 });
  expect(heavy).toMatchObject({ hits: 1, vx: near6(9.95), damage: near6(0.1) });
  const light = tries(21, { mass: 420 });
  expect(light).toMatchObject({ hits: 1, vx: near6(6), damage: 12 });
  expect(tries(45, { damage: 95 }).damage).toBe(100);
});

test("who steers it feels each one and has done it, whoever had that boat before", () => {
  const driver = guest({ shake: 0.2 });
  const [a, b, c] = ["a", "b", "c"].map((key) => wood(key, 1)) as [Plank, Plank, Plank];
  const { car, log, go } = ploughs({ vy: 4 }, { below: [a, b, c], driver });
  go();
  expect(log.map(([, p, , , by]) => [p, by])).toEqual([a, b, c].map((p) => [p, driver]));
  // Half of its speed goes along with the pieces: that of before the blow.
  expect(log[0]?.slice(2, 4)).toEqual([5, 2]);
  expect(driver.shake).toBe(0.35);
  expect(car.by).toBe(OTHER);
});

test("every piece makes it slower for the next one, until it is too slow", () => {
  const tries = (second: number) => {
    const { log, go } = ploughs({}, { below: [wood("a", 45), wood("b", second)] });
    go();
    return log.length;
  };
  // At 7.5625 metres per second that is 51.47.
  expect([tries(51.4), tries(51.5)]).toEqual([2, 1]);
  const [a, b] = [wood("a", 0.001), wood("b", 0.001)];
  const slow = ploughs({ vx: 2.2, mass: 100_000 }, { below: [a, b] });
  slow.go();
  expect(slow.log.map(([, p]) => p)).toEqual([a]);
});

test("a piece on land or below a hatch holds, and the next one still breaks", () => {
  const [land, hatch, next] = ["land", "hatch", "next"].map((key) => wood(key, 1)) as Plank[];
  const o = ploughs({}, { below: [land as Plank, hatch as Plank, next as Plank] });
  o.ashore.mockImplementation((p) => p === land);
  o.sturdy.mockImplementation((p) => p === hatch);
  o.go();
  expect(o.log.map(([, p]) => p)).toEqual([next]);
  // None of the spots beside those is left out.
  expect(o.at).toHaveBeenCalledTimes(18);
});

test("one that floats gives way, so it takes more to break it. It holds on to nothing any more", () => {
  const tries = (holds: number, mass: number) => {
    const plank = wood("raft", holds);
    const o = ploughs({}, { adrift: true, floating: [{ plank, raft: { mass } }] });
    o.ashore.mockReturnValue(true);
    o.sturdy.mockReturnValue(true);
    o.go();
    // Where one floats nobody asks for a pier.
    expect(o.at).toHaveBeenCalledTimes(17);
    expect(o.log.map(([, p]) => p)).toEqual(o.log.length > 0 ? [plank] : []);
    return [o.log.length, o.car.vx];
  };
  // As heavy as the boat: half of it is left.
  expect(tries(45.01, 1800)).toEqual([0, 10]);
  expect(tries(45, 1800)).toEqual([1, near6(6.0625)]);
  // Three times as heavy.
  expect([tries(67.4, 5400)[0], tries(67.6, 5400)[0]]).toEqual([1, 0]);
});

test("beside a raft it also breaks the pier that still stands", () => {
  const p = wood("pier", 45);
  const { log, go } = ploughs({}, { adrift: true, floating: [null], below: [p] });
  go();
  expect(log).toEqual([["splinter", p, 5, 0, expect.anything()]]);
});

// --- A food cart ---

test("somebody drives through a food cart: it pays once, and flies in three sorts of pieces", () => {
  const { town, flow, stands, log, listens } = start();
  const cart = { key: "9:9", ...at(3, 4) } as Cart;
  const { x, y, key } = cart;
  const by = guest();
  for (const name of ["rubble", "show", "flash"]) listens(town, name);
  listens(stands, "smashCart", ((k: string) => flow.carts.smashed.add(k)) as never);
  const breaks = [
    ["smashCart", key, x, y],
    ...["wood", "metal", "bags"].map((made) => [
      ...["show", { kind: "shatter", x, y, h: 0, vx: 5, vy: 6, made }],
    ]),
    ["flash", "shout", x, y],
  ];
  town.trample(cart, 5, 6, by);
  expect(log).toEqual([["rubble", by, "cart", 40, x, y], ...breaks]);
  log.length = 0;
  town.trample(cart, 5, 6, by);
  expect(log).toEqual(breaks);
  flow.carts.smashed.delete(key);
  log.length = 0;
  town.trample(cart, 5, 6);
  expect(log[0]).toEqual(["rubble", null, "cart", 40, x, y]);
  flow.carts.smashed.delete(key);
});

test("which way the pier of these tests runs", () => {
  const { piece, planks } = start();
  const p = piece(4);
  expect([p.x, p.y, Math.atan2(p.dy, p.dx)]).toEqual([
    ...[near6(at(10.5, 1.5).x), near6(at(10.5, 1.5).y), near6(DIR)],
  ]);
  expect([planks.isAshore(piece(0)), planks.isAshore(piece(1)), planks.size]).toEqual([
    ...[true, true, 11],
  ]);
});
