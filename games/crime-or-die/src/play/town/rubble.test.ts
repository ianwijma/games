/**
 * What breaks and what that pays, on the town alone: a lamp, a fence, a window, a bottle through one, and all that one explosion takes
 * along. Also who is in the same place as somebody else, when a shop can be open to the street. Everything stands right before or right
 * behind the point where it begins to count.
 */
import { expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { hashText } from "../../map/num";
import { defaults } from "../../map/settings";
import type { Cart } from "../../shops/carts";
import { shopId } from "../../shops/company";
import type { Piece } from "../../shops/pieces";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import type { Plank } from "../../traffic/planks";
import type { Walker } from "../../traffic/walker";
import type { Guest } from "../guest";
import type { Kerb } from "../kerb";
import type { Nearby } from "../nearby";
import { policeTown } from "../testpolice";
import { PLAIN, testSpot } from "../testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const NOW = 50;
const [X, Y] = [HERE.x + 3, HERE.y + 4];
/** One for all tests: with a new one for each, the spies on them keep more alive than there is room for. */
const TOWN = policeTown(city, HERE);
const BOB = { name: "bob" } as unknown as Guest;

/** As new every time, and it writes down what is paid and shown. */
function start() {
  vi.restoreAllMocks();
  const { town, me, flow } = TOWN;
  const harms = vi.spyOn(town, "harms").mockImplementation(() => {});
  // What an earlier test broke is paid here.
  town.chains.clear();
  town.now = 1e4;
  town.paysOut();
  harms.mockClear();
  town.now = NOW;
  town.stands.taken.clear();
  town.guests.splice(0, town.guests.length, me, BOB);
  flow.people.walkers.length = 0;
  const show = vi.spyOn(town, "show").mockImplementation(() => {});
  /** What they get for all that broke until now: a moment later nothing is added to it. */
  const paid = () => {
    town.now += 1;
    town.paysOut();
    return harms.mock.calls;
  };
  return { ...TOWN, harms, show, paid };
}
const LAMP = { key: "thing:1", x: X, y: Y, h: 0.7, pole: true } as Kerb;
const BIN = { key: "thing:2", x: X, y: Y, h: 0.7 } as Kerb;

// --- What breaks ---

test("a lamp falls over and something small flies apart, and it pays who did it, once", () => {
  for (const [k, what, much, sight] of [
    [LAMP, "pole", 10, { kind: "topple" }],
    [BIN, "small", 4, { kind: "shatter", made: "metal" }],
    [{ ...BIN, made: "wood" }, "small", 4, { kind: "shatter", made: "wood" }],
  ] as const) {
    const { town, me, show, paid } = start();
    const take = vi.spyOn(town.stands, "take");
    town.smash(k, 5, 6, me);
    expect(take.mock.calls).toEqual([[k.key, X, Y]]);
    expect(town.stands.taken.has(k.key)).toBe(true);
    const shown = { ...sight, x: X, y: Y, h: 0.7, vx: 5, vy: 6 };
    expect(show.mock.calls).toEqual([[shown]]);
    // Once more: it still flies, but it was gone already.
    town.smash(k, 5, 6, me);
    expect(show).toHaveBeenCalledTimes(2);
    expect(paid()).toEqual([[me, [{ what, much }], X, Y]]);
  }
  const { town, paid } = start();
  town.smash(LAMP, 5, 6);
  expect(paid()).toEqual([]);
});

test("what a piece of a building pays is in its name, and everything else is a fence", () => {
  for (const [key, what, much] of [
    ["front:0:1:2", "front", 100],
    ["wall:0:1:2:3_4", "wall", 20],
    ["glass:0:1:2:f0", "glass", 5],
    ["bite:0:1:0:0:1", "bite", 60],
    ["fence:26", "fence", 3],
    ["lock:0:1:2", "fence", 3],
  ] as const) {
    const { town, me, show, paid } = start();
    const take = vi.spyOn(town.stands, "take");
    town.tearDown(key, X, Y, 5, 6, "boards", me);
    expect(take.mock.calls).toEqual([[key, X, Y]]);
    const shown = { kind: "shatter", x: X, y: Y, h: 0, vx: 5, vy: 6, made: "boards" };
    expect(show.mock.calls).toEqual([[shown]]);
    town.tearDown(key, X, Y, 5, 6, "boards", me);
    expect(show).toHaveBeenCalledTimes(2);
    expect(paid()).toEqual([[me, [{ what, much }], X, Y]]);
  }
  const { town, paid } = start();
  town.tearDown("fence:26", X, Y, 5, 6, "boards");
  expect([paid(), town.stands.taken.has("fence:26")]).toEqual([[], true]);
});

test("a food cart and a piece of a pier have a price of their own", () => {
  const { town, me } = start();
  const rubble = vi.spyOn(town, "rubble");
  vi.spyOn(town.stands, "smashCart").mockImplementation(() => {});
  vi.spyOn(town.stands, "take").mockImplementation(() => {});
  vi.spyOn(town.stands, "kerbsNear").mockReturnValue([]);
  vi.spyOn(town.systems.rafts, "hangsLoose").mockImplementation(() => {});
  town.trample({ key: "cart:9", x: X, y: Y } as Cart, 5, 6, me);
  town.systems.rafts.splinter({ key: "pier:9", x: X, y: Y } as Plank, 5, 6, me);
  expect(rubble.mock.calls).toEqual([
    [me, "cart", 40, X, Y],
    [me, "pier", 8, X, Y],
  ]);
});

test("a slot machine has coins in it, and an alarm where there are police", () => {
  const { town, me, police } = start();
  const coins = vi.spyOn(town.systems.casinos, "broken").mockReturnValue(1);
  const earn = vi.spyOn(town, "earn").mockImplementation(() => {});
  const raided = vi.spyOn(police, "raided").mockImplementation(() => {});
  const policed = vi.spyOn(town.systems.desk, "policed").mockReturnValue(true);
  const breaks = (key: string, by: Guest | null) => {
    for (const spy of [coins, earn, raided]) spy.mockClear();
    town.tearDown(key, X, Y, 5, 6, "metal", by);
    return [coins.mock.calls, earn.mock.calls, raided.mock.calls];
  };
  const gets = [[me, 1, X, Y, true]];
  expect(breaks("stuff:1", me)).toEqual([[["stuff:1", me]], gets, [[me, 1]]]);
  // It was broken already.
  expect(breaks("stuff:1", me)).toEqual([[], [], []]);
  expect(breaks("stuff:2", null)).toEqual([[], [], []]);
  policed.mockReturnValue(false);
  expect(breaks("stuff:3", me)).toEqual([[["stuff:3", me]], gets, []]);
  policed.mockReturnValue(true);
  coins.mockReturnValue(0);
  expect(breaks("stuff:4", me)).toEqual([[["stuff:4", me]], [], []]);
});

// --- What it pays ---

test("all that breaks in one moment is one amount, at the last spot, each sort added up", () => {
  const { town, me, paid } = start();
  town.rubble(me, "glass", 5, 1, 2);
  town.rubble(me, "wall", 20, 3, 4, "dealer");
  town.rubble(me, "glass", 7, X, Y, "vendor");
  // Nothing, or nobody who did it.
  town.rubble(me, "small", 0, 1, 2, "nobody");
  town.rubble(null, "small", 4, 1, 2);
  const all = [
    { what: "glass", much: 12 },
    { what: "wall", much: 20 },
    { what: "person", much: 0, who: "dealer" },
    { what: "person", much: 0, who: "vendor" },
  ];
  expect(paid()).toEqual([[me, all, X, Y]]);
  // And only once.
  expect(paid()).toHaveLength(1);
  // One dollar is something.
  town.rubble(me, "small", 1, X, Y);
  expect(paid().at(-1)).toEqual([me, [{ what: "small", much: 1 }], X, Y]);
});

test("who an explosion knocks out pays too, and it is said who does not get up again", () => {
  const { town, me, paid } = start();
  town.fells(me, 1, 2);
  town.fells(me, X, Y, "dealer");
  town.fells(null, X, Y, "vendor");
  const all = [
    { what: "person", much: 50 },
    { what: "person", much: 0, who: "dealer" },
  ];
  expect(paid()).toEqual([[me, all, X, Y]]);
});

test("the moment begins at the first of them, and everybody has their own", () => {
  const { town, me, harms } = start();
  const at = (now: number) => {
    town.now = NOW + now;
    town.paysOut();
    return harms.mock.calls.map(([who]) => who);
  };
  town.rubble(me, "glass", 5, X, Y);
  expect(at(0.3)).toEqual([]);
  town.rubble(me, "glass", 5, X, Y);
  town.rubble(BOB, "wall", 20, 1, 2);
  expect(at(0.59)).toEqual([]);
  expect(at(0.61)).toEqual([me]);
  expect(at(0.89)).toEqual([me]);
  expect(at(0.91)).toEqual([me, BOB]);
  expect(harms.mock.calls[0]?.[1]).toEqual([{ what: "glass", much: 10 }]);
});

test("one explosion after the other is one amount, but not for ever", () => {
  const { town, me, harms } = start();
  const at = (now: number) => {
    town.now = NOW + now;
    town.paysOut();
    return harms.mock.calls.length;
  };
  town.rubble(me, "glass", 5, X, Y);
  town.rubble(BOB, "glass", 5, X, Y);
  town.chains.set(me, NOW + 2);
  // That of somebody else does not wait.
  expect(at(1.99)).toBe(1);
  expect(harms.mock.calls[0]?.[0]).toBe(BOB);
  expect(at(2)).toBe(2);
  town.now = NOW;
  town.rubble(me, "glass", 5, X, Y);
  town.chains.set(me, NOW + 99);
  expect(at(9.95)).toBe(2);
  expect(at(10.05)).toBe(3);
  // And in the first second of a town nobody waits for a chain that there never was.
  town.chains.clear();
  town.now = 0;
  town.rubble(me, "glass", 5, X, Y);
  expect(at(0.7 - NOW)).toBe(4);
});

test("whoever left gets nothing any more, and who comes after them does", () => {
  const { town, me, paid } = start();
  town.rubble(BOB, "glass", 5, X, Y);
  town.rubble(me, "glass", 5, X, Y);
  town.guests.splice(1, 1);
  expect(paid().map(([who]) => who)).toEqual([me]);
  town.guests.push(BOB);
  expect(paid()).toHaveLength(1);
});

test("a chain goes on for 1.6 seconds after the last explosion", () => {
  const { town, me } = start();
  const bang = { wrecks: 1, pushes: 2, spreads: false, pays: 0 };
  town.guests.splice(1, 1);
  town.burst({ x: X, y: Y, h: 30 }, bang, me, null);
  expect(town.chains.get(me)).toBeCloseTo(NOW + 1.6);
});

// --- Who is where ---

test("a shop that is open belongs to the street, and two shops are never one place", () => {
  const { town } = start();
  const isOpenAt = vi.spyOn(town.stands, "isOpenAt").mockReturnValue(true);
  expect(town.together(7, 7, X, Y)).toBe(true);
  expect(town.together(0, 0, X, Y)).toBe(true);
  expect(town.together(7, 8, X, Y)).toBe(false);
  expect(isOpenAt).not.toHaveBeenCalled();
  expect(town.together(7, 0, X, Y)).toBe(true);
  expect(town.together(0, 8, X, Y)).toBe(true);
  expect(isOpenAt.mock.calls).toEqual([
    [7, X, Y, 3],
    [8, X, Y, 3],
  ]);
  isOpenAt.mockReturnValue(false);
  expect([town.together(7, 7, X, Y), town.together(7, 0, X, Y)]).toEqual([true, false]);
});

test("whoever is inside is only out in a shop that is open", () => {
  const { town } = start();
  const isOpenAt = vi.spyOn(town.stands, "isOpenAt").mockReturnValue(true);
  const who = (away: boolean, shop: number) => ({ away, shop, hero: { x: X, y: Y } }) as Guest;
  expect(town.isOut(who(false, 0))).toBe(true);
  // On a ferry, or in a hospital.
  expect(town.isOut(who(true, 0))).toBe(false);
  expect(isOpenAt).not.toHaveBeenCalled();
  expect(town.isOut(who(true, 7))).toBe(true);
  expect(isOpenAt.mock.calls).toEqual([[7, X, Y, 3]]);
  isOpenAt.mockReturnValue(false);
  expect(town.isOut(who(true, 7))).toBe(false);
});

test("the street and a ground floor are one picture, and every other floor is its own", () => {
  const { town, me } = start();
  const isUp = vi.spyOn(town.systems.fire.hoses, "isUp").mockReturnValue(false);
  const sees = (shop: number, indoors: { id: number; level: number } | null) =>
    town.isSeen({ shop, hero: me.hero }, { indoors } as Walker);
  expect([sees(0, null), sees(7, { id: 9, level: 0 })]).toEqual([true, true]);
  expect(isUp.mock.calls).toEqual([[{ shop: 7, hero: me.hero }]]);
  expect([sees(7, { id: 9, level: 1 }), sees(9, { id: 9, level: 1 })]).toEqual([false, true]);
  isUp.mockReturnValue(true);
  expect([sees(0, null), sees(9, { id: 9, level: 0 })]).toEqual([true, false]);
  expect([sees(7, { id: 9, level: 2 }), sees(9, { id: 9, level: 2 })]).toEqual([false, true]);
});

test("the police in a shop fall when they are so close, away from it, and nobody else", () => {
  const { town, me, flow } = start();
  const runDown = vi.spyOn(town, "runDown").mockReturnValue(true);
  const officer = (x: number, y: number, id: number | null) => {
    const w = { x: X + x, y: Y + y, indoors: id === null ? null : { id, level: 0 } } as Walker;
    flow.people.walkers.push(w);
    return w;
  };
  const near = officer(3, 4, 7);
  officer(3, 4.2, 7);
  officer(3, 4, 8);
  officer(3, 4, null);
  const here = officer(0, 0, 7);
  const other = officer(-0.4, -0.3, 7);
  // Who falls can go off the list, and that skips nobody.
  runDown.mockImplementation((w) => {
    flow.people.walkers.splice(flow.people.walkers.indexOf(w), 1);
    return true;
  });
  town.throwsDown(X, Y, 7, 5.05, me);
  const close = (n: number) => expect.closeTo(n, 6);
  expect(runDown.mock.calls).toEqual([
    [near, close(3), close(4), me, true],
    [here, 0, 0, me, true],
    [other, close(-4), close(-3), me, true],
  ]);
  flow.people.walkers.length = 0;
});

// --- A bottle against the front of a shop ---

const PANE = { a0: 2, a1: 4, b0: 0, b1: 0.2 };
/** Shops of ten by twelve, turned like that, with that glass. The spot is in the measures of the first. */
function shops(turn: number, all: { key: string; pieces?: object[]; open?: boolean }[]) {
  const own = start();
  const { town, me } = own;
  const [ux, uy] = [Math.cos(turn), Math.sin(turn)];
  const units = all.map(({ key }) => ({ key, ...HERE, ux, uy, wide: 10, deep: 12 }) as Unit);
  const of = (u: Unit) => all[units.indexOf(u)];
  vi.spyOn(town, "nearTo").mockReturnValue({ doors: units } as unknown as Nearby);
  vi.spyOn(town.stands, "isOpen").mockImplementation((u) => Boolean(of(u)?.open));
  vi.spyOn(town.stands, "roomIn").mockImplementation((u) => {
    const { key, pieces = [{}] } = of(u) ?? { key: "" };
    const pane = { key: `glass:${key}`, ...PANE, pane: PANE, outer: true };
    return { pieces: pieces.map((p) => ({ ...pane, ...p })) as Piece[], room: null as never };
  });
  const torn = vi.spyOn(town, "tearDown").mockImplementation(() => {});
  const catches = vi.spyOn(town.systems.fire.spread, "catches").mockImplementation(() => {});
  const throws = (a: number, b: number, h = 0) => {
    torn.mockClear();
    catches.mockClear();
    const [x, y] = onMapOf(units[0] as Unit, a, b);
    town.throughWindow(x, y, h, me);
    return torn.mock.calls.map(([key]) => key);
  };
  /** Where in there it burns. */
  const burns = () =>
    catches.mock.calls.map(([x, y]) => {
      const [dx, dy] = [x - HERE.x, y - HERE.y];
      return [dx * ux + dy * uy, dy * ux - dx * uy];
    });
  return { ...own, torn, catches, throws, burns, units };
}
const near = (...all: number[]) => all.map((n) => expect.closeTo(n, 6));

test("a bottle breaks the window it hits, and burns a step further in", () => {
  for (const turn of [0.6, 2.2, -1.9]) {
    const { town, me, torn, catches, throws, units, burns } = shops(turn, [{ key: "a" }]);
    const [u] = units as [Unit];
    expect(throws(3, -0.3, 0.9)).toEqual(["glass:a"]);
    // The middle of the pane, and not where the bottle was.
    const [x, y] = onMapOf(u, 3, 0.1);
    expect(torn.mock.calls).toEqual([["glass:a", ...near(x, y), 0, 0, "glass", me]]);
    const [ix, iy] = onMapOf(u, 3, 1.2);
    const shop = shopId(hashText("a"));
    expect(catches.mock.calls).toEqual([[...near(ix, iy), 0.9, shop, 6, me]]);
    // When it is broken already it only goes in.
    town.stands.taken.add("glass:a");
    expect([throws(3, -0.3), burns()]).toEqual([[], [near(3, 1.2)]]);
  }
});

test("only right at the glass, on every side of it, and not on another floor", () => {
  const { throws, catches } = shops(0.6, [{ key: "a" }]);
  for (const [a, b, h, many] of [
    [3, -0.55, 0, 1],
    [3, -0.65, 0, 0],
    [3, 0.75, 0, 1],
    [3, 0.85, 0, 0],
    [1.45, 0.1, 0, 1],
    [1.35, 0.1, 0, 0],
    [4.55, 0.1, 0, 1],
    [4.65, 0.1, 0, 0],
    // Past a corner of it both ways count together.
    [1.6, -0.4, 0, 1],
    [1.5, -0.4, 0, 0],
    [3, 0, 0.95, 1],
    [3, 0, 1.05, 0],
    [3, 0, -0.95, 1],
    [3, 0, -1.05, 0],
  ] as const) {
    expect([a, b, h, throws(a, b, h).length]).toEqual([a, b, h, many]);
    expect(catches).toHaveBeenCalledTimes(many);
  }
});

test("wherever the glass is, the fire stays 1.2 metres from every wall", () => {
  // As big as the shop and more, so any spot is at it.
  const all = { a0: -9, a1: 19, b0: -9, b1: 21 };
  const { throws, burns } = shops(2.2, [{ key: "a", pieces: [all] }]);
  for (const [a, b, spot] of [
    [-0.95, 6, [1.2, 6]],
    [10.95, 6, [8.8, 6]],
    [5, -0.95, [5, 1.2]],
    [5, 12.95, [5, 10.8]],
  ] as const) {
    expect(throws(a, b)).toHaveLength(1);
    expect(burns()).toEqual([near(...spot)]);
  }
  // And more than a metre from the shop it is not at that shop.
  for (const [a, b] of [
    [-1.05, 6],
    [11.05, 6],
    [5, -1.05],
    [5, 13.05],
  ] as const) {
    expect(throws(a, b)).toEqual([]);
  }
});

test("not through a wall, not through glass inside of it, and not into a shop that is open", () => {
  const wall = { key: "wall", pane: undefined };
  const inner = { key: "inner", outer: false };
  const { throws, catches } = shops(0.6, [{ key: "a", pieces: [wall, inner] }]);
  expect(throws(3, 0)).toEqual([]);
  expect(catches).not.toHaveBeenCalled();
  const more = shops(0.6, [
    { key: "a", open: true },
    { key: "b", pieces: [wall] },
    { key: "c", pieces: [wall, inner, {}] },
    { key: "d" },
  ]);
  // The first that has a window there, and no other.
  expect(more.throws(3, 0)).toEqual(["glass:c"]);
  expect(more.catches).toHaveBeenCalledOnce();
  vi.spyOn(more.town, "nearTo").mockReturnValue(null);
  expect(more.throws(3, 0)).toEqual([]);
});
