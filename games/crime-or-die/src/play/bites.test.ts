/** Bites out of the fronts of houses and offices (feedback 187). */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, inBox, STEP, speedOf } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import type { House } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { biteOf, blocksOf, holeOf } from "./bites";
import { PLAIN } from "./testspot";
import type { Wish } from "./wish";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const rides = Rides.of(city);

/** Whether the front of a house breaks at all. */
let fronts = true;
function begin(x: number, y: number) {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const look = { x0: x - 60, y0: y - 45, x1: x + 60, y1: y + 45 };
  flow.advance(100, look);
  const me = new World(flow, x, y, parkedIn);
  me.town.police.strength = "off";
  // In the game this is off for now (row 373).
  me.town.systems.drivein.fronts = fronts;
  Object.assign(me.hero, { x, y });
  let now = 100;
  const run = (seconds: number, wish: Partial<Wish> = {}, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look);
      me.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  return { me, town: me.town, run };
}
/** So many metres before the middle of the front of a building, and the way in. */
const before = (h: House, out: number) => {
  const b = -h.depth / 2 - out;
  return { x: h.x - b * h.uy, y: h.y + b * h.ux, dir: Math.atan2(h.ux, -h.uy) };
};
/** Buildings without a shop, with room for a car before them. `fits`: only of this height. */
function houses(fits: (high: number) => boolean, count: number): House[] {
  const { me } = begin(0, 0);
  const { stands, flow } = me.town;
  const out: House[] = [];
  for (const h of flow.finder.everyHouse()) {
    const blocks = blocksOf(city, h);
    const [front] = blocks;
    if (blocks.length !== 1 || !front || !fits(front.high) || h.width < 7 || h.depth < 8) continue;
    if (Math.abs(front.b0 + h.depth / 2) > 0.1 || stands.unitsOf(h).length > 0) continue;
    if (stands.garages.of(h)) continue;
    const free = [2.5, 4, 6, 8].every((far) => {
      const { x, y } = before(h, far);
      me.near.look(x, y);
      const boxes = [...me.near.wallsAt(0), ...me.near.panels];
      const round = me.near.kerbs.some((k) => k.round && Math.hypot(k.x - x, k.y - y) < 2.2);
      return !round && !boxes.some((w) => inBox(w, x, y, 1.4));
    });
    if (free) out.push(h);
    if (out.length >= count) break;
  }
  return out;
}
const [LOW] = houses((high) => high < 9, 1) as [House];
const [HIGH] = houses((high) => high > 14, 1) as [House];

function drives(h: House, v: number, name = "merrow", gas = 1) {
  const at = before(h, 7);
  const all = begin(at.x, at.y);
  const car = all.town.free(vehicleOf(name), [200, 60, 60], 0.4, at.x, at.y, at.dir);
  car.driven = false;
  all.me.hero.car = car;
  all.run(0.1);
  Object.assign(car, { x: at.x, y: at.y, dir: at.dir });
  Object.assign(car, { vx: Math.cos(at.dir) * v, vy: Math.sin(at.dir) * v });
  let deepest = -99;
  /** Metres that its nose is in the building. */
  const deep = () => {
    const [dx, dy] = [car.x - h.x, car.y - h.y];
    return dy * h.ux - dx * h.uy + h.depth / 2 + car.long / 2;
  };
  all.run(1.6, { gas }, () => {
    deepest = Math.max(deepest, deep());
  });
  const bites = [...all.town.stands.taken].filter((n) => n.startsWith("bite:"));
  return { ...all, car, bites, deepest };
}

describe("a car against a house", () => {
  test("fast enough it stands in the front room, and behind that the house is solid", () => {
    const { bites, deepest, car, me } = drives(LOW, 17);
    expect(bites.length).toBeGreaterThan(0);
    expect(bites.length).toBeLessThanOrEqual(2);
    expect(deepest).toBeGreaterThan(1.5);
    expect(deepest).toBeLessThan(4.8);
    expect(speedOf(car)).toBeLessThan(3);
    expect(car.damage).toBeGreaterThan(10);
    expect(me.score).toBeGreaterThan(250);
  });

  test("for now it is off in the game: a house holds a car and an explosion, and the car pays for it", () => {
    const { town: fresh } = new World(new Flow(city, rides.street()), 0, 0, parkedIn);
    fronts = fresh.systems.drivein.fronts;
    expect(fronts).toBe(false);
    const { bites, deepest, car } = drives(LOW, 17);
    expect(bites).toEqual([]);
    expect(deepest).toBeLessThan(0.3);
    expect(car.damage).toBeGreaterThan(40);
    const at = before(LOW, 0.8);
    const { me, town } = begin(at.x, at.y);
    me.near.look(at.x, at.y);
    town.burst({ ...at, h: 0 }, { wrecks: 4, pushes: 9, spreads: false, pays: 0 }, me, null);
    expect([...town.stands.taken].some((n) => n.startsWith("bite:"))).toBe(false);
    fronts = true;
  });

  test("slowly nothing breaks", () => {
    const { bites, deepest } = drives(LOW, 9, "merrow", 0);
    expect(bites).toEqual([]);
    expect(deepest).toBeLessThan(0.3);
  });

  test("of a tall building only the front goes, a step deep", () => {
    const { bites, deepest } = drives(HIGH, 17);
    expect(bites.length).toBeGreaterThan(0);
    expect(deepest).toBeLessThan(2);
  });

  test("a lorry needs half the speed", () => {
    expect(drives(LOW, 6.5, "goliard").bites.length).toBeGreaterThan(0);
  });

  test("on foot you walk into the hole, and stand before the wall behind it", () => {
    const all = drives(LOW, 17);
    const { me, car, town } = all;
    town.remove(car);
    me.hero.car = null;
    const [name] = all.bites as [string];
    const bite = biteOf(LOW, town.stands.blocksOf(LOW), name);
    if (!bite) throw new Error("No bite");
    const [c, s] = [Math.cos(bite.dir), Math.sin(bite.dir)];
    const out = bite.long / 2 + 1.5;
    Object.assign(me.hero, { x: bite.x - c * out, y: bite.y - s * out, down: 0, z: 0, v: 0 });
    all.run(2.5, { toward: bite.dir, push: 1 });
    const on = (me.hero.x - bite.x) * c + (me.hero.y - bite.y) * s;
    expect(on).toBeGreaterThan(0);
    expect(on).toBeLessThan(bite.long / 2 + 0.1);
  });
});

describe("the names", () => {
  test("an explosion before the front does the same", () => {
    const at = before(LOW, 0.8);
    const { me, town } = begin(at.x, at.y);
    me.near.look(at.x, at.y);
    town.burst({ ...at, h: 0 }, { wrecks: 4, pushes: 9, spreads: false, pays: 0 }, me, null);
    expect([...town.stands.taken].some((n) => n.startsWith("bite:"))).toBe(true);
  });

  test("a name that means nothing makes no hole, and is not shown", () => {
    const { town } = begin(LOW.x, LOW.y);
    const blocks = town.stands.blocksOf(LOW);
    const own = `bite:${LOW.island}:${LOW.index}`;
    for (const name of [`${own}:9:0:0`, `${own}:0:7:0`, `${own}:0:0:999`, `${own}:a:b:c`, own]) {
      expect(holeOf(blocks, name), name).toBeNull();
      town.stands.take(name, LOW.x, LOW.y);
    }
    expect(town.stands.bitesNear(LOW.x, LOW.y, 40)).toEqual([]);
    expect(town.stands.wallsOf(LOW).length).toBeGreaterThan(0);
  });

  test("the next morning the house is whole", () => {
    const { bites, town, car } = drives(LOW, 17);
    const many = town.stands.wallsOf(LOW).length;
    for (const n of bites) town.stands.bringBack(n, car.x, car.y);
    expect(town.stands.wallsOf(LOW).length).toBeLessThan(many);
    expect(town.stands.bitesNear(LOW.x, LOW.y, 40)).toEqual([]);
  });
});
