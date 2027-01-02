/**
 * A phone works the city out in small bites, so no picture takes long. What comes out has to be the same as in one
 * go, whoever looked first and however little time there was.
 */
import { describe, expect, test, vi } from "vitest";
import { indexPatches, layPatch, thingPatch } from "../draw/meshes";
import { finish } from "../map/bites";
import { makeCity } from "../map/generate";
import { Rng } from "../map/num";
import { holder, holds, type Poly, polyAt } from "../map/poly";
import { defaults } from "../map/settings";
import { measure, THINGS, thingsOnLot } from "../map/things";
import { type City, PARK } from "../map/types";
import { Flow } from "./flow";
import { readies } from "./ready";
import { Rides } from "./rides";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity({ ...defaults(), railway: false });
const hub = city.islands[0] as City["islands"][0];
const around = (r: number) => ({ x0: hub.x - r, y0: hub.y - r, x1: hub.x + r, y1: hub.y + r });
const EVERYWHERE = [-1e6, -1e6, 1e6, 1e6] as const;

function start(services = false): Flow {
  const flow = new Flow(city, services ? Rides.of(city).street() : []);
  Object.assign(flow, { cars: 30, walkers: 40, hour: 17 });
  return flow;
}
const cars = (flow: Flow) =>
  flow.bodies.map((b) => `${b.id} ${b.vehicle?.name} ${b.s.toFixed(2)}`).sort();
const people = (flow: Flow) =>
  flow.people.walkers.map((w) => `${w.id} ${w.x.toFixed(2)} ${w.y.toFixed(2)}`).sort();

describe("traffic in bites", () => {
  test("a busy picture brings a few roads, and in the end everybody is there", () => {
    const [whole, bit] = [start(), start()];
    whole.advance(500, around(300));
    bit.enough = () => true;
    bit.advance(500, around(300));
    const first = bit.bodies.length;
    expect(first).toBeLessThan(whole.bodies.length / 4);
    for (let k = 0; k < 400; k++) bit.advance(500, around(300));
    expect(whole.bodies.length).toBeGreaterThan(60);
    expect(cars(bit)).toEqual(cars(whole));
    expect(whole.people.walkers.length).toBeGreaterThan(60);
    expect(people(bit)).toEqual(people(whole));
  });

  test("who moves on before a road had its turn still finds its cars", () => {
    const [whole, bit] = [start(), start()];
    Object.assign(whole, { walkers: 0 });
    Object.assign(bit, { walkers: 0, enough: () => true });
    // Zooming out: every picture sees more, and none has time for all of it.
    for (let r = 60; r <= 300; r += 40) bit.advance(500, around(r));
    for (let k = 0; k < 400; k++) bit.advance(500, around(300));
    whole.advance(500, around(300));
    expect(cars(bit)).toEqual(cars(whole));
  });

  test("who goes up for a moment and comes down again finds everybody", () => {
    const [whole, bit] = [start(), start()];
    Object.assign(whole, { cars: 0 });
    Object.assign(bit, { cars: 0, enough: () => true });
    whole.advance(500, around(200));
    bit.advance(500, around(200));
    // From high up nobody asks for people. Once the camera hardly moves, and once it sees much more.
    for (const r of [205, 400]) {
      bit.walkers = 0;
      for (let k = 0; k < 30; k++) bit.advance(500, around(r));
      bit.walkers = 40;
      for (let k = 0; k < 100; k++) bit.advance(500, around(200));
      expect(whole.people.walkers.length).toBeGreaterThan(30);
      expect(people(bit), `after ${r} m`).toEqual(people(whole));
    }
  });
});

describe("all that the traffic needs of a city", () => {
  /** A city that nobody asked anything of yet. */
  const copy = () => structuredClone(city);
  const flowOf = (own: City) => {
    const flow = new Flow(own);
    Object.assign(flow, { cars: 30, walkers: 40, hour: 17 });
    for (let t = 500; t < 503; t += 0.1) flow.advance(t, around(250));
    return flow;
  };
  const { x0, y0, x1, y1 } = around(1000);
  const HERE = [x0, y0, x1, y1] as const;
  /** What it worked out of the city, with the numbers of its roads, and who drives and walks there. */
  const saysOf = (flow: Flow) => ({
    roads: flow.roads.stretches.map((s) => [s.id, s.ends, s.road, s.half, s.line.x, s.line.y]),
    turns: flow.roads.junctionsIn(...HERE).map((j) => [j.id, j.x, j.y, j.arms.length]),
    works: flow.works.near(...HERE),
    haulers: flow.works.haulers(500, ...EVERYWHERE),
    carts: flow.carts.near(...HERE).map((c) => [c.key, c.vendor.id, c.x, c.y]),
    ...{ cars: cars(flow), people: people(flow) },
  });
  const whole = saysOf(flowOf(copy()));

  test("is the same when it was worked out before, a bit at a time", () => {
    const own = copy();
    let bites = 0;
    for (const _ of readies(own)) bites++;
    expect(bites).toBeGreaterThan(300);
    // It is there already, and waits for one of them only: each has roads and carts of its own.
    const [one, two] = [new Flow(own), new Flow(own)];
    expect(one.roads).not.toBe(two.roads);
    expect(one.carts).not.toBe(two.carts);
    for (const _ of readies(own));
    expect(saysOf(flowOf(own))).toEqual(whole);
    expect(saysOf(flowOf(own))).toEqual(whole);
  });

  test("and when somebody stopped halfway, or made the traffic before it was done", () => {
    for (const bites of [1, 40, 200, 300]) {
      const own = copy();
      const work = readies(own);
      for (let k = 0; k < bites; k++) work.next();
      expect(saysOf(flowOf(own)), `${bites} bites`).toEqual(whole);
      // Who goes on with it after that changes nothing.
      finish(work);
      expect(saysOf(flowOf(own)), `${bites} bites, and the rest`).toEqual(whole);
    }
  });
});

describe("work ahead", () => {
  const seen = (flow: Flow) => {
    for (let t = 500; t < 506; t += 0.1) flow.advance(t, around(200));
    const boats = flow.rounds.at(506, ...EVERYWHERE).map((r) => `${r.id} ${r.x} ${r.y}`);
    const crew = flow.works.near(hub.x - 1000, hub.y - 1000, hub.x + 1000, hub.y + 1000).crew;
    return { bodies: cars(flow), boats: boats.sort(), crew: crew.map((c) => c.id).sort() };
  };
  const late = seen(start(true));

  test("trams, boats and yards are the same when they were worked out before", () => {
    const flow = start(true);
    let bites = 0;
    while (flow.ahead()) bites++;
    expect(bites).toBeGreaterThan(200);
    expect(seen(flow)).toEqual(late);
  });

  test("and when somebody came near halfway", () => {
    for (const bites of [3, 150, 260]) {
      const flow = start(true);
      for (let k = 0; k < bites; k++) flow.ahead();
      expect(seen(flow), `${bites} bites`).toEqual(late);
      // What was left can still be done, and changes nothing.
      while (flow.ahead());
      const boats = flow.rounds.at(506, ...EVERYWHERE).map((r) => `${r.id} ${r.x} ${r.y}`);
      expect(boats.sort()).toEqual(late.boats);
    }
  });
});

describe("small things in bites", () => {
  const totals = measure(city.islands);
  /** The park or forest with the most paths. A golf course has more, but its trees are part of the map. */
  const [island, lot] = city.islands
    .flatMap(({ lotPaths, lotPark }, n) =>
      Array.from({ length: lotPaths.length / 2 }, (_, l) => {
        const count = (lotPaths[l * 2 + 1] as number) - (lotPaths[l * 2] as number);
        const isPark = lotPark[l] !== PARK.none && lotPark[l] !== PARK.golf;
        return [n, l, isPark ? count : 0] as const;
      }),
    )
    .reduce((a, b) => (b[2] > a[2] ? b : a));

  test("no tree of the biggest park stands on one of its paths", () => {
    const { lotPaths, paths } = city.islands[island] as City["islands"][0];
    const all: Poly[] = [];
    for (let i = lotPaths[lot * 2] as number; i < (lotPaths[lot * 2 + 1] as number); i++) {
      all.push(polyAt(paths, i));
    }
    expect(all.length).toBeGreaterThan(100);
    let [trees, over] = [0, 0];
    const plant = thingsOnLot(city, totals, island, lot, (kind, x, y) => {
      trees++;
      const room = (THINGS[kind]?.size ?? 0) / 2;
      const on = (p: Poly) => holds(p, x, y) || holds(p, x + room, y) || holds(p, x, y - room);
      if (all.some(on)) over++;
    });
    finish(plant);
    expect(trees).toBeGreaterThan(1000);
    expect(over).toBe(0);
  });

  test("a forest comes in many bites, and is the same as in one go", () => {
    const index = indexPatches(city);
    const of = (key: string) => index.get(key)?.parts.find((p) => p.island === island)?.lots;
    const key = [...index.keys()].find((k) => of(k)?.includes(lot)) as string;
    const work = layPatch(city, totals, index, key);
    let bites = 0;
    let step = work.next();
    for (; !step.done; step = work.next()) bites++;
    expect(bites).toBeGreaterThan(50);
    expect(step.value).toEqual(thingPatch(city, totals, index, key));
  });

  test("the quick way to see whether a spot lies on an island is always right", () => {
    const rng = new Rng(7, 1);
    for (const { shore, x: mx, y: my } of city.islands) {
      const p: Poly = { x: [], y: [], tag: [] };
      for (let i = 0; i < shore.length; i += 2) {
        p.x.push(shore[i] as number);
        p.y.push(shore[i + 1] as number);
      }
      const quick = holder(p);
      const far = Math.max(...p.x) - Math.min(...p.x);
      for (let k = 0; k < 3000; k++) {
        // Also at exactly the height of a corner, where it could count a side twice.
        const y = k % 3 ? my + rng.range(-far, far) : (p.y[k % p.y.length] as number);
        const x = mx + rng.range(-far, far);
        expect(quick(x, y), `${x}, ${y}`).toBe(holds(p, x, y));
      }
    }
  });
});
