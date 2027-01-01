/** Car park buildings: in from the street, up from floor to floor, and through the wall of the roof. */
import { describe, expect, it, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { Garage } from "../shops/garages";
import { Flow } from "../traffic/flow";
import type { Loose } from "./loose";
import type { Wish } from "./wish";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity(defaults());
const flow = new Flow(city);

function start(g: Garage) {
  flow.restart();
  Object.assign(flow, { cars: 0, walkers: 0 });
  const [x, y] = g.toMap(g.door[0] + 3, -9);
  const world = new World(flow, x, y, parkedIn);
  Object.assign(world.hero, { x, y });
  let now = 100;
  const go = (seconds: number, wish: () => Partial<Wish>) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      const { x: hx, y: hy } = world.hero;
      flow.advance(now, { x0: hx - 30, y0: hy - 30, x1: hx + 30, y1: hy + 30 });
      world.step({ ...HANDS_OFF, run: false, ...wish() });
    }
  };
  /** Straight to a spot in the plan of the building. */
  const to = (a: number, b: number, push = 1, close = 1.2) => {
    const [tx, ty] = g.toMap(a, b);
    for (let t = 0; t < 25; t += 0.05) {
      const at = world.hero.car ?? world.hero;
      if (Math.hypot(tx - at.x, ty - at.y) < close) return true;
      go(0.05, () => ({ toward: Math.atan2(ty - at.y, tx - at.x), push }));
    }
    return false;
  };
  const drive = (name: string, a: number, b: number, h: number, dir: number): Loose => {
    const [px, py] = g.toMap(a, b);
    const car = world.town.free(vehicleOf(name), [200, 60, 60], 0.4, px, py, dir);
    Object.assign(car, { h, driven: false, aboard: [] });
    world.hero.car = car;
    return car;
  };
  return { world, go, to, drive };
}

describe("car park buildings", () => {
  const probe = new World(flow, 0, 0, parkedIn);
  const { all } = probe.garages;
  const some = all.filter((_, i) => i % 4 === 0);

  it("are many, with floors, a roof and cars on each", () => {
    expect(all.length).toBeGreaterThan(20);
    for (const g of all) {
      expect(g.rows.length).toBeGreaterThanOrEqual(2);
      for (let floor = 0; floor <= g.floors; floor++) {
        expect(g.bays.filter((b) => b.floor === floor).length, g.key).toBeGreaterThan(2);
      }
      // No car stands in the strip with the ramps, or in the way in.
      for (const b of g.bays) {
        expect(b.b + 2.5).toBeLessThan(g.strip + 0.1);
        expect(b.a - 1.3).toBeGreaterThan(g.door[1]);
      }
    }
  });

  it("let you walk in from the street and up to the roof, floor by floor", () => {
    for (const g of some.slice(0, 4)) {
      const { world, to } = start(g);
      const left = (g.door[0] + g.door[1]) / 2;
      const right = g.house.width - 3.4;
      const ramp = g.strip + 3.5;
      expect(to(left, 4), g.key).toBe(true);
      for (let floor = 0; floor < g.floors; floor++) {
        expect(world.hero.h, g.key).toBeCloseTo(floor * g.storey, 1);
        expect(to(left, ramp), g.key).toBe(true);
        expect(to(right, ramp), g.key).toBe(true);
        expect(world.hero.h, g.key).toBeCloseTo((floor + 1) * g.storey, 1);
        // Over the lane back to the other end.
        expect(to(right, 8.4), g.key).toBe(true);
        expect(to(left, 8.4), g.key).toBe(true);
      }
      expect(world.garage).toBe(g);
    }
  });

  it("let you drive up a ramp, and keep a bus out", () => {
    const g = some[1] as Garage;
    const { world, to, go, drive } = start(g);
    const dir = Math.atan2(g.house.uy, g.house.ux);
    const car = drive("tamsin", g.a0 - 2.5, g.strip + 3.5, 0, dir);
    expect(to(g.house.width - 4, g.strip + 3.5, 0.5, 2.5)).toBe(true);
    expect(car.h).toBeCloseTo(g.storey, 0);
    expect(car.damage).toBeLessThan(15);
    const bus = drive("citybus", g.door[0] + 3, -9, 0, dir + Math.PI / 2);
    go(5, () => ({ toward: dir + Math.PI / 2, push: 1 }));
    expect(g.toPlan(bus.x, bus.y)[1]).toBeLessThan(0);
    expect(world.hero.car).toBe(bus);
  });

  it("have a wall on the roof that stops a slow car, and not a fast one", () => {
    const g = some[0] as Garage;
    const { go, drive } = start(g);
    const dir = Math.atan2(-g.house.uy, -g.house.ux);
    const high = g.floors * g.storey;
    const slow = drive("tamsin", 8, 8.4, high, dir);
    [slow.vx, slow.vy] = [Math.cos(dir) * 5, Math.sin(dir) * 5];
    go(2, () => ({}));
    expect(slow.h).toBeCloseTo(high, 1);
    const fast = drive("tamsin", 12, 8.4, high, dir);
    [fast.vx, fast.vy] = [Math.cos(dir) * 17, Math.sin(dir) * 17];
    slow.x += 200;
    go(3.5, () => ({}));
    expect(g.toPlan(fast.x, fast.y)[0]).toBeLessThan(0);
    expect(fast.h).toBeLessThan(0.5);
    expect(fast.damage).toBeGreaterThan(9);
  });

  it("let you steal a car on an upper floor", () => {
    const g = some[2] as Garage;
    const { world, go } = start(g);
    const bay = g.bays.find((b) => b.floor === g.floors);
    if (!bay) throw new Error("No car on the roof");
    const [x, y] = g.toMap(bay.a, bay.inward ? bay.b - 4 : bay.b + 4);
    const h = g.floors * g.storey;
    Object.assign(world.hero, { x, y, h });
    (world as unknown as { was: object }).was = { x, y };
    go(0.1, () => ({}));
    const [px, py] = g.toMap(bay.a, bay.inward ? bay.b - 3.2 : bay.b + 3.2);
    Object.assign(world.hero, { x: px, y: py });
    expect(world.within()).not.toBeNull();
    expect(world.use()).toBe(true);
    expect(world.hero.car?.h).toBeCloseTo(h, 1);
    expect(world.taken.has(bay.key)).toBe(true);
  });
});
