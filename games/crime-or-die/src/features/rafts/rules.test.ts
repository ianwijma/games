/**
 * Piers that break and float away, on the town alone: what goes along with a piece, and what stays. The sea is made by hand: see
 * `play/town/testsea.ts`. What lies on a part that floats, and which pieces a boat goes through: `rules-floats.test.ts`. How a pier is cut
 * and what hangs on what is in `traffic/planks.test.ts`, and how one floats in `rules-raft.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { at, deck, guest, type Sea, start } from "../../play/town/testsea";
import { MOST_RAFTS } from "./rules";
import type { Raft } from "./rules-raft";


vi.setConfig({ testTimeout: 60_000 });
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
  const pads = vi.spyOn(town.systems.dealers, "all", "get").mockReturnValue([]);
  // From 9 to 12 metres out, and 3 metres wide.
  const p = piece(4);
  const holds = (hatches: object[], buyers: object[]) => {
    town.systems.rafts.sturdy = null;
    doors.mockReturnValue(hatches as never);
    pads.mockReturnValue(buyers as never);
    return town.systems.rafts.isSturdy(p);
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
  const pads = vi.spyOn(town.systems.dealers, "all", "get").mockReturnValue([]);
  expect([4, 7, 4].map((n) => town.systems.rafts.isSturdy(piece(n)))).toEqual([true, false, true]);
  expect([doors.mock.calls.length, pads.mock.calls.length]).toEqual([1, 1]);
});

// --- One piece ---

test("a piece breaks with what stands on it, and whoever walks there falls in the water", () => {
  for (const by of [guest(), null]) {
    const sea = breaking();
    const { town, stands, piece, lays, walks, log, listens, kerbsNear } = sea;
    listens(town.systems.rafts, "hangsLoose");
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
    town.systems.rafts.splinter(p, 3, 4, by);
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
    listens(town.systems.rafts, "comesOff");
    listens(town.systems.rafts, "hangsLoose");
    log.length = 0;
    town.systems.rafts.splinter(p, 3, 4, by);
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
  town.systems.rafts.splinter(piece(4), 3, 4, null);
  expect(log).toEqual([]);
});

test("a piece that breaks off a raft is the business of the rafts", () => {
  const { town, rafts, log, listens } = start();
  listens(rafts, "loses");
  town.systems.rafts.comesOff("pier:j:6:0");
  expect(log).toEqual([["loses", "pier:j:6:0"]]);
});

// --- What nothing holds any more ---

test("a part floats away whole, unless one of its pieces has to stay. The next part goes all the same", () => {
  const { town, planks, piece, log } = breaking();
  const [stays, goes, last] = [[1, 2, 3], [5, 6], [8]].map((all) => all.map(piece));
  const loosened = vi.spyOn(planks, "loosenedBy").mockReturnValue([stays, goes, last] as never);
  const sturdy = vi.spyOn(town.systems.rafts, "isSturdy").mockImplementation((p) => p === piece(3));
  town.systems.rafts.hangsLoose(piece(4));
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
  vi.spyOn(town.systems.rafts, "isSturdy").mockReturnValue(false);
  planks.tell(piece(5).key, true);
  sea.stands.taken.add(piece(5).key);
  town.systems.rafts.hangsLoose(piece(5));
  return [6, 7, 8, 9, 10].map(piece);
}

/** On a page that is so after a night, and after a break in the connection. */
test("a pier that is whole again does not float around as well, and another part still does", () => {
  const { stands, rafts, planks, piece, floats } = start();
  const [other, raft] = [floats(1, 2), floats(6, 10)];
  const { key, x, y } = piece(8);
  expect([rafts.of(key), planks.at(x, y)]).toEqual([raft, null]);
  stands.bringBack(key, x, y);
  expect(rafts.all).toEqual([other]);
  expect([rafts.floated.has(key), planks.at(x, y)]).toEqual([false, piece(8)]);
  for (const n of [1, 2]) stands.bringBack(piece(n).key, piece(n).x, piece(n).y);
  expect(rafts.all).toEqual([]);
});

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
