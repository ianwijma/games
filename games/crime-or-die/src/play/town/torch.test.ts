/**
 * What `fire.ts` does, on the town alone: who burns and falls, what a flamethrower lights, and all fire on the ground in one list. Trees,
 * wrecks and the jet of a fire engine are in the system `fire`.
 */
import { expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Walker } from "../../traffic/walker";
import type { Pool } from "../flying";
import type { Guest } from "../guest";
import { policeTown } from "../testpolice";
import { PLAIN, testSpot } from "../testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const near6 = (n: number) => expect.closeTo(n, 6);
const [ME, OTHER] = [{ shop: 0 } as unknown as Guest, { shop: 7 } as unknown as Guest];

/** One for all tests: with a new one for each, the spies on them keep more alive than there is room for. */
const TOWN = policeTown(city, testSpot(city));

/** Nothing burns, and a town that writes down what it is asked. It is as new every time. */
function start() {
  vi.restoreAllMocks();
  const { town, flow } = TOWN;
  Object.assign(town, { now: 50 });
  Object.assign(town, { torched: new Map() });
  town.systems.shells.pools.length = 0;
  town.systems.fire.spread.all.length = 0;
  town.mess.fires.clear();
  const { people } = flow;
  people.walkers.length = 0;
  const nothing = () => {};
  const spies = {
    ignite: vi.spyOn(town.mess, "ignite"),
    panic: vi.spyOn(people, "panic").mockImplementation(nothing),
    runDown: vi.spyOn(town, "runDown").mockReturnValue(true),
    spreads: vi.spyOn(town.systems.fire.spread, "light").mockImplementation(nothing),
    oil: vi.spyOn(town.systems.oil, "light").mockImplementation(nothing as never),
  };
  /** Somebody on the street, who walks to the east. */
  const walks = (more: object = {}): Walker => {
    const own = { x: 1, y: 2, vx: 0, vy: 0, dx: 1, dy: 0, state: "walk", look: { dice: 0.5 } };
    // Angry at somebody who has nothing to do with it.
    const w = { ...own, foe: OTHER, ...more } as unknown as Walker;
    people.walkers.push(w);
    return w;
  };
  return { town, flow, ...spies, walks };
}

// --- Who runs around on fire ---

test("somebody on fire burns, runs away from it, and falls about a second and a half later", () => {
  const { town, walks, ignite, panic, runDown } = start();
  for (const [dice, seconds] of [
    [0, 1.1],
    [0.5, 1.55],
    [1, 2],
  ] as const) {
    for (const spy of [ignite, panic, runDown]) spy.mockClear();
    town.now = 50;
    const w = walks({ look: { dice } });
    town.torch(w, 3, 4, ME);
    expect(ignite.mock.calls).toEqual([[w, 5]]);
    expect(panic.mock.calls).toEqual([[w, 3, 4]]);
    town.now = 50 + seconds - 0.01;
    town.fall();
    expect(runDown).not.toHaveBeenCalled();
    town.now = 50 + seconds + 0.01;
    town.fall();
    expect(runDown.mock.calls).toEqual([[w, 3, 0, ME, true]]);
    // Once.
    town.fall();
    expect(runDown).toHaveBeenCalledTimes(1);
  }
});

test("who burns already is not set on fire again, and who flies or lies there neither", () => {
  const { town, walks, ignite, panic, runDown } = start();
  const w = walks();
  town.torch(w, 3, 4, ME);
  town.now = 51;
  town.torch(w, 5, 6, OTHER);
  for (const state of ["fly", "lie"]) town.torch(walks({ state }), 3, 4, ME);
  expect([ignite.mock.calls.length, panic.mock.calls.length]).toEqual([1, 1]);
  // Whoever did it first did it, and it does not take longer.
  town.now = 51.6;
  town.fall();
  expect(runDown.mock.calls).toEqual([[w, 3, 0, ME, true]]);
  // From then on it can happen again.
  town.torch(w, 5, 6, OTHER);
  expect(ignite).toHaveBeenCalledTimes(2);
});

test("each of them falls because of who set them on fire, also in the same step, and because of nobody when nobody did", () => {
  const { town, walks, runDown } = start();
  const all = [ME, null, OTHER, ME].map((by) => ({ w: walks(), by }));
  for (const { w, by } of all) town.torch(w, 1, 0, by);
  town.now = 52;
  town.fall();
  expect(runDown.mock.calls.map(([w, , , by]) => ({ w, by }))).toEqual(all);
});

test("they fall the way they ran, and when they stood still the way they looked", () => {
  const { town, walks, runDown } = start();
  const falls = (more: object) => {
    runDown.mockClear();
    town.now = 50;
    town.torch(walks({ dx: 0, dy: -1, ...more }), 1, 0, null);
    town.now = 53;
    town.fall();
    return runDown.mock.lastCall?.slice(1);
  };
  expect(falls({ vx: 3, vy: 4 })).toEqual([near6(1.8), near6(2.4), null, true]);
  expect(falls({ vx: 0.126, vy: 0.168 })).toEqual([near6(1.8), near6(2.4), null, true]);
  expect(falls({ vx: 0.114, vy: 0.152 })).toEqual([0, -3, null, true]);
});

test("who was put out or is gone does not fall, and that does not hold up the next one", () => {
  const { town, flow, walks, runDown } = start();
  const [late, wet, gone, w] = [walks({ look: { dice: 1 } }), walks(), walks(), walks()];
  for (const o of [late, wet, gone, w]) town.torch(o, 1, 0, ME);
  town.mess.fires.delete(wet);
  flow.people.walkers.splice(flow.people.walkers.indexOf(gone), 1);
  town.now = 51.7;
  town.fall();
  expect(runDown.mock.calls.map(([o]) => o)).toEqual([w]);
  // Of those two nobody hears any more.
  flow.people.walkers.push(gone);
  town.mess.ignite(wet, 9);
  town.now = 53;
  town.fall();
  expect(runDown.mock.calls.map(([o]) => o)).toEqual([w, late]);
});

// --- What is handed on ---

test("a flamethrower lights a shop, and on the street the oil too", () => {
  const { town, spreads, oil } = start();
  town.kindles(3, 4, 0.5, 7, ME);
  expect(spreads.mock.calls).toEqual([[3, 4, 0.5, 7, 1.1, 0.4, ME]]);
  expect(oil).not.toHaveBeenCalled();
  town.kindles(3, 4, 0.5, 0, ME);
  expect(spreads).toHaveBeenLastCalledWith(3, 4, 0.5, 0, 1.1, 0.4, ME);
  // Who did it pays for that too.
  expect(oil.mock.calls).toEqual([[3, 4, 1.1, ME]]);
});

test("what fire does to another player only a page has to tell", () => {
  expect(start().town.scald("bo", 5)).toBeUndefined();
});

test("all fire on the ground: that of bottles, and then the floors", () => {
  const { town } = start();
  const [bottle, floor] = [{ left: 3 } as Pool, { left: 4 }];
  town.systems.shells.pools.push(bottle);
  // It is asked in every picture, so without a floor that burns it is no new list.
  expect(town.flames).toBe(town.systems.shells.pools);
  town.systems.fire.spread.all.push(floor as never);
  expect(town.flames).toEqual([bottle, floor]);
  expect(town.systems.shells.pools).toEqual([bottle]);
  town.systems.fire.spread.all.length = 0;
});
