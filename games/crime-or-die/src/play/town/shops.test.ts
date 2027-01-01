/**
 * What the town knows of people in shops, and who buys what somebody stole, on the town alone: how many blows somebody in there took and
 * whether that pays again, who lies there when somebody comes in, who walks in and out, and a car, a load or a thing out of a yard that
 * is sold. The shops, the players and the buyers are made by hand, so everything stands right before or right behind the point where it
 * begins to count. On a guest's page: `room/townpage.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { SPOT } from "../../map/types";
import type { Look } from "../../people/look";
import type { Caller, Leaver } from "../../shops/comings";
import type { Company } from "../../shops/company";
import { Inside } from "../../shops/inside";
import type { Foe } from "../../shops/person";
import type { Deal, Pad } from "../dealers";
import type { Guest } from "../guest";
import type { Kerb } from "../kerb";
import { SHOP_FLOOR } from "../limp";
import type { Loose } from "../loose";
import type { Shove } from "../shove";
import { TRUCK_NEAR } from "../stock";
import { PLAIN, testSpot } from "../testspot";
import { sameStreet } from "../teststreet";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const NOW = 1000;
const street = sameStreet(city, HERE);

/** The first call of each of these came after that of the one before it. */
function inOrder(...spies: { mock: { invocationCallOrder: number[] } }[]) {
  const order = spies.map(({ mock }) => mock.invocationCallOrder[0] ?? Number.NaN);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(order).not.toContain(Number.NaN);
}
/** A shop that no test was in before: the town remembers what happened in the others. */
let shops = 5e5;
const another = () => ++shops;

/** Two who play, in other places. The town only writes down what it pays and shows. */
function start() {
  const { town, police } = street();
  Object.assign(town, { now: NOW, friendlyFire: true, shared: null });
  town.dealers.deals.length = 0;
  town.dealers.sold.clear();
  town.stands.taken.clear();
  const player = (dx: number, dy: number, more: object = {}) =>
    ({
      hero: { x: HERE.x + dx, y: HERE.y + dy, h: 0, car: null, rides: null },
      ...{ shake: 0, holds: () => false, ...more },
    }) as unknown as Guest;
  const [ann, bob] = [player(1, 2), player(30, 40)];
  town.guests.splice(0, town.guests.length, ann, bob);
  const harms = vi.spyOn(town, "harms").mockImplementation(() => {});
  const fells = vi.spyOn(town, "fells").mockImplementation(() => {});
  const scene = vi.spyOn(town.casinos, "scene").mockImplementation(() => {});
  const make = (name = "merrow", more: Partial<Loose> = {}): Loose =>
    Object.assign(town.free(vehicleOf(name), [200, 60, 50], 0.5, HERE.x, HERE.y, 0), {
      ...{ driven: false, aboard: [], damage: 0 },
      ...more,
    });
  return { town, police, player, ann, bob, harms, fells, scene, make };
}
const BOB_AT = [HERE.x + 30, HERE.y + 40];
const SOFT = { who: "clerk", hurts: false };
const HARD = { who: "clerk", hurts: true };

// --- How much somebody in a shop took ---

test("at a hundred they go down and begin again at nothing, and nobody else in there feels it", () => {
  const { town, bob, scene, harms } = start();
  const shop = another();
  expect(town.tally(shop, 1, 60, bob, SOFT)).toEqual({ down: false, again: false });
  expect(town.tally(shop, 2, 60, bob, SOFT)).toEqual({ down: false, again: false });
  expect(town.tally(shop + 1000, 1, 60, bob, SOFT)).toEqual({ down: false, again: false });
  expect(town.tally(shop, 1, 39.5, bob, SOFT)).toEqual({ down: false, again: false });
  for (const spy of [scene, harms]) expect(spy).not.toHaveBeenCalled();
  expect(town.tally(shop, 1, 0.5, bob, SOFT)).toEqual({ down: true, again: false });
  expect(scene.mock.calls).toEqual([[bob]]);
  expect(harms.mock.calls).toEqual([[bob, { what: "person", much: 25 }, ...BOB_AT]]);
  expect(harms.mock.calls[0]?.[0]).toBe(bob);
  expect(town.tally(shop, 1, 99, bob, SOFT).down).toBe(false);
  expect(town.tally(shop, 2, 40, bob, SOFT).down).toBe(true);
  // The very first blow, on somebody who felt nothing yet.
  expect(town.tally(shop, 3, 99.5, bob, SOFT).down).toBe(false);
});

test("after six seconds they have forgotten the last blow, and every blow begins that again", () => {
  const { town, bob } = start();
  for (const [ago, down] of [
    [5.95, true],
    [6, true],
    [6.05, false],
  ] as const) {
    const shop = another();
    town.now = NOW;
    town.tally(shop, 1, 30, bob, SOFT);
    town.now = NOW + 5;
    town.tally(shop, 1, 30, bob, SOFT);
    town.now = NOW + 5 + ago;
    expect(town.tally(shop, 1, 40, bob, SOFT).down).toBe(down);
  }
});

test("twice within 45 seconds they stay there, and so they do when the blow was that bad", () => {
  const { town, bob, harms } = start();
  for (const [ago, how, again, stays] of [
    [44.9, SOFT, true, true],
    [45, SOFT, false, false],
    [45.1, SOFT, false, false],
    [60, HARD, false, true],
    [44.9, HARD, true, true],
  ] as const) {
    const shop = another();
    town.now = NOW;
    town.tally(shop, 1, 100, bob, SOFT);
    expect(town.isFloored(shop, 1)).toBe(false);
    town.now = NOW + ago;
    harms.mockClear();
    expect(town.tally(shop, 1, 100, bob, how)).toEqual({ down: true, again });
    expect([1, 2].map((n) => town.isFloored(shop, n))).toEqual([stays, false]);
    const pays = { what: "person", much: 25, ...(stays ? { who: "clerk" } : {}) };
    expect(harms.mock.calls).toEqual([[bob, pays, ...BOB_AT]]);
  }
  // It counts from the last fall, and not from the first one.
  const shop = another();
  const falls = [0, 40, 80].map((later) => {
    town.now = NOW + later;
    return town.tally(shop, 1, 100, bob, SOFT).again;
  });
  expect(falls).toEqual([false, true, true]);
});

test("who does not get up lies there for five minutes", () => {
  const { town, bob } = start();
  const shop = another();
  town.tally(shop, 1, 100, bob, HARD);
  for (const [later, lies] of [
    [0, true],
    [299.9, true],
    [300, false],
    [301, false],
  ] as const) {
    town.now = NOW + later;
    expect(town.isFloored(shop, 1)).toBe(lies);
  }
  // A softer blow a while later helps nobody up.
  const other = another();
  town.now = NOW;
  town.tally(other, 1, 100, bob, HARD);
  town.now = NOW + 60;
  expect(town.tally(other, 1, 100, bob, SOFT)).toEqual({ down: true, again: false });
  expect(town.isFloored(other, 1)).toBe(true);
});

test("the same one pays again after 20 seconds, whoever it is that hits them", () => {
  const { town, ann, bob, harms } = start();
  for (const [ago, times] of [
    [0, 1],
    [19.95, 1],
    [20, 1],
    [20.05, 2],
  ] as const) {
    const shop = another();
    town.now = NOW;
    harms.mockClear();
    town.tally(shop, 1, 100, bob, SOFT);
    town.now = NOW + ago;
    expect(town.tally(shop, 1, 100, ann, SOFT).down).toBe(true);
    expect(harms.mock.calls.map(([who]) => who === bob)).toEqual([true, false].slice(0, times));
  }
});

test("it counts from the last time that it paid, and not from the last blow", () => {
  const { town, bob, harms } = start();
  const shop = another();
  for (const later of [0, 12, 24, 36, 48]) {
    town.now = NOW + later;
    town.tally(shop, 1, 100, bob, SOFT);
  }
  expect(harms).toHaveBeenCalledTimes(3);
});

test("nobody did it: they go down and it pays nobody, so the next one still gets paid", () => {
  const { town, bob, harms, scene, fells } = start();
  const shop = another();
  expect(town.tally(shop, 1, 100, null, HARD)).toEqual({ down: true, again: false });
  for (const spy of [harms, scene, fells]) expect(spy).not.toHaveBeenCalled();
  expect(town.isFloored(shop, 1)).toBe(true);
  // But it was their first fall.
  expect(town.tally(shop, 1, 100, bob, SOFT)).toEqual({ down: true, again: true });
  expect(harms).toHaveBeenCalledTimes(1);
});

test("two of them in one step both pay, and what glass did pays with all else of that explosion", () => {
  const { town, bob, harms, fells } = start();
  const shop = another();
  town.tally(shop, 1, 100, bob, SOFT);
  town.tally(shop, 2, 100, bob, SOFT);
  expect(harms).toHaveBeenCalledTimes(2);
  town.tally(shop, 3, 100, bob, { ...HARD, blast: true });
  town.tally(shop, 4, 100, bob, { ...SOFT, blast: true });
  expect(harms).toHaveBeenCalledTimes(2);
  expect(fells.mock.calls).toEqual([
    [bob, ...BOB_AT, "clerk"],
    [bob, ...BOB_AT, undefined],
  ]);
  expect(fells.mock.calls[0]?.[0]).toBe(bob);
});

test("of more than six hundred people it forgets them all", () => {
  const { town } = start();
  const lies = another();
  const others = another();
  let n = 0;
  const more = (times: number) => {
    for (let k = 0; k < times; k++) town.tally(others, ++n, 1, null, SOFT);
  };
  const isThere = () => town.isFloored(lies, 1);
  town.tally(lies, 1, 100, null, HARD);
  // Whatever the other tests left: after this only the last one of these is in there.
  for (let k = 0; k < 700 && isThere(); k++) more(1);
  expect(isThere()).toBe(false);
  town.tally(lies, 1, 100, null, HARD);
  more(599);
  expect(isThere()).toBe(true);
  more(1);
  expect(isThere()).toBe(false);
});

// --- Who lies there when somebody comes in ---

/** A shop that writes down who is laid on its floor. */
function floorOf(id: number) {
  const lay = vi.fn();
  return { place: { id, lay } as unknown as Inside, lay };
}

test("who went down while nobody looked lies there for whoever comes in, for what is left of it", () => {
  const { town } = start();
  const [shop, other] = [another(), another()];
  const opens = vi.spyOn(town.systems.callers, "opens").mockImplementation(() => {});
  town.remembers(shop, 3);
  town.now = NOW + 100;
  town.remembers(shop, 1);
  town.remembers(other, 9);
  const { place, lay } = floorOf(shop);
  town.opens(place);
  expect(opens.mock.calls).toEqual([[place]]);
  expect(lay.mock.calls).toEqual([
    [3, 200],
    [1, 300],
  ]);
  // Who comes from the street is known before anybody is laid down in there.
  inOrder(opens, lay);
  for (const [later, all] of [
    [
      299,
      [
        [3, 1],
        [1, 101],
      ],
    ],
    [300, [[1, 100]]],
    [400, []],
  ] as const) {
    lay.mockClear();
    town.now = NOW + later;
    town.opens(place);
    expect(lay.mock.calls).toEqual(all);
  }
  const empty = floorOf(another());
  town.opens(empty.place);
  expect(empty.lay).not.toHaveBeenCalled();
});

test("a shop is forgotten once everybody in there got up, and no sooner", () => {
  const { town } = start();
  vi.spyOn(town.systems.callers, "opens").mockImplementation(() => {});
  // The clock goes back afterwards, to see what it still knows.
  const knows = (shop: number) => {
    const { place, lay } = floorOf(shop);
    const { now } = town;
    town.now = NOW;
    town.opens(place);
    town.now = now;
    return lay.mock.calls.map(([n]) => n);
  };
  const [old, half, last] = [another(), another(), another()];
  town.remembers(old, 1);
  town.remembers(half, 2);
  town.now = NOW + 10;
  town.remembers(half, 3);
  town.now = NOW + 300;
  town.remembers(last, 4);
  expect([old, half, last].map(knows)).toEqual([[1], [2, 3], [4]]);
  town.now = NOW + 300.5;
  town.remembers(last, 5);
  expect([old, half, last].map(knows)).toEqual([[], [2, 3], [4, 5]]);
});

// --- In and out ---

test("somebody walks out of a door: who saw it, which shop and who it is", () => {
  const { town, bob } = start();
  const { callers } = town.systems;
  const leaves = vi.spyOn(callers, "leaves").mockImplementation(() => {});
  const unit = { key: "0:12" };
  const who = { who: 3, trip: 4, door: 1, haste: null } as unknown as Leaver;
  callers.sees(bob, { unit } as Inside, who);
  expect(leaves.mock.calls).toEqual([[bob, unit, who]]);
  expect(leaves.mock.calls[0]?.[0]).toBe(bob);
});

test("somebody walks in on every page where that shop is ready, and not into a station", () => {
  const { town, player } = start();
  const caller = { slot: 2, trip: 3, look: {} as Look } satisfies Caller;
  const shop = () => {
    const welcomes = vi.fn();
    return {
      own: Object.assign(Object.create(Inside.prototype), { comings: { welcomes } }),
      welcomes,
    };
  };
  const [one, two, hall] = [shop(), shop(), { comings: { welcomes: vi.fn() } }];
  const knows = vi.fn(() => one.own);
  // Those it skips stand before and between the others.
  town.guests.splice(0, 2);
  for (const more of [{}, { knows: () => null }, { knows }, { knows: () => hall }]) {
    town.guests.push(player(0, 0, more));
  }
  town.guests.push(player(0, 0, { knows: () => two.own }));
  town.welcomes(77, caller, 1);
  expect(knows.mock.calls).toEqual([[77]]);
  expect([one, two].map(({ welcomes }) => welcomes.mock.calls)).toEqual([
    [[caller, 1]],
    [[caller, 1]],
  ]);
  expect(hall.comings.welcomes).not.toHaveBeenCalled();
});

test("everybody runs out of a shop, on every page that shows one", () => {
  const { town, player } = start();
  const [one, two] = [vi.fn(), vi.fn()];
  town.guests.splice(0, 2);
  for (const more of [{ hearsOf: one }, {}, { hearsOf: two }]) town.guests.push(player(0, 0, more));
  town.runsDry(77, 5, 6);
  expect([one, two].map((spy) => spy.mock.calls)).toEqual([[[77, 5, 6]], [[77, 5, 6]]]);
});

// --- A blow in there ---

const BLOW: Shove = { vx: 5, vy: -10, hurts: false, burns: true };
/** A shop with three people in it. Every number is another one. */
function company(id = another()) {
  const people = ["clerk", "cook", "guard"].map((name, k) => ({
    ...{ a: k + 1, b: k + 5, da: k + 10, db: k + 20, down: 0 },
    look: { kind: { name } },
  }));
  const toMap = vi.fn((a: number, b: number) => [a * 100, b * 100]);
  const wayOnMap = vi.fn((da: number, db: number) => [da * 1000, db * 1000]);
  const [floor, stagger] = [vi.fn(), vi.fn()];
  const all = { id, people, toMap, wayOnMap, heightOf: () => -7, floor, stagger };
  return { place: all as unknown as Company, people, floor, stagger };
}

test("a blow, a bullet or fire: they are counted by who they are, and it shows what became of it", () => {
  const foe = { threat: 3 } as Foe;
  for (const [down, again, hurts, stays] of [
    [false, false, false, false],
    [true, false, false, false],
    [true, true, false, true],
    [true, false, true, true],
  ] as const) {
    const { town, player } = start();
    const { place } = company();
    const tally = vi.spyOn(town, "tally").mockReturnValue({ down, again });
    const shows = vi.spyOn(town, "brawled").mockImplementation(() => {});
    const remembers = vi.spyOn(town, "remembers");
    const [offends, foeIn] = [vi.fn(), vi.fn(() => foe)];
    const by = player(0, 0, { offends, foeIn });
    town.brawl(place, 1, 12.5, { ...BLOW, hurts }, by);
    expect(offends.mock.calls).toEqual([[place, 1]]);
    expect(foeIn.mock.calls).toEqual([[place]]);
    expect(tally.mock.calls).toEqual([[place.id, 1, 12.5, by, { who: "cook", hurts }]]);
    expect(tally.mock.calls[0]?.[3]).toBe(by);
    expect(shows.mock.calls).toEqual([[place, 1, down, { ...BLOW, hurts: stays }, foe]]);
    // The page of who did it has them in there already.
    expect(remembers).not.toHaveBeenCalled();
    inOrder(offends, tally, shows);
  }
});

test("somebody that no page has ready yet is nobody by name, and who has no page offends nobody", () => {
  const { town, bob } = start();
  const { place } = company();
  const tally = vi.spyOn(town, "tally");
  const shows = vi.spyOn(town, "brawled").mockImplementation(() => {});
  town.brawl(place, 8, 1, BLOW, bob);
  town.cut(place, 8, 1, BLOW, bob);
  expect(tally.mock.calls.map(([, , , , how]) => how.who)).toEqual(["", ""]);
  expect(shows.mock.calls).toEqual([
    [place, 8, false, BLOW, undefined],
    [place, 8, false, BLOW],
  ]);
});

test("glass hits them as part of an explosion, and who goes down of it lies there for all who come in", () => {
  for (const [down, again, hurts, stays] of [
    [false, false, false, false],
    [true, false, false, false],
    [true, true, false, true],
    [true, false, true, true],
  ] as const) {
    const { town, bob } = start();
    const { place } = company();
    const tally = vi.spyOn(town, "tally").mockReturnValue({ down, again });
    const shows = vi.spyOn(town, "brawled").mockImplementation(() => {});
    const remembers = vi.spyOn(town, "remembers").mockImplementation(() => {});
    town.cut(place, 2, 12.5, { ...BLOW, hurts }, bob);
    const how = { who: "guard", hurts, blast: true };
    expect(tally.mock.calls).toEqual([[place.id, 2, 12.5, bob, how]]);
    expect(tally.mock.calls[0]?.[3]).toBe(bob);
    expect(remembers.mock.calls).toEqual(down ? [[place.id, 2]] : []);
    expect(shows.mock.calls).toEqual([[place, 2, down, { ...BLOW, hurts: stays }]]);
  }
});

/** Everything that shows a blow, by name. */
function shown() {
  const all = start();
  const { town } = all;
  const { mess, systems } = town;
  const floors: number[] = [];
  const quiet = () => {};
  const splash = vi.spyOn(town, "splash").mockImplementation(quiet);
  const nick = vi.spyOn(town, "nick").mockImplementation(quiet);
  const gotUp = vi.spyOn(mess, "gotUp").mockImplementation(quiet);
  const rests = vi.spyOn(mess, "rests").mockImplementation(() => void floors.push(mess.floor));
  const winces = vi.spyOn(mess, "flinch").mockImplementation(quiet);
  const flinch = vi.spyOn(systems.ragdolls, "flinch").mockImplementation(quiet);
  mess.floor = 3;
  const calls = () =>
    Object.fromEntries(
      Object.entries({ splash, nick, gotUp, rests, winces, flinch }).map(([k, v]) => [
        k,
        v.mock.calls,
      ]),
    );
  return { ...all, floors, gotUp, rests, calls };
}
const QUIET = { splash: [], nick: [], gotUp: [], rests: [], winces: [], flinch: [] };

test("who goes down falls the way they were hit, and bleeds on the floor they lie on", () => {
  const foe = { threat: 3 } as Foe;
  for (const hurts of [true, false]) {
    const { town, floors, gotUp, rests, calls } = shown();
    const { place, people, floor, stagger } = company();
    town.brawled(place, 1, true, { ...BLOW, hurts }, foe);
    // Or there is no blood under who was down before.
    if (hurts) inOrder(floor, gotUp, rests);
    expect(floor.mock.calls).toEqual([[1, 5, -10, hurts, true, foe]]);
    expect(stagger).not.toHaveBeenCalled();
    expect(calls()).toEqual({
      ...QUIET,
      splash: [[200, 600, 5, -10, -7]],
      gotUp: [[people[1]]],
      rests: hurts ? [[people[1], 201, 598]] : [],
    });
    expect([floors, town.mess.floor]).toEqual([hurts ? [-7] : [], 3]);
  }
});

test("who stays on their feet staggers, and turns to who did it when anybody knows", () => {
  const { town, calls } = shown();
  const { place, people, floor, stagger } = company();
  town.brawled(place, 1, false, { ...BLOW, hurts: true });
  expect(stagger.mock.calls).toEqual([[1, 5, -10, null]]);
  expect(floor).not.toHaveBeenCalled();
  expect(calls()).toEqual({
    ...QUIET,
    nick: [[200, 600, 5, -10, -7]],
    winces: [[people[1]]],
    flinch: [[people[1], 200, 600, -7 + SHOP_FLOOR, 11_000, 21_000, 5, -10, place]],
  });
});

test("nothing shows of who is not in there, or lies there already", () => {
  const { town, calls } = shown();
  const { place, people, floor, stagger } = company();
  Object.assign(people[1] ?? {}, { down: 0.5 });
  for (const down of [true, false]) {
    town.brawled(place, 1, down, { ...BLOW, hurts: true });
    town.brawled(place, 8, down, { ...BLOW, hurts: true });
  }
  expect([floor.mock.calls, stagger.mock.calls, calls()]).toEqual([[], [], QUIET]);
});

test("a weapon reaches a friend only when they want that, but always yourself, and that of the police everybody", () => {
  const { town, ann, bob, player } = start();
  const officer = player(0, 0, { police: true });
  const all = () => [null, ann, bob, officer].map((by) => town.reaches(by, bob));
  expect(all()).toEqual([true, true, true, true]);
  town.friendlyFire = false;
  expect(all()).toEqual([true, false, true, true]);
});

// --- Who buys what they stole ---

const padOf = (what: Pad["what"], x = HERE.x, y = HERE.y) =>
  ({ ...{ what, name: "", slogan: "", x, y, dx: 0, dy: -1 }, crane: null }) as Pad;

/** So many people in a car. When nobody gets out it says so, or whoever waits for that waits forever. */
function crowd(count: number): Look[] {
  let [left, asked] = [count, 0];
  const list = {
    get length() {
      if (++asked > 50) throw new Error("Nobody gets out");
      return left;
    },
    shift: () => void left--,
  };
  return list as unknown as Look[];
}
/** The next one gets out. */
const oneOut = (car: Loose) => {
  car.aboard.shift();
  return null;
};

test("a car is sold: everybody gets out of it first, and it brings what they said before", () => {
  const { town, make, player } = start();
  const [car, other] = [make("merrow", { aboard: crowd(2) }), make()];
  const [one, two, three] = [player(0, 0), player(0, 0), player(0, 0)];
  town.guests.push(one, two, three);
  [one.hero.rides, two.hero.rides, three.hero.rides] = [car, other, car];
  const pad = padOf("chop");
  let price = 300.4;
  const offer = vi.spyOn(town.dealers, "offer").mockImplementation(() => ({ price }));
  const letOut = vi.spyOn(town, "letOut").mockImplementation(oneOut);
  const putOut = vi.spyOn(town, "putOut");
  const begins = vi.spyOn(town.dealers, "start").mockImplementation(() => {
    price = 1;
  });
  expect(town.sell(car, pad)).toBe(300.4);
  expect(offer.mock.calls).toEqual([[pad, car]]);
  expect(letOut.mock.calls.map(([c, danger]) => [c === car, danger])).toEqual([
    [true, true],
    [true, true],
  ]);
  expect([one, two, three].map((g) => g.hero.rides)).toEqual([null, other, null]);
  expect(putOut.mock.calls.map(([c]) => c === car)).toEqual([true]);
  expect(begins.mock.calls.map(([p, c]) => [p === pad, c === car])).toEqual([[true, true]]);
  inOrder(offer, letOut, putOut, begins);
});

test("they do not want it, or are busy with another one: then nobody gets out", () => {
  const { town, make } = start();
  const car = make("merrow", { aboard: crowd(1) });
  const pad = padOf("chop");
  const offer = vi.spyOn(town.dealers, "offer").mockReturnValue({ no: "Too dented" });
  const spies = [
    vi.spyOn(town, "letOut").mockImplementation(oneOut),
    vi.spyOn(town, "putOut"),
    vi.spyOn(town.dealers, "start"),
  ];
  expect(town.sell(car, pad)).toBe(null);
  offer.mockReturnValue({ price: 5 });
  const busy = vi.spyOn(town.dealers, "on").mockReturnValue({} as Deal);
  expect(town.sell(car, pad)).toBe(null);
  expect(busy.mock.calls).toEqual([[pad]]);
  for (const spy of spies) expect(spy).not.toHaveBeenCalled();
});

test("two of the same car in one step: the second brings less, and not on the same mat", () => {
  const { town, make } = start();
  const [one, two] = [make(), make()];
  const [pad, other] = [padOf("press"), padOf("press")];
  expect([town.sell(one, pad), town.sell(two, pad), town.sell(two, other)]).toEqual([90, null, 70]);
  expect(town.dealers.deals.map((d) => [d.pad === pad, d.car === one])).toEqual([
    [true, true],
    [false, false],
  ]);
});

/** Something in a yard of this city that somebody pays for. */
const yard = (() => {
  const pays = new Set([SPOT.pallet, SPOT.spool, SPOT.tyres, SPOT.barrel, SPOT.crate]);
  for (const [i, { spotKind }] of city.islands.entries()) {
    const at = [...spotKind.keys()].filter((s) => pays.has(spotKind[s] as number));
    if (at.length > 1) return at.slice(0, 2).map((s) => `spot:${i}:${s}`);
  }
  throw new Error("Nothing to steal in this city");
})();

/** Things in a yard, and a flatbed so many metres from them. */
function loads(dx = 1, dy = 1, more: Partial<Loose> = {}) {
  const all = start();
  const truck = all.make("flatbed", { x: dx, y: dy, ...more });
  // At nothing, so a distance is exactly what it says.
  const [thing, next] = yard.map((key) => ({ key, x: 0, y: 0 }) as Kerb) as [Kerb, Kerb];
  const crime = vi.spyOn(all.police, "crime").mockImplementation(() => {});
  const take = vi.spyOn(all.town.stands, "take");
  return { ...all, truck, thing, next, crime, take };
}

test("a thing out of a yard goes on the truck, once, and the police mind when they see it", () => {
  const { town, bob, truck, thing, next, crime, take } = loads();
  expect(town.loadsUp(bob, thing, truck)).toBe(true);
  expect(truck.load).toBe(1);
  expect(take.mock.calls).toEqual([[thing.key, 0, 0]]);
  expect(crime.mock.calls).toEqual([[bob, "theft", 0, 0]]);
  expect(crime.mock.calls[0]?.[0]).toBe(bob);
  // It is gone from there now, and the next one is not.
  expect([town.loadsUp(bob, thing, truck), truck.load]).toEqual([false, 1]);
  expect([town.loadsUp(bob, next, truck), truck.load]).toEqual([true, 2]);
  expect([take.mock.calls.length, crime.mock.calls.length]).toEqual([2, 2]);
});

test("where it was is told by its place, and not by that of the truck", () => {
  const { town, bob, truck, thing, crime, take } = loads(5, 9);
  Object.assign(thing, { x: 2, y: 3 });
  town.loadsUp(bob, thing, truck);
  expect(take.mock.calls).toEqual([[thing.key, 2, 3]]);
  expect(crime.mock.calls).toEqual([[bob, "theft", 2, 3]]);
});

test("the truck has to stand close by", () => {
  const most = TRUCK_NEAR * 1.3;
  for (const [dx, dy, goes] of [
    [most - 0.01, 0, true],
    [most, 0, false],
    [0, most - 0.01, true],
    [0, most, false],
    [-12, -13, true],
    [-13, -13, false],
  ] as const) {
    const { town, bob, truck, thing } = loads(dx, dy);
    expect(town.loadsUp(bob, thing, truck)).toBe(goes);
  }
  // From the thing to the truck, wherever on the map that is.
  const { town, bob, truck, thing } = loads(1010, 1010);
  Object.assign(thing, { x: 1000, y: 1000 });
  expect(town.loadsUp(bob, thing, truck)).toBe(true);
});

test("a full truck, one of somebody else, or a thing that nobody pays for: nothing happens", () => {
  const nobodys = { key: "spot:0:99999999" };
  for (const [more, other] of [
    [{ load: 8 }, {}],
    [{ driven: true }, {}],
    [{ aboard: [{}] as Look[] }, {}],
    [{}, nobodys],
  ] as const) {
    const { town, bob, truck, thing, crime, take } = loads(1, 1, more as Partial<Loose>);
    const before = truck.load;
    expect(town.loadsUp(bob, { ...thing, ...other }, truck)).toBe(false);
    expect(truck.load).toBe(before);
    for (const spy of [crime, take]) expect(spy).not.toHaveBeenCalled();
  }
  const { town, bob, truck, thing } = loads(1, 1, { load: 7 });
  expect([town.loadsUp(bob, thing, truck), truck.load]).toEqual([true, 8]);
});

test("what is on a truck is sold, to the cent, and they keep the truck", () => {
  const { town, make } = start();
  const [car, pad] = [make("flatbed", { load: 3 }), padOf("loads")];
  const asks = vi.spyOn(town.dealers, "loadOf").mockReturnValue(null);
  expect([town.unloads(car, pad), car.load]).toEqual([null, 3]);
  asks.mockReturnValue(300.4);
  expect([town.unloads(car, pad), car.load]).toEqual([300.4, 0]);
  expect(asks.mock.calls).toEqual([
    [pad, car],
    [pad, car],
  ]);
  expect(town.loose).toContain(car);
});

test("what is done is gone, and a press shakes who stands close to it", () => {
  const { town, make, player } = start();
  const [ship, one, shed, two] = [make(), make(), make(), make()];
  const near = padOf("press", 0, 0);
  const far = padOf("press", 1000, 1000);
  town.guests.length = 0;
  const at = (x: number, y: number) => {
    const g = player(0, 0);
    Object.assign(g.hero, { x, y });
    town.guests.push(g);
  };
  // Who is too far off stands before who is not. Two of them are right on the line.
  for (const [x, y] of [
    ...([[25, 0] as const, [24.9, 0] as const, [0, -25] as const, [0, -24.9] as const] as const),
    ...([[1010, 990] as const, [500, 500] as const] as const),
  ]) {
    at(x, y);
  }
  // The second one shook more than that already.
  Object.assign(town.guests[1] ?? {}, { shake: 1 });
  const done = [
    { car: ship, pad: padOf("export", 0, 0) },
    { car: one, pad: near },
    { car: shed, pad: padOf("loads", 500, 500) },
    { car: two, pad: far },
  ].map((d) => ({ ...d, t: 9, gap: 1 }));
  const step = vi.spyOn(town.dealers, "step").mockReturnValue(done);
  const remove = vi.spyOn(town, "remove");
  const flash = vi.spyOn(town, "flash").mockImplementation(() => {});
  town.trade();
  expect(step.mock.calls).toEqual([[STEP]]);
  expect(remove.mock.calls.map(([car]) => car.id)).toEqual([ship.id, one.id, shed.id, two.id]);
  expect(town.loose).toEqual([]);
  expect(flash.mock.calls).toEqual([
    ["glass", 0, 0, 2],
    ["glass", 1000, 1000, 2],
  ]);
  expect(town.guests.map((g) => g.shake)).toEqual([0, 0.4, 0, 0.4, 0.4, 0]);
});
