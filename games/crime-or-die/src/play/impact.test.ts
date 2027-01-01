/** Flying hurts nobody. The street, a wall and somebody else do, at the moment they are hit. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { HANDS_OFF, inBox, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { FOLK, lookOf } from "../people/folk";
import { FULL, painOf } from "../people/health";
import type { Kind } from "../people/look";
import { Flow } from "../traffic/flow";
import type { Walker } from "../traffic/walker";
import { PLAIN, testSpot } from "./testspot";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
let world: World;
let flow: Flow;
let now: number;
beforeEach(() => {
  flow = new Flow(city);
  // With nobody at all the people do not even move.
  Object.assign(flow, { cars: 0, walkers: 0.001, hour: 14 });
  now = 100;
  flow.advance(now, look());
  world = new World(flow, HERE.x, HERE.y, parkedIn);
  // Somebody else is in the city, or whoever goes down is in the hospital at once.
  world.friends = [{ id: "b", name: "b", x: 0, y: 0, h: 0, shop: 0, state: "stand" }];
  Object.assign(world.hero, { x: HERE.x, y: HERE.y });
  run(0.1);
  flow.people.walkers = [];
});
const look = () => ({ x0: HERE.x - 80, y0: HERE.y - 60, x1: HERE.x + 80, y1: HERE.y + 60 });
function run(seconds: number, each?: () => void) {
  for (let t = 0; t < seconds; t += STEP) {
    now += STEP;
    flow.advance(now, look());
    world.step({ ...HANDS_OFF, run: false });
    each?.();
  }
}
/** Through the air, as out of a car. */
const thrown = (vx: number, vy = 0) =>
  Object.assign(world.hero, { vx, vy, z: 1.2, vz: 2, down: 1.4, flails: true });
let ids = 900;
function bystander(x: number, y = 0): Walker {
  const kind = FOLK.find((k) => k.name === "walker") as Kind;
  const w = flow.people.join(HERE.x + x, HERE.y + y, lookOf(kind, 7919), ids++);
  if (!w) throw new Error("No room for anybody here");
  return Object.assign(w, { state: "stand", left: 60, x: HERE.x + x, y: HERE.y + y });
}

describe("what hurts when you fly", () => {
  test("nothing in the air, and then the street", () => {
    thrown(12);
    let air = 0;
    run(3, () => {
      if (world.hero.z <= 0) return;
      air++;
      expect(world.vitals.health).toBe(FULL);
    });
    expect(air).toBeGreaterThan(20);
    expect(FULL - world.vitals.health).toBeCloseTo(painOf("land", 12), 0);
  });

  test("out of a car that drives: only once they come down, and more when it went faster", () => {
    const [slow, fast] = [8, 24].map((v) => {
      Object.assign(world.hero, { x: HERE.x, y: HERE.y, down: 0, z: 0, vx: 0, vy: 0 });
      world.vitals.wake();
      const car = world.town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, HERE.x, HERE.y, 0);
      Object.assign(car, { vx: v, driven: false });
      world.hero.car = car;
      expect(world.use()).toBe(true);
      expect(world.vitals.health).toBe(FULL);
      run(0.1);
      expect(world.vitals.health).toBe(FULL);
      run(4);
      world.town.remove(car);
      return FULL - world.vitals.health;
    }) as [number, number];
    expect(slow).toBeGreaterThan(1);
    expect(fast).toBeGreaterThan(slow * 2);
  });

  test("a wall costs more than the same flight over the street", () => {
    const free = (x: number, y: number) =>
      !world.near.walls.some((o) => inBox(o, x, y, 0.5)) &&
      world.near.kerbs.every((k) => Math.hypot(k.x - x, k.y - y) > 3);
    const spot = world.near.walls
      .filter((b) => b.h === undefined && b.long > 6 && b.wide > 6)
      .flatMap((b) => {
        const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
        return (
          [
            [c, s, b.long],
            [-c, -s, b.long],
            [-s, c, b.wide],
            [s, -c, b.wide],
          ] as const
        ).map(([nx, ny, size]) => {
          const off = size / 2 + 2.5;
          return { nx, ny, x: b.x + nx * off, y: b.y + ny * off };
        });
      })
      .find(({ x, y, nx, ny }) => free(x, y) && free(x - nx, y - ny) && !world.garages.at(x, y));
    if (!spot) throw new Error("No free wall here");
    Object.assign(world.hero, { x: spot.x, y: spot.y });
    thrown(-spot.nx * 13, -spot.ny * 13);
    run(3);
    expect(FULL - world.vitals.health).toBeGreaterThan(painOf("land", 13) * 1.5);
  });

  test("somebody in the way feels it too: a push at first, and an ambulance when it was hard", () => {
    for (const [v, hurt] of [
      [5.5, false],
      [13, true],
    ] as const) {
      Object.assign(world.hero, { x: HERE.x, y: HERE.y, down: 0, z: 0, vx: 0, vy: 0 });
      world.vitals.wake();
      const w = bystander(1.6);
      thrown(v);
      world.hero.z = 0.3;
      run(0.5);
      expect(["fly", "lie"]).toContain(w.state);
      expect(w.hurt, `at ${v} m/s`).toBe(hurt);
      expect(w.bruises).toBeGreaterThan(20);
      if (hurt) expect(world.vitals.health).toBeLessThan(FULL);
      flow.people.leave(w);
      run(2);
    }
  });

  test("whoever is thrown into others takes them along", () => {
    const [first, second, far] = [bystander(6), bystander(8), bystander(6, 9)];
    world.town.runDown(first, 14, 0, null);
    run(1);
    expect(["fly", "lie"]).toContain(second.state);
    expect(second.hurt).toBe(true);
    expect(["fly", "lie"]).not.toContain(far.state);
  });

  test("a jump off a wall on your own feet costs nothing", () => {
    Object.assign(world.hero, { z: 1.5, vz: 0, vx: 6, vy: 0, down: 0 });
    run(1);
    expect(world.vitals.health).toBe(FULL);
  });
});
