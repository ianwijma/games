/**
 * Fire and water, on the town alone: trees and wrecks that burn until somebody comes or nobody does, and the jet of a fire engine. All that
 * stands around is made by hand, right before or right behind the point where it begins to count. The fire brigade itself is in
 * `engine.test.ts`, and who runs around on fire in `play/town/torch.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Guest } from "../../play/guest";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import type { Pool } from "../../play/shells";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import type { Walker } from "../../traffic/walker";
import type { Fire } from "./types";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const RED: Rgb = [200, 60, 50];
/** Nothing looks along the map, or half of the sums would be about nothing. */
const TURNS = [0.6, 2.2, -1.9];
const near6 = (n: number) => expect.closeTo(n, 6);
const [ME, OTHER] = [{ shop: 0 } as unknown as Guest, { shop: 7 } as unknown as Guest];

/** One for all tests: with a new one for each, the spies on them keep more alive than there is room for. */
const TOWN = policeTown(city, HERE);

/** Nothing burns, and a town that writes down what it is asked. It is as new every time. */
function start() {
  vi.restoreAllMocks();
  const { town, flow } = TOWN;
  Object.assign(town, { now: 50 });
  town.loose.length = 0;
  town.systems.fire.all.length = 0;
  town.systems.shells.pools.length = 0;
  town.systems.fire.spread.all.length = 0;
  town.mess.fires.clear();
  flow.bodies = [];
  const { people } = flow;
  people.walkers.length = 0;
  const nothing = () => {};
  const spies = {
    hit: vi.spyOn(people, "hit").mockReturnValue(true),
    heal: vi.spyOn(town, "heal").mockImplementation(nothing),
    takes: vi.spyOn(town.stands, "take").mockImplementation(nothing),
    glass: vi.spyOn(town.systems.glass, "litBy").mockImplementation(nothing),
    quench: vi.spyOn(town.systems.fire.spread, "quench").mockImplementation(nothing),
  };
  const make = (name = "merrow", dir = 0.6, more: Partial<Loose> = {}): Loose => {
    const car = town.free(vehicleOf(name), RED, 0.5, HERE.x, HERE.y, dir);
    const still = { ...{ vx: 0, vy: 0, spin: 0, h: 0 }, driven: false, aboard: [], by: null };
    return Object.assign(car, still, more);
  };
  /** Somebody on the street, who walks to the east. */
  const walks = (more: object = {}): Walker => {
    const own = { x: 1, y: 2, vx: 0, vy: 0, dx: 1, dy: 0, state: "walk", look: { dice: 0.5 } };
    // Angry at somebody who has nothing to do with it.
    const w = { ...own, foe: OTHER, ...more } as unknown as Walker;
    people.walkers.push(w);
    return w;
  };
  /** One step of all that burns: only the town itself asks that. */
  const blazes = () => town.systems.fire.blaze();
  return { town, flow, ...spies, make, walks, blazes };
}
const tree = (key: string, more: Partial<Kerb> = {}) =>
  ({ key, what: "tree", x: 3, y: 4, h: 0.2, ...more }) as Kerb;

// --- What is handed on ---

test("the hoses that somebody sees, and a tree that begins to burn", () => {
  const { town } = start();
  const lines = [{ line: [], spray: null }];
  const seenBy = vi.spyOn(town.systems.fire.hoses, "seenBy").mockReturnValue(lines);
  expect(town.systems.fire.hosesFor(ME)).toBe(lines);
  expect(seenBy.mock.calls).toEqual([[ME]]);
  const kindle = vi.spyOn(town.systems.fire, "kindle").mockImplementation(() => {});
  const oak = tree("tree:1");
  town.systems.fire.light(oak);
  expect(kindle.mock.calls).toEqual([[oak, null]]);
});

// --- Trees and wrecks that burn ---

test("a tree burns high and not long, and a wreck low and long", () => {
  const { town, flow, make } = start();
  const [oak, car] = [tree("tree:1"), make("merrow", 0.6, { x: 5, y: 6, h: 0.7 })];
  town.systems.fire.kindle(null, null);
  expect(town.systems.fire.all).toEqual([]);
  town.systems.fire.kindle(oak, null);
  town.systems.fire.kindle(null, car);
  const since = flow.now;
  expect(town.systems.fire.all).toEqual([
    { x: 3, y: 4, h: 0.2, since, tree: oak, car: null, high: 4.4, size: 2.6, left: 45, water: 4 },
    { x: 5, y: 6, h: 0.7, since, tree: null, car, high: 0.8, size: 1.4, left: 150, water: 3 },
  ]);
  // What burns already does not burn twice, and nothing does not burn.
  town.systems.fire.kindle(oak, null);
  town.systems.fire.kindle(null, car);
  town.systems.fire.kindle(null, null);
  expect(town.systems.fire.all).toHaveLength(2);
});

test("what burns in one town does not burn in another", () => {
  const { town } = start();
  const other = policeTown(city, HERE).town;
  town.systems.fire.light(tree("tree:1"));
  expect([town.systems.fire.all.length, other.systems.fire.all.length]).toEqual([1, 0]);
  other.systems.fire.light(tree("tree:2"));
  expect(town.systems.fire.all.map((f) => f.tree?.key)).toEqual(["tree:1"]);
});

test("thirty fires at most: the oldest one goes out", () => {
  const { town } = start();
  for (let k = 0; k < 30; k++) town.systems.fire.kindle(tree(`tree:${k}`), null);
  expect(town.systems.fire.all.map((f) => f.tree?.key)).toEqual(
    Array.from({ length: 30 }, (_, k) => `tree:${k}`),
  );
  town.systems.fire.kindle(tree("tree:30"), null);
  expect([
    town.systems.fire.all.length,
    town.systems.fire.all[0]?.tree?.key,
    town.systems.fire.all[29]?.tree?.key,
  ]).toEqual([...[30, "tree:1", "tree:30"]]);
});

/** Something that burns. */
const fire = (more: Partial<Fire>): Fire => ({
  ...{ x: 3, y: 4, h: 0, high: 1, size: 1, since: 0, left: 9, water: 3, tree: null, car: null },
  ...more,
});

test("a fire burns down by itself, and what is left of the tree is a black spot", () => {
  const { town, blazes, takes } = start();
  const [longer, last] = [tree("tree:1"), tree("tree:2", { x: 7, y: 8 })];
  town.systems.fire.all.push(
    fire({ tree: longer, left: STEP * 1.5 }),
    // Whoever was busy with this one came too late.
    fire({ tree: last, left: STEP / 2, water: 0.01 }),
    fire({ tree: tree("tree:3") }),
  );
  blazes();
  expect(town.systems.fire.all.map((f) => [f.tree?.key, f.left])).toEqual([
    ["tree:1", near6(STEP / 2)],
    ["tree:3", near6(9 - STEP)],
  ]);
  expect(takes.mock.calls).toEqual([["tree:2", 7, 8]]);
});

test("a tree that somebody put out in time stays, also in its last moment", () => {
  const { town, blazes, takes } = start();
  town.systems.fire.all.push(
    fire({ tree: tree("tree:1"), water: 0 }),
    fire({ tree: tree("tree:2"), water: 0, left: STEP / 2 }),
    fire({ tree: tree("tree:3"), water: 0.01 }),
  );
  blazes();
  expect(town.systems.fire.all.map((f) => f.tree?.key)).toEqual(["tree:3"]);
  expect(takes).not.toHaveBeenCalled();
  // One that has exactly this step left is gone after it.
  Object.assign(town.systems.fire.all[0] as Fire, { left: STEP });
  blazes();
  expect([town.systems.fire.all.length, takes.mock.calls.length]).toEqual([0, 1]);
});

test("the fire of a wreck goes where the wreck goes, and out with it", () => {
  const { town, make, blazes, takes } = start();
  const [car, wet, old, gone] = [make(), make(), make(), make()];
  Object.assign(car, { x: 5, y: 6, h: 0.7 });
  town.loose.splice(town.loose.indexOf(gone), 1);
  town.systems.fire.all.push(
    fire({ car }),
    fire({ car: wet, water: 0 }),
    fire({ car: old, left: 0 }),
    fire({ car: gone }),
  );
  blazes();
  expect(town.systems.fire.all).toHaveLength(1);
  expect(town.systems.fire.all[0]).toMatchObject({ car, x: 5, y: 6, h: 0.7 });
  expect([car, wet, old, gone].map((c) => c.doused)).toEqual([false, true, true, true]);
  expect(takes).not.toHaveBeenCalled();
});

test("the shops round a fire on the street can catch it, and whoever broke that car did that", () => {
  const { town, make, blazes, glass } = start();
  const at = (h: number, by: Guest | null) => make("merrow", 0.6, { h, by });
  const all = [at(-1.6, ME), at(-1.5, ME), at(1.5, null), at(1.6, ME)];
  for (const car of all) town.systems.fire.all.push(fire({ car }));
  town.systems.fire.all.push(
    fire({ tree: tree("tree:1") }),
    fire({ tree: tree("tree:2"), left: 0 }),
  );
  blazes();
  expect(glass).toHaveBeenCalledTimes(1);
  const [dt, fires] = glass.mock.lastCall as [number, (Fire & { by: Guest | null })[]];
  expect(dt).toBe(STEP);
  expect(fires.map((f) => [f.car ? all.indexOf(f.car) : f.tree?.key, f.h, f.by])).toEqual([
    [1, -1.5, ME],
    [2, 1.5, null],
    ["tree:1", 0, null],
  ]);
});

test("the fire brigade hears of all that still burns: trees, wrecks and buildings", () => {
  const { town, flow, blazes } = start();
  const house = { x: 9 } as never;
  vi.spyOn(town.systems.fire.spread, "blazes", "get").mockReturnValue([house]);
  town.systems.fire.all.push(
    fire({ tree: tree("tree:1") }),
    fire({ tree: tree("tree:2"), left: 0 }),
  );
  blazes();
  expect(flow.blazes).toEqual([town.systems.fire.all[0], house]);
  expect(flow.blazes[0]).toBe(town.systems.fire.all[0]);
  expect(flow.blazes).toHaveLength(2);
  expect(town.systems.fire.all).toHaveLength(1);
});

test("a shop that catches fire from a wreck is known to the fire brigade in the same step", () => {
  const { town, flow, blazes, glass } = start();
  const house = { x: 9 } as never;
  const burning: never[] = [];
  vi.spyOn(town.systems.fire.spread, "blazes", "get").mockImplementation(() => burning);
  glass.mockImplementation(() => void burning.push(house));
  blazes();
  expect(flow.blazes).toEqual([house]);
});

// --- Water ---

/** So many metres along the jet of a fire engine, and to the right of it. */
const inWater = ({ x, y, dir }: Loose, a: number, b = 0) => ({
  x: x + Math.cos(dir) * (1.5 + a) - Math.sin(dir) * b,
  y: y + Math.sin(dir) * (1.5 + a) + Math.cos(dir) * b,
});

test("the water goes straight ahead, from its cabin nineteen metres far", () => {
  for (const dir of TURNS) {
    const { town, make } = start();
    const engine = make("fire-engine", dir);
    const [from, to] = [inWater(engine, 0), inWater(engine, 19)];
    const jet = { x: near6(from.x), y: near6(from.y), tx: near6(to.x), ty: near6(to.y) };
    expect(town.systems.fire.jetOf(engine)).toEqual(jet);
    // Whoever replaces one of them has the same jet in the other.
    const own = { x: 1, y: 2, tx: 3, ty: 4 };
    const jetOf = vi.spyOn(town.systems.fire, "jetOf").mockReturnValue(own);
    expect(town.systems.fire.spray(engine)).toBe(own);
    expect(jetOf.mock.calls).toEqual([[engine]]);
  }
});

/** What gets wet, as far along and aside as it just does. `wide`: how much wider it is for this than the water itself. */
function edges(wide: number): (readonly [a: number, b: number, wet: boolean])[] {
  const side = (a: number) => 0.6 + a * 0.05 + wide;
  return [
    ...[[1.99, 0, false] as const, [2.01, 0, true] as const],
    ...[[19.99, 0, true] as const, [20.01, 0, false] as const],
    ...[4, 16].flatMap((a) =>
      [-1, 1].flatMap((way) => [
        [a, way * (side(a) - 0.01), true] as const,
        [a, way * (side(a) + 0.01), false] as const,
      ]),
    ),
  ];
}

test("who stands in it is blown over, is not on fire any more, and does not need an ambulance", () => {
  for (const dir of TURNS) {
    const { town, make, walks, hit } = start();
    const engine = make("fire-engine", dir);
    const all = edges(0.3).map(([a, b, wet]) => ({ w: walks(inWater(engine, a, b)), wet }));
    for (const { w } of all) town.mess.ignite(w, 9);
    town.systems.fire.spray(engine);
    const way = [near6(Math.cos(dir) * 11), near6(Math.sin(dir) * 11), true];
    expect(hit.mock.calls).toEqual(all.filter((o) => o.wet).map(({ w }) => [w, ...way]));
    expect(all.map(({ w }) => town.mess.fires.has(w))).toEqual(all.map(({ wet }) => !wet));
  }
});

test("cars in it are pushed away, light ones most, but not on a bridge over it", () => {
  for (const dir of TURNS) {
    const { town, make } = start();
    const engine = make("fire-engine", dir);
    const wide = make().wide / 2;
    town.loose.splice(1);
    const all = edges(wide).map(([a, b, wet]) => {
      return { wet, car: make("merrow", 1, { ...inWater(engine, a, b), mass: 900, vx: 1, vy: 2 }) };
    });
    for (const h of [-1.6, -1.5, 1.5, 1.6]) {
      const car = make("merrow", 1, { ...inWater(engine, 9), mass: 900, vx: 1, vy: 2, h });
      all.push({ car, wet: Math.abs(h) < 1.55 });
    }
    // It is about how high the engine stands, and not about the street.
    for (const { car } of [{ car: engine }, ...all]) car.h += 5;
    town.systems.fire.spray(engine);
    const push = (9000 / 900) * STEP;
    expect(all.map(({ car }) => [car.vx, car.vy])).toEqual(
      all.map(({ wet }) =>
        wet ? [near6(1 + Math.cos(dir) * push), near6(2 + Math.sin(dir) * push)] : [1, 2],
      ),
    );
    const heavy = make("merrow", 1, { ...inWater(engine, 9), mass: 1800, h: 5 });
    town.systems.fire.spray(engine);
    expect(Math.hypot(heavy.vx, heavy.vy)).toBeCloseTo(push / 2, 9);
    expect([engine.vx, engine.vy]).toEqual([0, 0]);
    // None of them burned, and water lights nothing.
    expect(town.systems.fire.all).toEqual([]);
  }
});

test("only for cars it matters how high they are: people and fire on another floor get wet too", () => {
  const { town, make, walks, hit } = start();
  const engine = make("fire-engine", 0.6, { h: 6 });
  const at = inWater(engine, 9);
  const all = [walks({ ...at, low: 0 }), walks({ ...at, low: 0, indoors: { id: 7 } })];
  town.systems.fire.all.push(fire(at));
  town.systems.shells.pools.push({ ...at, h: 0, left: 5 } as Pool);
  town.systems.fire.spray(engine);
  expect(hit.mock.calls.map(([w]) => w)).toEqual(all);
  expect(town.systems.fire.all[0]?.water).toBeCloseTo(3 - STEP * 2, 9);
  expect(town.systems.shells.pools[0]?.left).toBeCloseTo(5 - STEP * 5, 9);
});

test("one that burns does not explode any more, when it is not a wreck yet", () => {
  const { town, make, heal } = start();
  const engine = make("fire-engine", 0.6);
  const at = inWater(engine, 9);
  const [saved] = [
    make("merrow", 1, { ...at, damage: 99.9, fuse: 3 }),
    make("merrow", 1, { ...at, damage: 100, fuse: 2 }),
    make("merrow", 1, { ...at, damage: 99.9 }),
    make("merrow", 1, { ...inWater(engine, 30), damage: 90, fuse: 3 }),
  ];
  town.systems.fire.spray(engine);
  expect(heal.mock.calls).toEqual([[saved, 80]]);
});

test("it puts out trees and wrecks, the fire of bottles, and floors that burn", () => {
  for (const dir of TURNS) {
    const { town, make, quench } = start();
    const engine = make("fire-engine", dir);
    const [trees, pools] = [edges(1.3), edges(1.5)];
    for (const [a, b] of trees)
      town.systems.fire.all.push(fire({ ...inWater(engine, a, b), size: 2.6 }));
    for (const [a, b] of pools) {
      town.systems.shells.pools.push({ ...inWater(engine, a, b), left: 5 } as Pool);
    }
    town.systems.fire.spray(engine);
    expect(town.systems.fire.all.map((f) => f.water)).toEqual(
      trees.map(([, , wet]) => (wet ? near6(3 - STEP * 2) : 3)),
    );
    expect(town.systems.shells.pools.map((p) => p.left)).toEqual(
      pools.map(([, , wet]) => (wet ? near6(5 - STEP * 5) : 5)),
    );
    const isWet = quench.mock.lastCall?.[0] as (x: number, y: number) => boolean;
    expect(quench).toHaveBeenCalledTimes(1);
    expect(
      edges(1.2).map(([a, b]) => {
        const { x, y } = inWater(engine, a, b);
        return isWet(x, y);
      }),
    ).toEqual(edges(1.2).map(([, , wet]) => wet));
  }
});
