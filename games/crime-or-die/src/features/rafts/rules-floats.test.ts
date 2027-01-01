/** A part of a pier that floats and what lies on it, and a boat that goes through a pier. See `rules.test.ts`. */
import { expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { LEE } from "../../drive/drift";
import { boxOfRound } from "../../play/afloat";
import type { Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import { at, DIR, guest, type Sea, start } from "../../play/town/testsea";
import type { Plank } from "../../traffic/planks";
import type { Rounder } from "../../traffic/rounds";
import type { Raft } from "./rules-raft";

vi.setConfig({ testTimeout: 60_000 });
const near6 = (n: number) => expect.closeTo(n, 6);
/** Somebody else, who had to do with a boat before. */
const OTHER = guest();

// --- What floats ---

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
  return vi.spyOn(rafts, "drift").mockImplementation(() => {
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
  town.systems.rafts.step();
  expect(one.carry.mock.calls).toEqual([[was[0], [w]]]);
  expect(two.carry.mock.calls).toEqual([[was[1], [car]]]);
  expect(step).toHaveBeenCalledTimes(1);
  // One that is gone since is not carried on.
  rafts.all.shift();
  town.systems.rafts.step();
  expect([one.carry.mock.calls.length, two.carry.mock.calls.length]).toEqual([1, 2]);
});

test("what lies on two at once goes along with both", () => {
  const sea = start();
  const { town, rafts, walks } = sea;
  stepping(sea);
  const both = [fakeRaft(40, 0, () => true), fakeRaft(42, 0, () => true)];
  rafts.all.push(...both);
  const w = walks(41, 0);
  town.systems.rafts.step();
  expect(both.map((raft) => raft.carry.mock.calls[0]?.[1])).toEqual([[w], [w]]);
});

test("without one there is no step at all, and with one there is", () => {
  const sea = start();
  const { town, rafts, berths, listens, log } = sea;
  const step = stepping(sea);
  listens(town, "unpark");
  berths(40, 0);
  town.systems.rafts.step();
  expect([step.mock.calls, log]).toEqual([[], []]);
  rafts.all.push(fakeRaft(40, 0));
  town.systems.rafts.step();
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
  town.systems.rafts.step();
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
    town.systems.rafts.step();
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
  town.systems.rafts.step();
  expect(near.mock.calls).toEqual([far, close].map(({ x, y }) => [x, y, 40]));
  expect(log).toEqual([["unpark", close]]);
});

test("what lies on one: blood, fire, what is there to pick up, people, and cars that nobody drives", () => {
  const sea = start();
  const { town, rafts, walks, boat } = sea;
  stepping(sea);
  const raft = fakeRaft(40, 0, (x) => x > at(40).x);
  rafts.all.push(raft);
  const { shells, finds } = town.systems;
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
  const lists = [town.mess.stains, shells.pools, finds.all] as object[][];
  const things = lists.flatMap(puts);
  // Also whoever was knocked down there.
  const people = [...each((a, low) => walks(a, 0, { low })), walks(41, 0, { state: "lie" })];
  const driven = boat(41, 0, { h: 0 }, "merrow");
  vi.spyOn(town, "driverOf").mockImplementation((c) => (c === driven ? OTHER : null));
  boat(41, 0, { h: 0 });
  // And one with somebody in it who does not play.
  const sits = { h: 0, driven: true, aboard: [{} as never] };
  const cars = [...each((a, h) => boat(a, 0, { h }, "merrow")), boat(41, 0, sits, "merrow")];
  town.systems.rafts.step();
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
  listens(town.systems.rafts, "splinter");
  const spies = {
    near: vi.spyOn(planks, "near").mockReturnValue(near ? [wood("x", 1)] : []),
    adrift: vi.spyOn(rafts, "near").mockReturnValue(adrift),
    at: vi.spyOn(planks, "at").mockImplementation(() => below.shift() ?? null),
    plankAt: vi
      .spyOn(rafts, "plankAt")
      .mockImplementation(() => (floating.shift() ?? null) as never),
    ashore: vi.spyOn(planks, "isAshore").mockReturnValue(false),
    sturdy: vi.spyOn(town.systems.rafts, "isSturdy").mockReturnValue(false),
  };
  const go = () => rafts.ploughs(car, driver);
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
