/**
 * Shots and explosions, on the town alone: how far one reaches, what it does to all that stands there, and who gets the blame. All of that is
 * made by hand and stands right before or right behind the point where it begins to count. How something with springs flies is in
 * `drive/heft.test.ts`: here the same is done to a copy, and the town has to come to the same.
 */
import { expect, test, vi } from "vitest";
import { hang, STEP } from "../../drive/car";
import { blast } from "../../drive/heft";
import { CARGO, type Rgb, TRAMCAR, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Body } from "../../traffic/body";
import type { Walker } from "../../traffic/walker";
import { type Bang, BOOM, bangOf } from "../bang";
import type { Guest } from "../guest";
import type { Kerb } from "../kerb";
import type { Loose } from "../loose";
import { policeTown } from "../testpolice";
import { PLAIN, testSpot } from "../testspot";
import { CHAIN } from "./rubble";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const RED: Rgb = [200, 60, 50];
/** Where it goes off. Whole numbers, so something can stand exactly as far away as it reaches. */
const AT = { x: 1000, y: 500, h: 0 };
/** Nothing looks along the map, or half of the sums would be about nothing. */
const TURNS = [0.6, 2.2, -1.9];
const BANG: Bang = { wrecks: 4, pushes: 8, spreads: false, pays: 0 };
const near6 = (n: number) => expect.closeTo(n, 6);
const [MERROW, TANK, VAN, BIKE, BOAT, SHIP] = [
  ...["merrow", "army-tank", "patrol-van", "gravelgrin", "splashback", "debtor"],
] as [string, string, string, string, string, string];
const BOX = CARGO[0]?.name as string;

/** So many metres from the bang, in that direction of the map. */
const away = (far: number, dir = 0) => ({
  x: AT.x + Math.cos(dir) * far,
  y: AT.y + Math.sin(dir) * far,
});

/** One for all tests: with a new one for each, the spies on them keep more alive than there is room for. */
const TOWN = policeTown(city, testSpot(city));

/** Somebody who plays, and only what a bang asks of them. */
const guest = (more: object = {}) =>
  ({
    ...{ shop: 0, hero: { x: 0, y: 0, car: null, rides: null } },
    ...{ blasted: vi.fn(), quake: vi.fn() },
    ...more,
  }) as unknown as Guest;
/** Somebody else, who had to do with a car before. */
const OTHER = guest();

/** Nobody around, and a town that writes down what it is asked. It is as new every time. */
function start() {
  vi.restoreAllMocks();
  const { town, flow, police } = TOWN;
  const me = guest();
  const other = guest();
  Object.assign(town, { now: 50, friendlyFire: true, lastBang: null });
  Object.assign(town, { banged: Number.NEGATIVE_INFINITY, lastTram: -9 });
  town.loose.length = 0;
  town.systems.fire.all.length = 0;
  town.chains.clear();
  town.guests.splice(0, 9, me);
  flow.bodies = [];
  flow.people.walkers.length = 0;
  const kerbs: Kerb[] = [];
  const nothing = () => {};
  const { people } = flow;
  const spies = {
    show: vi.spyOn(town, "show").mockImplementation(nothing),
    roundOf: vi.spyOn(town, "roundOf").mockReturnValue({ kerbs } as never),
    unpark: vi.spyOn(town, "unpark").mockReturnValue(null as never),
    outOfTraffic: vi.spyOn(town, "outOfTraffic").mockReturnValue(null),
    derail: vi.spyOn(town, "derail").mockReturnValue([]),
    kindle: vi.spyOn(town.systems.fire, "kindle").mockImplementation(nothing),
    wrecks: vi.spyOn(town.systems.drivein, "wrecks").mockImplementation(nothing),
    fells: vi.spyOn(town, "fells").mockImplementation(nothing),
    flee: vi.spyOn(town, "flee").mockImplementation(nothing),
    harms: vi.spyOn(town, "harms").mockImplementation(nothing),
    spares: vi.spyOn(town, "spares").mockReturnValue(false),
    takes: vi.spyOn(town.stands, "take").mockImplementation(nothing),
    shatters: vi.spyOn(town.systems.glass, "blast").mockImplementation(nothing),
    lights: vi.spyOn(town.systems.glass, "lights").mockImplementation(nothing),
    spreads: vi.spyOn(town.systems.fire.spread, "light").mockImplementation(nothing),
    oil: vi.spyOn(town.systems.oil, "light").mockImplementation(nothing as never),
    holed: vi.spyOn(town.systems.ships.spills, "hit").mockImplementation(nothing),
    ignite: vi.spyOn(town.mess, "ignite").mockImplementation(nothing),
    loud: vi.spyOn(town.systems.callers, "loud").mockImplementation(nothing),
    bares: vi.spyOn(police, "bares").mockImplementation(nothing),
    crime: vi.spyOn(police, "crime").mockImplementation(nothing),
    owns: vi.spyOn(police, "owns").mockReturnValue(false),
    provoked: vi.spyOn(police, "provoked").mockImplementation(nothing),
    alarm: vi.spyOn(people, "alarm").mockImplementation(nothing),
    hit: vi.spyOn(people, "hit").mockReturnValue(false),
    join: vi.spyOn(people, "join").mockReturnValue(null),
  };
  /** A car without anybody in it, that stands so far from the bang. */
  const make = (name: string, far = 0, dir = 0.6, more: Partial<Loose> = {}): Loose => {
    const car = town.free(vehicleOf(name), RED, 0.5, AT.x, AT.y, dir);
    const still = { vx: 0, vy: 0, spin: 0, h: 0, vh: 0 };
    return Object.assign(car, still, { driven: false, aboard: [], by: null }, away(far), more);
  };
  /** Somebody on the street. */
  const walks = (far: number, dir = 0, more: object = {}): Walker => {
    // Each of them is angry at somebody who has nothing to do with it.
    const own = { state: "walk", hurt: false, kind: { name: "clerk" }, foe: OTHER };
    const w = { ...away(far, dir), ...own, ...more };
    people.walkers.push(w as unknown as Walker);
    return w as unknown as Walker;
  };
  /** What stands on the street, on a line to the right of the bang. */
  const stands = (far: number, more: Partial<Kerb>, dir = 0): Kerb => {
    const k = { key: `thing:${kerbs.length}`, ...away(far, dir), h: 0.2, ...more } as Kerb;
    kerbs.push(k);
    return k;
  };
  /** One step of a car that is broken: `burn` is only asked by the town itself. */
  const burns = (car: Loose) => (town as unknown as { burn(c: Loose): void }).burn(car);
  return { town, flow, me, other, kerbs, ...spies, make, walks, stands, burns };
}

// --- A shot ---

test("a shot: the police and the shops hear who it was, and everybody runs from it", () => {
  const { town, me, bares, crime, loud, alarm } = start();
  town.bang(3, 4, me);
  expect(crime.mock.calls).toEqual([[me, "shots", 3, 4]]);
  expect(loud.mock.calls).toEqual([[me, 0, 3, 4]]);
  expect(alarm.mock.calls).toEqual([[3, 4, 26, 3.4, "shot", me]]);
  expect(town.lastBang).toEqual({ x: 3, y: 4, at: 50 });
  expect(bares).not.toHaveBeenCalled();
});

test("out of a shop whoever shoots shows themselves, and of a shot by nobody only the noise is left", () => {
  const { town, bares, crime, loud, alarm } = start();
  const inside = guest({ shop: 7 });
  town.bang(3, 4, inside);
  expect(bares.mock.calls).toEqual([[inside]]);
  // On the street of the shop, and not in there.
  expect(loud).toHaveBeenLastCalledWith(inside, 0, 3, 4);
  for (const spy of [bares, crime, loud, alarm]) spy.mockClear();
  town.now = 60;
  town.bang(5, 6);
  expect([bares.mock.calls, loud.mock.calls]).toEqual([[], []]);
  expect(crime.mock.calls).toEqual([[null, "shots", 5, 6]]);
  expect(alarm.mock.calls).toEqual([[5, 6, 26, 3.4, "shot", null]]);
});

test("a whole burst is one fright, but the police count every shot of it", () => {
  const { town, me, crime, loud, alarm } = start();
  const at = (now: number) => {
    town.now = now;
    town.bang(now, 4, me);
    return alarm.mock.calls.length;
  };
  // Those that scare nobody do not make the next one wait.
  expect([at(50), at(50.24), at(50.26), at(50.4), at(50.52)]).toEqual([1, 1, 2, 2, 3]);
  expect([crime.mock.calls.length, loud.mock.calls.length]).toEqual([5, 5]);
  at(50.6);
  expect(alarm).toHaveBeenCalledTimes(3);
  expect(town.lastBang).toEqual({ x: 50.6, y: 4, at: 50.6 });
  // Exactly a quarter of a second later is another one.
  expect([at(60), at(60.25)]).toEqual([4, 5]);
  // Whoever could call the police still stands there when they hear of it: only then everybody runs.
  const [calls, runs] = [crime, alarm].map((s) => s.mock.invocationCallOrder.at(-1) as number);
  expect(calls).toBeLessThan(runs as number);
});

// --- Between the walls of a shop ---

test("a rocket in a shop: everybody in there feels it, and nobody else", () => {
  const { town, show } = start();
  const [street, mate, by] = [guest(), guest({ shop: 7 }), guest({ shop: 7 })];
  town.guests.splice(0, 9, street, mate, by);
  const tears = vi.spyOn(town, "tears").mockImplementation(() => {});
  town.boom(3, 4, 0.5, 7, by);
  expect(show.mock.calls).toEqual([[{ kind: "blast", x: 3, y: 4, h: 0.5, size: BOOM }]]);
  expect(street.blasted).not.toHaveBeenCalled();
  for (const g of [mate, by]) {
    expect(vi.mocked(g.blasted).mock.calls).toEqual([[3, 4, BOOM, null, 7]]);
  }
  // Only the page of who did it knows who stands there.
  expect(vi.mocked(by.quake).mock.calls).toEqual([[3, 4, BOOM]]);
  expect(mate.quake).not.toHaveBeenCalled();
  expect(tears.mock.calls).toEqual([[3, 4, 0.5, 7, BOOM, by]]);
});

test("a smaller one comes with stars, and without friendly fire it only hurts who did it", () => {
  const { town, show } = start();
  const [mate, by] = [guest({ shop: 7 }), guest({ shop: 7 })];
  town.guests.splice(0, 9, mate, by);
  town.friendlyFire = false;
  const tears = vi.spyOn(town, "tears").mockImplementation(() => {});
  town.boom(3, 4, 0.5, 7, by, 6.9);
  const seen = { x: 3, y: 4, h: 0.5, size: 6.9 };
  expect(show.mock.calls).toEqual([[{ kind: "blast", ...seen }], [{ kind: "party", ...seen }]]);
  expect(mate.blasted).not.toHaveBeenCalled();
  expect(vi.mocked(by.blasted).mock.calls).toEqual([[3, 4, 6.9, null, 7]]);
  expect(vi.mocked(by.quake).mock.calls).toEqual([[3, 4, 6.9]]);
  // Nobody did it: then it hurts everybody.
  town.boom(3, 4, 0.5, 7, null);
  expect(mate.blasted).toHaveBeenCalledTimes(1);
  expect(tears).toHaveBeenLastCalledWith(3, 4, 0.5, 7, BOOM, null);
});

test("what that does to the shop: the glass flies, and then what stands there breaks", () => {
  const { town, me, shatters, wrecks } = start();
  town.tears(3, 4, 0.5, 7, 6, me);
  expect(shatters.mock.calls).toEqual([[3, 4, 7, 6, me]]);
  expect(wrecks.mock.calls).toEqual([[3, 4, 0.5, 7, 6, me]]);
  const [glass, walls] = [shatters, wrecks].map((s) => s.mock.invocationCallOrder[0] as number);
  expect(glass).toBeLessThan(walls as number);
  town.tears(3, 4, 0.5, 7, 6, null);
  expect([shatters.mock.lastCall?.[4], wrecks.mock.lastCall?.[5]]).toEqual([null, null]);
});

// --- An explosion on the street: who sees and feels it ---

test("everybody sees how big it is, and what exploded or whose rocket it was", () => {
  const { town, me, make, show } = start();
  const car = make(MERROW);
  const seen = { kind: "blast", ...AT, h: 0.4, size: 8 };
  for (const [by, what, says] of [
    [me, car, [seen, car, undefined]],
    [me, null, [seen, undefined, me]],
    [null, null, [seen, undefined, undefined]],
  ] as const) {
    show.mockClear();
    town.burst({ ...AT, h: 0.4 }, BANG, by, what);
    expect(show.mock.calls).toEqual([says]);
  }
});

test("without friendly fire a rocket only hurts who shot it, and a car that explodes hurts everybody", () => {
  const { town, me, other, make } = start();
  town.guests.splice(0, 9, other, me);
  const car = make(MERROW);
  const felt = (by: Guest | null, what: Loose | null) => {
    for (const g of [other, me]) vi.mocked(g.blasted).mockClear();
    town.burst(AT, BANG, by, what);
    return [other, me].map((g) => vi.mocked(g.blasted).mock.calls);
  };
  const [rocket, wreck] = [[[AT.x, AT.y, 8, null]], [[AT.x, AT.y, 8, car]]];
  expect(felt(me, null)).toEqual([rocket, rocket]);
  town.friendlyFire = false;
  expect(felt(me, null)).toEqual([[], rocket]);
  expect(felt(null, null)).toEqual([rocket, rocket]);
  expect(felt(me, car)).toEqual([wreck, wreck]);
  // The rules of the players do not count for the army.
  expect(felt(guest({ police: true }), null)).toEqual([rocket, rocket]);
});

test("who hears it runs, further off when it is big, and the police hear who it was", () => {
  const { town, me, alarm, crime } = start();
  for (const [pushes, far] of [
    [8, 26],
    [10.8, 26],
    [20, 48],
  ] as const) {
    town.burst(AT, { ...BANG, pushes }, me, null);
    expect(alarm).toHaveBeenLastCalledWith(AT.x, AT.y, near6(far), 3.4);
  }
  expect(crime.mock.calls).toEqual([1, 2, 3].map(() => [me, "blast", AT.x, AT.y]));
  // Here everybody runs first, so who runs does not call the police.
  const [runs, calls] = [alarm, crime].map((s) => s.mock.invocationCallOrder[0] as number);
  expect(runs).toBeLessThan(calls as number);
});

test("it pays for the car that exploded by its model, and a rocket by itself, when it pays at all", () => {
  const { town, me, make, harms } = start();
  const car = make(MERROW);
  town.burst(AT, BANG, me, car);
  expect(harms).not.toHaveBeenCalled();
  town.burst(AT, { ...BANG, pays: 1 }, me, car);
  town.burst(AT, { ...BANG, pays: 350 }, null, null);
  expect(harms.mock.calls).toEqual([
    [me, { what: "wreck:merrow", much: 1 }, AT.x, AT.y],
    [null, { what: "blast", much: 350 }, AT.x, AT.y],
  ]);
});

test("only who did it gets the blame for all of it, and when nobody did, nobody does. Never who had that car before", () => {
  const all = start();
  const { town, me, flow, make, walks, hit, owns } = all;
  hit.mockReturnValue(true);
  owns.mockReturnValue(true);
  const car = make(MERROW, 0, 0.6, { by: OTHER });
  const [ship, next] = [make(SHIP, 1, 0.6, { by: OTHER }), make(MERROW, 2, 0.6, { by: OTHER })];
  walks(2);
  for (const what of [car, null]) {
    for (const by of [me, null]) {
      vi.clearAllMocks();
      flow.bodies = [tram(1)];
      town.chains.clear();
      Object.assign(next, { damage: 0, by: OTHER });
      town.burst(AT, { ...BANG, pays: 350 }, by, what);
      const { derail, holed, oil, provoked, fells, shatters, wrecks, lights, crime, harms } = all;
      expect({
        ...{ tram: derail.mock.calls[0]?.[1], ship: holed.mock.calls[0]?.[4] },
        ...{ oil: oil.mock.calls[0]?.[3], police: provoked.mock.calls[0]?.[0] },
        ...{ person: fells.mock.calls[0]?.[0], glass: shatters.mock.calls[0]?.[4] },
        ...{ walls: wrecks.mock.calls[0]?.[5], fire: lights.mock.calls[0]?.[4] },
        ...{ crime: crime.mock.calls[0]?.[0], money: harms.mock.calls[0]?.[0] },
        ...{ next: next.by, chains: [...town.chains.keys()] },
      }).toEqual({
        ...{ tram: by, ship: by, oil: by, police: by, person: by, glass: by, walls: by },
        ...{ fire: by, crime: by, money: by, next: by ?? OTHER, chains: by ? [by] : [] },
      });
      // One bang is told once, however many cars there are. Only the police get angry for each of theirs.
      for (const spy of [derail, holed, oil, fells, shatters, wrecks, lights, crime, harms]) {
        expect(spy).toHaveBeenCalledTimes(1);
      }
      expect(provoked).toHaveBeenCalledTimes(what === car ? 1 : 2);
      // What is gone itself still is of whoever had it.
      expect([car.by, ship.by]).toEqual([what === car || by === null ? OTHER : by, OTHER]);
      Object.assign(car, { by: OTHER });
    }
  }
});

test("for a while what explodes after it is theirs too, and nobody's bang leaves no such row", () => {
  const { town, me } = start();
  town.burst(AT, BANG, null, null);
  expect(town.chains.size).toBe(0);
  town.burst(AT, BANG, me, null);
  expect([...town.chains]).toEqual([[me, 50 + CHAIN]]);
  // Every bang makes it longer.
  town.now = 51;
  town.burst(AT, BANG, me, null);
  expect([...town.chains]).toEqual([[me, 51 + CHAIN]]);
});

test("the shops round it: glass, what stands there and then fire. From a bridge only what is as high breaks", () => {
  const { town, me, make, shatters, wrecks, lights } = start();
  const car = make(MERROW);
  const tries = (h: number, what: Loose | null) => {
    for (const spy of [shatters, wrecks, lights]) spy.mockClear();
    town.burst({ ...AT, h }, BANG, me, what);
    expect(wrecks.mock.calls).toEqual([[AT.x, AT.y, h, 0, 8, me]]);
    const low = shatters.mock.calls.length > 0;
    expect(shatters.mock.calls).toEqual(low ? [[AT.x, AT.y, 0, 8, me, what !== null]] : []);
    expect(lights.mock.calls).toEqual(low ? [[AT.x, AT.y, h, 4, me]] : []);
    return low;
  };
  expect([-1.6, -1.5, 0, 1.5, 1.6].map((h) => tries(h, null))).toEqual([
    ...[false, true, true, true, false],
  ]);
  expect(tries(0, car)).toBe(true);
  const [glass, walls, fire] = [shatters, wrecks, lights].map(
    (s) => s.mock.invocationCallOrder[0] as number,
  ) as [number, number, number];
  expect([glass < walls, walls < fire]).toEqual([true, true]);
});

test("it lights oil on the water, also from the deck of a ship, and a small one a bit further than it wrecks", () => {
  const { town, me, oil } = start();
  const tries = (h: number, wrecks = 4) => {
    oil.mockClear();
    town.burst({ ...AT, h }, { ...BANG, wrecks }, me, null);
    return oil.mock.calls;
  };
  const lit = [[AT.x, AT.y, 4, me]];
  expect([-9, -8.9, 8.9, 9].map((h) => tries(h))).toEqual([[], lit, lit, []]);
  expect(tries(0, 1)).toEqual([[AT.x, AT.y, 1.5, me]]);
});

// --- What stands on the street ---

test("parked cars come loose, as far as it pushes", () => {
  const { town, stands, unpark, roundOf } = start();
  stands(8.01, { what: "car" });
  const [last, first] = [stands(8, { what: "car" }), stands(2, { what: "car" })];
  town.burst(AT, BANG, null, null);
  expect(unpark.mock.calls).toEqual([[last], [first]]);
  expect(roundOf.mock.calls).toEqual([[AT.x, AT.y, 8]]);
});

test("a tree burns when it is close, up to a third further than it wrecks", () => {
  const { town, stands, kindle, unpark, takes } = start();
  stands(5.21, { what: "tree" });
  const tree = stands(5.19, { what: "tree" });
  town.burst(AT, BANG, null, null);
  expect(kindle.mock.calls).toEqual([[tree, null]]);
  expect([unpark.mock.calls, takes.mock.calls]).toEqual([[], []]);
});

test("what stands loose is gone, a lamp falls away from the bang, and a block stays", () => {
  for (const dir of TURNS) {
    const { town, stands, kindle, unpark, takes, show } = start();
    stands(3, { what: "block", pole: true });
    stands(8.01, { what: "loose", pole: true });
    const bin = stands(3, { what: "loose" }, dir);
    const lamp = stands(7.9, { what: "loose", pole: true }, dir);
    town.burst(AT, BANG, null, null);
    expect(takes.mock.calls).toEqual([bin, lamp].map((k) => [k.key, k.x, k.y]));
    const falls = { vx: near6(Math.cos(dir)), vy: near6(Math.sin(dir)) };
    const { x, y } = lamp;
    expect(show.mock.calls.slice(1)).toEqual([[{ kind: "topple", x, y, h: 0.2, ...falls }]]);
    expect([kindle.mock.calls, unpark.mock.calls]).toEqual([[], []]);
  }
});

test("a lamp right on the spot falls to no side, and where nobody looks nothing stands", () => {
  const { town, stands, show, roundOf } = start();
  stands(0, { what: "loose", pole: true });
  town.burst(AT, BANG, null, null);
  expect(show.mock.lastCall?.[0]).toMatchObject({ kind: "topple", vx: 0, vy: 0 });
  show.mockClear();
  roundOf.mockReturnValue(null);
  town.burst(AT, BANG, null, null);
  expect(show).toHaveBeenCalledTimes(1);
});

// --- The traffic ---

const drivesBy = (far: number, more: object = {}) => {
  const b = { kind: "car", vehicle: vehicleOf(MERROW), h: 0, ...away(far), ...more };
  return b as unknown as Body;
};

test("the traffic comes loose before it reaches the end of the push, and only what is about as high", () => {
  const { town, flow, outOfTraffic, derail } = start();
  const tries = (b: Body, h = 0) => {
    // Behind each of them comes one that always goes: nobody ends the list.
    const next = drivesBy(1, { h });
    flow.bodies = [b, next];
    outOfTraffic.mockClear();
    // Whoever comes loose is out of the list at once.
    outOfTraffic.mockImplementation((o) => {
      flow.bodies.splice(flow.bodies.indexOf(o), 1);
      return null;
    });
    town.burst({ ...AT, h }, BANG, null, null);
    expect(outOfTraffic.mock.lastCall).toEqual([next]);
    return outOfTraffic.mock.calls.length === 2;
  };
  expect([7.99, 8].map((far) => tries(drivesBy(far)))).toEqual([true, false]);
  expect([-4.1, -4, 4, 4.1].map((h) => tries(drivesBy(2, { h: h + 6 }), 6))).toEqual([
    ...[false, true, true, false],
  ]);
  expect(tries(drivesBy(2, { vehicle: undefined }))).toBe(false);
  expect(derail).not.toHaveBeenCalled();
});

/** A tram of thirty metres along the map. The bang is so far from its side, and so far from its middle. */
const tram = (aside: number, along = 0) => {
  const at = { x: AT.x + along, y: AT.y + 1.2 + aside };
  const locate = (s: number, out: object) => Object.assign(out, { x: at.x + s, y: at.y });
  return drivesBy(0, { ...at, kind: "tram", long: 30, wide: 2.4, s: 0, v: 0, locate });
};

test("a tram only leaves its rails when the fire is right beside one of its cars, or when it is a big one", () => {
  const { town, me, flow, outOfTraffic, derail } = start();
  const tries = (b: Body, bang: Bang = BANG) => {
    const next = drivesBy(1);
    flow.bodies = [b, next];
    for (const spy of [derail, outOfTraffic]) spy.mockClear();
    town.burst(AT, bang, me, null);
    expect(outOfTraffic.mock.calls).toEqual([[next]]);
    expect(derail.mock.calls).toEqual(derail.mock.calls.length > 0 ? [[b, me]] : []);
    return derail.mock.calls.length > 0;
  };
  expect([3.99, 4.01].map((far) => tries(tram(far)))).toEqual([true, false]);
  // Only the first or the last of its three cars is that close.
  expect([-18, 18].map((along) => tries(tram(3, along)))).toEqual([true, true]);
  expect([-19.1, 19.1].map((along) => tries(tram(3, along)))).toEqual([false, false]);
  const big = { ...BANG, pushes: 10, spreads: true };
  expect([7.99, 8.01].map((far) => tries(tram(far), big))).toEqual([true, false]);
});

test("what was parked or drove by flies along with the rest: it comes loose first", () => {
  const { town, flow, stands, make, unpark, outOfTraffic } = start();
  const out: Loose[] = [];
  const comes = () => {
    const car = make(MERROW, 2);
    out.push(car);
    return car;
  };
  unpark.mockImplementation(comes);
  outOfTraffic.mockImplementation(comes);
  stands(2, { what: "car" });
  flow.bodies = [drivesBy(2)];
  town.burst(AT, BANG, null, null);
  expect(out.map((c) => c.damage)).toEqual([100, 100]);
});

// --- Loose cars: how they fly ---

/** What a car does after a bang. */
const flies = ({ vx, vy, vh, spin, heft }: Loose) => ({ vx, vy, vh, spin, heft });

test("what has springs goes up as its springs say, and does not spin by itself", () => {
  for (const dir of TURNS) {
    const { town, make } = start();
    const car = make(MERROW, 5, dir, away(5, dir + 1));
    const own = { ...car };
    expect(blast(own, AT.x, AT.y, 8)).toBe(true);
    town.burst(AT, BANG, null, null);
    expect(car.heft).not.toBeNull();
    expect(flies(car)).toEqual(flies(own));
  }
});

test("what has none slides away: the closer and the lighter the faster, but never faster than twelve", () => {
  for (const dir of TURNS) {
    for (const [far, mass, force] of [
      [6, 12000, (0.25 * 16 * 1500) / 12000 + 1],
      [2, 12000, (0.75 * 16 * 1500) / 12000 + 1],
      [2, 200, 12],
    ] as const) {
      const { town, make } = start();
      const at = away(far, dir);
      const bike = make(BIKE, 0, dir, { ...at, mass, vx: 1, vy: 2, spin: 0.5, dice: 0.8 });
      town.burst(AT, BANG, null, null);
      expect(bike.heft).toBeNull();
      expect(bike.vx).toBeCloseTo(1 + Math.cos(dir) * force, 6);
      expect(bike.vy).toBeCloseTo(2 + Math.sin(dir) * force, 6);
      expect(bike.spin).toBeCloseTo(0.5 + 0.3 * 6, 9);
    }
  }
});

test("of something long the end can be close by, and what is further away stays as it is", () => {
  const { town, make } = start();
  const tries = (far: number, long: number) => {
    town.loose.length = 0;
    const car = make(MERROW, far, 0.6, { long });
    // One that is too far away does not end the list.
    const next = make(MERROW, 1);
    town.burst(AT, BANG, null, null);
    expect(next.damage).toBe(100);
    return [car.damage, car.heft !== null];
  };
  const [stays, slides] = [
    [0, false],
    [30, true],
  ];
  expect([tries(7.99, 4), tries(8.01, 4)]).toEqual([slides, stays]);
  // Exactly there it still counts, and exactly where the wrecks end it is none.
  expect([tries(8, 4), tries(4, 4)]).toEqual([slides, slides]);
  expect([tries(11.49, 12), tries(11.51, 12)]).toEqual([[30, expect.any(Boolean)], stays]);
  // Its end is within what it wrecks, and its middle is not.
  expect(tries(7.49, 12)[0]).toBe(100);
  expect(tries(7.51, 12)[0]).toBe(30);
});

test("what exploded itself does not fly, and a ship only gets a hole", () => {
  const { town, me, make, holed } = start();
  const [car, ship, next] = [make(MERROW, 1), make(SHIP, 1), make(MERROW, 1)];
  town.burst(AT, BANG, me, car);
  expect([car.damage, car.heft, car.by]).toEqual([0, null, null]);
  expect(holed.mock.calls).toEqual([[ship, AT.x, AT.y, BANG, me]]);
  expect([ship.damage, ship.vx, ship.fuse]).toEqual([0, 0, Infinity]);
  expect(next.damage).toBe(100);
});

// --- Loose cars: what breaks ---

test("close by it is a wreck, and those further off explode later, one after the other", () => {
  const { town, me, make } = start();
  const tries = (far: number, more: Partial<Loose> = {}, by: Guest | null = me) => {
    town.loose.length = 0;
    const car = make(MERROW, far, 0.6, { dice: 0.25, ...more });
    town.burst(AT, BANG, by, null);
    return [car.damage, car.fuse, car.by];
  };
  expect(tries(3.99)).toEqual([100, near6(0.4 + 3.99 / 40 + 0.15), me]);
  expect(tries(2)).toEqual([100, near6(0.4 + 0.05 + 0.15), me]);
  // Right on the spot, and with its end there.
  expect(tries(0.2)).toEqual([100, near6(0.4 + 0.005 + 0.15), me]);
  expect(tries(3, { long: 12 })).toEqual([100, near6(0.4 + 0.15), me]);
  expect(tries(4.01)).toEqual([30, Infinity, me]);
  // It was about to go already. Who does it now has done it, whoever broke it before.
  expect(tries(2, { fuse: 0.1, damage: 90, by: OTHER })).toEqual([100, 0.1, me]);
  expect(tries(2, { by: OTHER }, null)).toEqual([100, near6(0.6), OTHER]);
});

test("further away it only gets dents, and never begins to burn. Who broke it before keeps the blame", () => {
  const { town, me, make } = start();
  const tries = (name: string, more: Partial<Loose> = {}) => {
    town.loose.length = 0;
    const car = make(name, 6, 0.6, more);
    town.burst(AT, BANG, me, null);
    expect(car.fuse).toBe(Infinity);
    return [car.damage, car.by];
  };
  expect(tries(MERROW)).toEqual([30, me]);
  expect(tries(MERROW, { damage: 53 })).toEqual([83, me]);
  expect(tries(MERROW, { damage: 60, by: OTHER })).toEqual([84, OTHER]);
  expect(tries(MERROW, { damage: 90 })).toEqual([90, me]);
  // What gets through its armour.
  expect(tries(VAN)).toEqual([15, me]);
  expect(tries(TANK)).toEqual([near6(4.8), me]);
});

test("a big one sets all of that on fire, and it explodes somewhere else a moment later", () => {
  const big = { ...BANG, spreads: true };
  const { town, me, make } = start();
  const tries = (name: string, more: Partial<Loose> = {}, by: Guest | null = me) => {
    town.loose.length = 0;
    const car = make(name, 6, 0.6, { dice: 0.25, ...more });
    town.burst(AT, big, by, null);
    return [car.damage, car.fuse, car.by];
  };
  const later = near6(1 + 1.6 * 0.75 + 0.25 * 1.3);
  expect(tries(MERROW)).toEqual([92, later, me]);
  expect(tries(MERROW, { damage: 95, fuse: 0.5, by: OTHER })).toEqual([95, 0.5, me]);
  expect(tries(MERROW, { by: OTHER }, null)).toEqual([92, later, OTHER]);
  // Armour that can burn. It is so long that its end is closer.
  const end = (6 - (vehicleOf(VAN).long / 2 - 2.5)) / 8;
  expect(tries(VAN)).toEqual([92, near6(1 + 1.6 * end + 0.25 * 1.3), me]);
  // But not a tank and not a container, here a short one so that its end is no closer.
  expect(tries(TANK)).toEqual([near6(4.8), Infinity, me]);
  expect(tries(BOX, { long: 4 })).toEqual([30, Infinity, me]);
});

test("whoever plays and sits at the wheel is not set on fire by a big one that far away", () => {
  const { town, me, make } = start();
  const [mine, next] = [make(MERROW, 6), make(MERROW, 6)];
  me.hero.car = mine;
  town.burst(AT, { ...BANG, spreads: true }, null, null);
  expect([mine.damage, mine.fuse]).toEqual([30, Infinity]);
  expect(next.damage).toBe(92);
  // Close by nothing helps.
  Object.assign(mine, away(2), { damage: 0 });
  town.burst(AT, { ...BANG, spreads: true }, null, null);
  expect(mine.damage).toBe(100);
});

test("who sits at the wheel and who can be hurt is asked of the town, because others know that in another way", () => {
  const { town, me, other, make } = start();
  town.guests.push(other);
  const [mine, next] = [make(MERROW, 6), make(MERROW, 6)];
  vi.spyOn(town, "driverOf").mockImplementation((c) => (c === mine ? me : null));
  const reaches = vi.spyOn(town, "reaches").mockImplementation((_by, to) => to === other);
  town.burst(AT, { ...BANG, spreads: true }, me, null);
  expect([mine.damage, next.damage]).toEqual([30, 92]);
  const felt = () => [me, other].map((g) => vi.mocked(g.blasted).mock.calls.length);
  expect(felt()).toEqual([0, 1]);
  vi.spyOn(town, "tears").mockImplementation(() => {});
  town.boom(3, 4, 0.5, 0, me);
  expect(felt()).toEqual([0, 2]);
  expect(reaches.mock.calls).toEqual([me, other, me, other].map((g) => [me, g]));
});

test("armour takes more than one, and what is made for it gets through faster", () => {
  const { town, me, make } = start();
  type Tries = [name: string, pierces?: number, more?: Partial<Loose>, by?: Guest | null];
  const tries = (...[name, pierces, more = {}, by = me]: Tries) => {
    town.loose.length = 0;
    const car = make(name, 3, 0.6, { dice: 0.25, ...more });
    town.burst(AT, pierces === undefined ? BANG : { ...BANG, pierces }, by, null);
    return [car.damage, car.fuse, car.by];
  };
  expect(tries(VAN)).toEqual([near6(55), Infinity, me]);
  expect(tries(TANK)).toEqual([near6(17.6), Infinity, me]);
  expect(tries(TANK, 2.2, { by: OTHER })).toEqual([near6(38.72), Infinity, me]);
  expect(tries(VAN, 1, { damage: 30, by: OTHER }, null)).toEqual([near6(85), Infinity, OTHER]);
  // The last one: from then on it burns.
  expect(tries(VAN, 1, { damage: 60 })).toEqual([100, near6(0.4 + 0.15), me]);
  expect(tries(VAN, 1, { damage: 60, fuse: 0.2 })).toEqual([100, 0.2, me]);
  expect(tries(VAN, 1, { damage: 44 })).toEqual([near6(99), Infinity, me]);
  // Exactly where the wrecks end it only gets a dent.
  expect(tries(VAN, 1, { ...away(4), long: 4 })).toEqual([15, Infinity, me]);
});

test("a car with others in it flies but does not break, when the rules say so and it is no car that explodes", () => {
  const { town, me, make, spares, owns, provoked } = start();
  const [theirs, next, wreck] = [make(MERROW, 2), make(MERROW, 2), make(MERROW, 9)];
  spares.mockImplementation((c) => c === theirs);
  owns.mockReturnValue(true);
  town.burst(AT, BANG, me, null);
  expect(spares.mock.calls[0]).toEqual([theirs, me]);
  expect([theirs.damage, theirs.by, theirs.heft !== null]).toEqual([0, null, true]);
  expect(provoked.mock.calls).toEqual([[me, next]]);
  expect(next.damage).toBe(100);
  town.burst(AT, BANG, me, wreck);
  expect(theirs.damage).toBe(100);
});

test("the tank that shot it takes no harm, and any other car out of which somebody shot does", () => {
  const { town, me, make } = start();
  const tries = (name: string, safe: boolean) => {
    town.loose.length = 0;
    const [car, next] = [make(name, 2), make(MERROW, 2)];
    town.burst(AT, BANG, me, null, safe ? car : null);
    expect(next.damage).toBe(100);
    return car.damage > 0;
  };
  expect([tries(TANK, true), tries(TANK, false), tries(MERROW, true)]).toEqual([
    ...[false, true, true],
  ]);
});

test("what the army shoots leaves its own cars alone, but not when a car explodes because of it", () => {
  const { town, me, make, owns, provoked } = start();
  const soldier = guest({ police: true });
  const [car, next, wreck] = [make(MERROW, 2), make(MERROW, 2), make(MERROW, 9)];
  owns.mockImplementation((c) => c === car);
  town.burst(AT, BANG, soldier, null);
  expect([car.damage, car.heft !== null, next.damage]).toEqual([0, true, 100]);
  expect(provoked).not.toHaveBeenCalled();
  town.burst(AT, BANG, soldier, wreck);
  expect(car.damage).toBe(100);
  expect(provoked.mock.calls).toEqual([[soldier, car]]);
  // Somebody who plays makes them angry, for each car that it reaches.
  provoked.mockClear();
  Object.assign(next, away(9));
  owns.mockReturnValue(true);
  town.burst(AT, BANG, me, null);
  expect(provoked.mock.calls).toEqual([[me, car]]);
});

// --- People ---

test("whoever still sat in it comes out to all sides, seven at most, and nobody stays behind", () => {
  for (const dir of TURNS) {
    const { town, make, join } = start();
    const looks = Array.from({ length: 9 }, (_, k) => ({ n: k }) as never);
    const car = make(MERROW, 3, dir, { aboard: [...looks] });
    town.burst(AT, BANG, null, car);
    expect(car.aboard).toEqual([]);
    expect(join.mock.calls).toEqual(
      looks.slice(0, 7).map((look, k) => {
        const turn = dir + 1.2 + (k * 6.28) / 7;
        return [near6(car.x + Math.cos(turn) * 1.4), near6(car.y + Math.sin(turn) * 1.4), look];
      }),
    );
    // With two of them the second one goes to the other side.
    join.mockClear();
    car.aboard = looks.slice(0, 2);
    town.burst(AT, BANG, null, car);
    expect(join.mock.calls[1]?.[0]).toBeCloseTo(car.x + Math.cos(dir + 1.2 + 3.14) * 1.4, 9);
  }
});

test("a rocket lets nobody out of a car that it hits", () => {
  const { town, make, join } = start();
  const car = make(MERROW, 2, 0.6, { aboard: [{} as never] });
  town.burst(AT, BANG, null, null);
  expect([join.mock.calls.length, car.aboard.length]).toEqual([0, 1]);
});

test("people fly away from it, burn when they do, and each counts for who did it", () => {
  for (const dir of TURNS) {
    const { town, me, walks, hit, ignite, fells } = start();
    // One is just too far away, one lies there already, one is not hurt and one does not get up again.
    const all = [walks(8), walks(7.99, dir), walks(3, dir), walks(4, dir)] as const;
    const [far, lies, up, down] = all;
    hit.mockImplementation((w) => {
      if (w === lies) return false;
      Object.assign(w, { state: "fly", hurt: w === down });
      return true;
    });
    town.burst(AT, BANG, me, null);
    const push = [near6(Math.cos(dir) * 16), near6(Math.sin(dir) * 16)];
    expect(hit.mock.calls).toEqual([lies, up, down].map((w) => [w, ...push]));
    expect(hit.mock.calls.some(([w]) => w === far)).toBe(false);
    expect(ignite.mock.calls).toEqual([up, down].map((w) => [w, 5.5]));
    expect(fells.mock.calls).toEqual([
      [me, up.x, up.y, undefined],
      [me, down.x, down.y, "clerk"],
    ]);
  }
});

test("who flies already burns too, but does not count again", () => {
  const { town, walks, ignite, fells } = start();
  const w = walks(3, 0, { state: "fly" });
  town.burst(AT, BANG, null, null);
  expect(ignite.mock.calls).toEqual([[w, 5.5]]);
  expect(fells).not.toHaveBeenCalled();
});

test("whoever just came out of the car is hit too", () => {
  const { town, make, walks, join, hit } = start();
  const car = make(MERROW, 0, 0.6, { aboard: [{} as never] });
  join.mockImplementation((x, y) => Object.assign(walks(0), { x, y }));
  town.burst(AT, BANG, null, car);
  expect(hit).toHaveBeenCalledTimes(1);
});

test("what the army shoots leaves soldiers alone, and what a player shoots does not", () => {
  const { town, me, walks, make, hit } = start();
  const soldier = walks(2, 0, { kind: { name: "soldier" } });
  const clerk = walks(3);
  const army = guest({ police: true });
  const hits = (by: Guest, car: Loose | null) => {
    hit.mockClear();
    town.burst(AT, BANG, by, car);
    return hit.mock.calls.map(([w]) => w);
  };
  expect(hits(army, null)).toEqual([clerk]);
  expect(hits(me, null)).toEqual([soldier, clerk]);
  expect(hits(army, make(MERROW, 9))).toEqual([soldier, clerk]);
});

test("from a bridge it also reaches what stands on the street below it: only the traffic and the shops do not notice", () => {
  const { town, make, walks, stands, unpark, kindle, hit } = start();
  const [parked, tree] = [stands(2, { what: "car" }), stands(2, { what: "tree" })];
  const car = make(MERROW, 2);
  const [below, inside] = [walks(2, 0, { low: 0 }), walks(2, 0, { low: 0, indoors: { id: 7 } })];
  town.burst({ ...AT, h: 6 }, BANG, null, null);
  expect([unpark.mock.calls, kindle.mock.calls]).toEqual([[[parked]], [[tree, null]]]);
  expect([car.damage, hit.mock.calls.map(([w]) => w)]).toEqual([100, [below, inside]]);
});

// --- A car that burns ---

test("from 85 on it burns for six seconds, and a wreck for two and a half. Whoever sits in it runs", () => {
  const { make, burns, flee, spreads } = start();
  const tries = (damage: number) => {
    const car = make(MERROW, 0, 0.6, { damage });
    flee.mockClear();
    burns(car);
    expect(flee.mock.calls).toEqual(car.fuse === Infinity ? [] : [[car]]);
    return car.fuse;
  };
  expect([84.9, 85, 99.9, 100].map(tries)).toEqual([
    ...[Infinity, near6(6 - STEP), near6(6 - STEP), near6(2.5 - STEP)],
  ]);
  expect(spreads).toHaveBeenCalledTimes(3);
  // They run once.
  const car = make(MERROW, 0, 0.6, { damage: 90, fuse: 3 });
  flee.mockClear();
  burns(car);
  expect([car.fuse, flee.mock.calls.length]).toEqual([near6(3 - STEP), 0]);
});

test("one that is broken for good while it burns has two and a half seconds left at most", () => {
  const { make, burns } = start();
  const left = (damage: number, fuse: number) => {
    const car = make(MERROW, 0, 0.6, { damage, fuse });
    burns(car);
    return car.fuse;
  };
  expect([left(100, 5), left(100, 2.6), left(99.9, 5), left(100, 2)]).toEqual([
    ...[2.5, 2.5, near6(5 - STEP), near6(2 - STEP)],
  ]);
});

test("it sets on fire what is beside it, and a boat the oil that it floats in", () => {
  const { me, make, burns, spreads, oil } = start();
  const car = make(MERROW, 3, 0.6, { damage: 90, h: 0.7, by: me });
  burns(car);
  expect(spreads.mock.calls).toEqual([
    [car.x, car.y, 0.7, 0, near6(car.long / 2 + 0.7), near6(0.2 * STEP), me],
  ]);
  expect(oil).not.toHaveBeenCalled();
  const boat = make(BOAT, 3, 0.6, { damage: 90, by: me });
  burns(boat);
  expect(oil.mock.calls).toEqual([[boat.x, boat.y, boat.long / 2, me]]);
  expect(spreads).toHaveBeenCalledTimes(2);
});

test("steel does not burn: a container is whole again, and a ship is left alone", () => {
  const { town, make, burns, flee, spreads } = start();
  const burst = vi.spyOn(town, "burst").mockImplementation(() => {});
  const [box, ship] = [make(BOX, 0, 0, { damage: 95 }), make(SHIP, 0, 0, { damage: 95 })];
  for (const c of [box, ship]) burns(c);
  expect([box.damage, box.fuse, ship.damage, ship.fuse]).toEqual([0, Infinity, 95, Infinity]);
  for (const spy of [flee, spreads, burst]) expect(spy).not.toHaveBeenCalled();
});

test("when its time is over it explodes, once: it is a wreck that burns, and who broke it did that", () => {
  const { town, me, make, burns, kindle, spreads } = start();
  const seen: unknown[] = [];
  const burst = vi.spyOn(town, "burst").mockImplementation((at, bang, by, car) => {
    seen.push([at, bang, by, car, car?.damage, car?.fuse, kindle.mock.calls.length]);
  });
  const car = make(MERROW, 3, 0.6, { damage: 90, fuse: STEP * 1.5, h: 0.7, by: me });
  // Somebody else set something off a moment ago. This one is not theirs.
  town.chains.set(OTHER, 99);
  burns(car);
  expect(burst).not.toHaveBeenCalled();
  burns(car);
  const { x, y } = car;
  expect(seen).toEqual([[{ x, y, h: 0.7 }, bangOf(car), me, car, 100, -2, 1]]);
  expect(kindle.mock.calls).toEqual([[null, car]]);
  spreads.mockClear();
  burns(car);
  expect([burst.mock.calls.length, spreads.mock.calls.length]).toEqual([1, 0]);
  // One whose time was over a moment ago goes too, and a second later it counts as one that went.
  for (const fuse of [STEP, 0, -1, -1.1]) burns(make(MERROW, 3, 0.6, { damage: 90, fuse }));
  expect(burst).toHaveBeenCalledTimes(4);
});

test("a lorry with a tank explodes where the tank is, and with any other trailer where the lorry is", () => {
  for (const dir of TURNS) {
    const { town, make, burns } = start();
    const burst = vi.spyOn(town, "burst").mockImplementation(() => {});
    const goes = (kind: "tank" | "box") => {
      const lorry = make("goliard", 0, dir, { damage: 100, fuse: 0 });
      hang(lorry, kind, dir);
      const { trailer } = lorry;
      const bang = bangOf(lorry);
      burst.mockClear();
      burns(lorry);
      return { lorry, trailer, bang, said: burst.mock.lastCall };
    };
    const { lorry, trailer, bang, said } = goes("tank");
    expect(said).toEqual([{ x: trailer?.x, y: trailer?.y, h: 0 }, bang, null, lorry]);
    expect(bang.wrecks).toBe(25);
    expect(lorry.trailer).toBeNull();
    const box = goes("box");
    expect(box.said).toEqual([
      ...[{ x: box.lorry.x, y: box.lorry.y, h: 0 }, box.bang, null, box.lorry],
    ]);
    expect(box.lorry.trailer).toBe(box.trailer);
    expect(box.trailer).not.toBeNull();
  }
});

test("the cars of a tram explode one after the other, and nothing else waits for that", () => {
  const { town, make, burns } = start();
  const burst = vi.spyOn(town, "burst").mockImplementation(() => {});
  const over = { damage: 100, fuse: 0 };
  const [first, second, car] = [make(TRAMCAR, 0, 0, over), make(TRAMCAR, 0, 0, over), make(MERROW)];
  Object.assign(car, over);
  const all = [first, second, car];
  for (const c of all) burns(c);
  const gone = () => burst.mock.calls.map(([, , , c]) => all.indexOf(c as Loose));
  expect(gone()).toEqual([0, 2]);
  expect([second.fuse, second.damage]).toEqual([near6(0.4), 100]);
  town.now = 50.3;
  second.fuse = 0;
  burns(second);
  expect([gone(), second.fuse]).toEqual([[0, 2], near6(0.1)]);
  town.now = 50.41;
  second.fuse = 0;
  burns(second);
  expect(gone()).toEqual([0, 2, 1]);
  // From that one on the next one waits again.
  const third = make(TRAMCAR, 0, 0, over);
  town.now = 50.5;
  burns(third);
  expect([burst.mock.calls.length, third.fuse]).toEqual([3, near6(0.31)]);
});
