import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, parked, STEP } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { Viaduct } from "../map/types";
import { DECK_HIGH, Highline, RAISED } from "../map/viaducts";
import { Flow } from "../traffic/flow";
import type { Loose } from "./loose";
import { World } from "./world";
import { visitHighway } from "./world/visits";

vi.setConfig({ testTimeout: 60_000 });

const city = makeCity({ ...defaults(), ...RAISED, seed: "a" });
const all = city.islands.flatMap((i) => i.viaducts);
const own = all.find((v) => v.ramps.some((r) => r.way === 1 && !r.off)) as Viaduct;
const line = new Highline(own.line);
const ramp = own.ramps.find((r) => r.way === 1 && !r.off) as Viaduct["ramps"][number];

/** Somebody in a car at a spot, `h` metres up. Without other traffic, so only the road counts. */
function drive(x: number, y: number, h: number, dir: number) {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 12 });
  const world = new World(flow, x, y, () => ({
    vehicle: vehicleOf("tamsin"),
    colour: [200, 60, 60],
  }));
  const vehicle = vehicleOf("tamsin");
  const car = Object.assign(parked(vehicle, x, y, dir), {
    ...{ colour: [200, 60, 60], dice: 0.5, fuse: Infinity, idle: 0, aboard: [], next: 1 },
    ...{ driven: false, scared: false, wild: false, h, vh: 0, doused: false },
  }) as unknown as Loose;
  world.loose.push(car);
  Object.assign(world.hero, { x, y, h, car });
  let now = 100;
  /** Rolls on for one step with a speed of its own choice. */
  const roll = (vx: number, vy: number) => {
    Object.assign(car, { vx, vy, spin: 0, dir: Math.atan2(vy, vx) });
    now += STEP;
    flow.advance(now, { x0: car.x - 80, y0: car.y - 80, x1: car.x + 80, y1: car.y + 80 });
    world.step({ ...HANDS_OFF, run: false });
  };
  return { world, car, roll };
}

describe("driving on a highway on legs", () => {
  test("you drive up a ramp and on over the deck", () => {
    const path = new Highline(ramp.path);
    const foot = path.spot(1);
    const { car, roll } = drive(foot.x, foot.y, foot.z, Math.atan2(foot.dy, foot.dx));
    const towards = (x: number, y: number, v: number) => {
      const far = Math.hypot(x - car.x, y - car.y) || 1;
      roll(((x - car.x) / far) * v, ((y - car.y) / far) * v);
    };
    for (let s = 1; s < path.long; s += 12 * STEP) {
      const p = path.spot(Math.min(path.long, s + 3));
      towards(p.x, p.y, 12);
      expect(Math.abs(car.h - path.spot(s).z)).toBeLessThan(1.2);
    }
    expect(car.h).toBeGreaterThan(DECK_HIGH - 0.8);
    for (let s = ramp.to; s < ramp.to + 40; s += 12 * STEP) {
      const p = line.spot(s + 3, own.half - 2.2);
      towards(p.x, p.y, 12);
    }
    expect(car.h).toBeGreaterThan(DECK_HIGH - 0.8);
    expect(car.damage).toBeLessThan(5);
  });

  test("the wall at the edge keeps a car on the deck, and below it the street goes on", () => {
    // Somewhere high up, away from every ramp.
    let s = line.long * 0.5;
    const near = (at: number) => own.ramps.some((r) => at > r.from - 40 && at < r.to + 40);
    while (near(s) || line.spot(s).z < DECK_HIGH - 0.5) s += 10;
    const p = line.spot(s, 3);
    const up = drive(p.x, p.y, p.z, Math.atan2(p.dy, p.dx));
    for (let t = 0; t < 1.5; t += STEP) up.roll(p.dx * 4 - p.dy * 7, p.dy * 4 + p.dx * 7);
    expect(up.car.h).toBeGreaterThan(DECK_HIGH - 0.8);
    const low = drive(p.x, p.y, 0, Math.atan2(p.dy, p.dx));
    for (let t = 0; t < 1; t += STEP) low.roll(p.dx * 8, p.dy * 8);
    expect(low.car.h).toBeLessThan(0.1);
  });

  test("you can be put at the foot of a ramp in a car, and drive straight up", () => {
    const { world } = drive(line.spot(0).x, line.spot(0).y, 0, 0);
    expect(visitHighway(world)).toBe(true);
    const { car } = world.hero;
    expect(car).not.toBeNull();
    for (let t = 0; t < 4; t += STEP) world.step({ ...HANDS_OFF, gas: 1, run: false });
    expect(car?.h ?? 0).toBeGreaterThan(1.5);
  });

  test("nobody drives through the side of a ramp", () => {
    const path = new Highline(ramp.path);
    let s = 0;
    while (path.spot(s).z < 2.5) s += 1;
    // From the lanes below the deck straight at it.
    const p = path.spot(s);
    const side = ramp.way * 5;
    const from = { x: p.x + p.dy * side, y: p.y - p.dx * side };
    const { car, roll } = drive(from.x, from.y, 0, 0);
    const far = Math.hypot(p.x - from.x, p.y - from.y);
    for (let t = 0; t < 1.5; t += STEP) {
      roll(((p.x - from.x) / far) * 6, ((p.y - from.y) / far) * 6);
    }
    expect(car.h).toBeLessThan(0.1);
    const at = line.nearest(car.x, car.y, 30);
    const edge = Math.abs(line.nearest(p.x, p.y, 30)?.off ?? 0);
    expect(Math.abs(at?.off ?? 0)).toBeLessThan(edge - 1);
  });
});
