import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Loose } from "../../play/loose";
import type { Dealer } from "../../play/pads";
import type { Wish } from "../../play/wish";
import { World } from "../../play/world";
import { Flow } from "../../traffic/flow";

vi.setConfig({ testTimeout: 60_000 });
const city: City = makeCity(defaults());

/** Sits in a vehicle on the mat of a buyer. */
function start(what: Dealer, name: string, damage = 0) {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const world = new World(flow, 0, 0, parkedIn);
  const pad = world.dealers.all.find((p) => p.what === what);
  if (!pad) throw new Error(`Nobody for ${what}`);
  const v = vehicleOf(name);
  let now = 100;
  const run = (seconds: number, wish: Partial<Wish> = {}, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      const { x, y } = world.hero;
      flow.advance(now, { x0: x - 60, y0: y - 60, x1: x + 60, y1: y + 60 });
      world.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  const put = (vehicle: string): Loose => {
    const car = (
      world as unknown as { release: (...a: unknown[]) => Loose } & Record<string, unknown>
    ).loose as unknown as Loose[];
    const own: Loose = {
      vehicle: vehicleOf(vehicle),
      colour: [200, 60, 60],
      dice: 0.4,
      x: pad.x,
      y: pad.y,
      dir: Math.atan2(pad.dy, pad.dx),
      long: vehicleOf(vehicle).long,
      wide: vehicleOf(vehicle).wide,
      mass: 1400,
      vx: 0,
      vy: 0,
      spin: 0,
      steer: 0,
      damage,
      fuse: Infinity,
      idle: 0,
      aboard: [],
      next: 0,
      driven: false,
      scared: false,
      wild: false,
      h: 0,
      vh: 0,
      doused: false,
      trailer: null,
      braking: false,
    } as unknown as Loose;
    car.push(own);
    Object.assign(world.hero, { x: pad.x, y: pad.y, car: own });
    return own;
  };
  const car = put(v.name);
  run(0.2);
  return { world, pad, car, run, put };
}

describe("buyers in the harbour", () => {
  test("there are a few of each, never on top of each other, and never in a wall", () => {
    const { world, pad } = start("export", "merrow");
    expect(pad.crane).not.toBeNull();
    const { all } = world.dealers;
    for (const what of ["export", "press", "loads"] as const) {
      const n = all.filter((p) => p.what === what).length;
      expect(n, what).toBeGreaterThan(1);
      expect(n, what).toBeLessThan(24);
    }
    for (const p of all) {
      expect(world.flow.works.isClear(p.x, p.y, 2, p.crane)).toBe(true);
      for (const q of all)
        if (q !== p) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(20);
    }
  });

  test("they are in the list first, then the chop shops, and then the piers: the maps draw them in that order", () => {
    const { all } = start("export", "merrow").world.dealers;
    const groups = all.map(({ what }) => (what === "chop" || what === "dock" ? what : "harbour"));
    expect(groups.filter((what, k) => what !== groups[k - 1])).toEqual(["harbour", "chop", "dock"]);
  });

  test("the crane lifts a car high over the quay and puts it on the ship", () => {
    const { world, pad, car, run } = start("export", "merrow");
    const sale = world.sale();
    expect(sale?.price).toBeGreaterThan(50);
    const before = world.score;
    expect(world.sell()).toBe(true);
    expect(world.hero.car).toBeNull();
    expect(world.score).toBe(before + (sale?.price ?? 0));
    let [high, x, y, jump] = [0, car.x, car.y, 0];
    run(12.5, {}, () => {
      high = Math.max(high, car.h);
      if (world.loose.includes(car)) jump = Math.max(jump, Math.hypot(car.x - x, car.y - y));
      [x, y] = [car.x, car.y];
    });
    expect(high).toBeGreaterThan(12);
    expect(jump, "it swings there, it does not jump").toBeLessThan(0.5);
    const out = (car.x - pad.x) * pad.dx + (car.y - pad.y) * pad.dy;
    expect(out).toBeGreaterThan(30);
    run(2);
    expect(world.loose).not.toContain(car);
    // The crane goes back to its own work.
    expect(world.flow.works.mine.get(pad.crane?.key ?? "")?.left).not.toBeNull();
  });

  test("each says no to what it cannot use, and the press takes everything", () => {
    expect(start("export", "merrow", 80).world.sale()?.price).toBeNull();
    expect(start("export", "cratewell").world.sale()?.price).toBeNull();
    expect(start("loads", "merrow").world.sale()?.price).toBeNull();
    expect(start("loads", "cratewell").world.sale()?.price).toBeGreaterThan(200);
    expect(start("press", "merrow", 95).world.sale()?.price).toBeGreaterThan(20);
  });

  test("the press leaves a cube, and the same kind brings less the next time", () => {
    const { world, car, run, put } = start("press", "merrow");
    const first = world.sale()?.price ?? 0;
    expect(world.sell()).toBe(true);
    run(5);
    expect(world.loose).not.toContain(car);
    expect(world.dealers.cubes).toHaveLength(1);
    put("merrow");
    run(0.2);
    expect(world.sale()?.price).toBeLessThan(first);
  });
});
