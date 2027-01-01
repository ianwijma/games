/** Burning trees and wrecks, the fire brigade, and the water cannon in your own hands. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { hashText } from "../../map/num";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Loose } from "../../play/loose";
import { PLAIN, testSpot } from "../../play/testspot";
import type { Wish } from "../../play/wish";
import { World } from "../../play/world";
import { shopId } from "../../shops/company";
import { squaresOf } from "../../shops/squares";
import { onMapOf } from "../../shops/units";
import { Flow } from "../../traffic/flow";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

function start(cars: number, walkers: number) {
  const flow = new Flow(city);
  Object.assign(flow, { cars, walkers, hour: 14 });
  const look = (x: number, y: number) => ({ x0: x - 40, y0: y - 30, x1: x + 40, y1: y + 30 });
  flow.advance(100, look(HERE.x, HERE.y));
  const world = new World(flow, HERE.x, HERE.y, parkedIn);
  let now = 100;
  const run = (seconds: number, wish: Partial<Wish> = {}, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look(world.hero.x, world.hero.y));
      world.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  const make = (name: string, x: number, y: number, dir = 0): Loose => {
    const car = world.town.free(vehicleOf(name), [200, 60, 60], 0.4, x, y, dir);
    car.aboard = [];
    return car;
  };
  return { world, flow, run, make };
}

describe("fire", () => {
  test("a tree beside an explosion burns, and an engine comes to put it out", () => {
    const { world, flow, run, make } = start(15, 0);
    run(0.1);
    const tree = world.near.kerbs.find((k) => k.what === "tree");
    if (!tree) throw new Error("No tree");
    const car = make("merrow", tree.x + 2, tree.y);
    Object.assign(world.hero, { x: tree.x + 16, y: tree.y });
    Object.assign(car, { damage: 100, fuse: STEP });
    run(0.2);
    const { all } = world.town.systems.fire;
    expect(all.some((f) => f.tree)).toBe(true);
    expect(all.some((f) => f.car === car)).toBe(true);
    let [came, sprayed, seconds] = [false, false, 0];
    while (all.length > 0 && seconds < 80) {
      run(0.5);
      seconds += 0.5;
      came ||= flow.bodies.some((b) => b.vehicle?.name === "fire-engine" && b.stop !== null);
      sprayed ||= flow.brigade.jets.length > 0;
    }
    expect(came).toBe(true);
    expect(sprayed).toBe(true);
    expect(car.doused).toBe(true);
    expect(seconds).toBeLessThan(75);
    run(2);
    expect(flow.brigade.runs.length).toBe(0);
  });

  test("a hospital burns for a while, and then the fire brigade puts it out (feedback 221 and 222)", () => {
    const { world, flow, run } = start(15, 0);
    const [ward] = world.hospitals;
    if (!ward) throw new Error("No hospital");
    const { town } = world;
    const [x, y] = onMapOf(ward, ward.wide / 2, -6);
    Object.assign(world.hero, { x, y });
    run(1);
    const all = squaresOf(ward, town.stands.roomIn(ward).room);
    const mid = all[Math.floor(all.length / 2)];
    if (!mid) throw new Error("No floor");
    town.systems.fire.spread.catches(
      ...onMapOf(ward, (mid.a0 + mid.a1) / 2, (mid.b0 + mid.b1) / 2),
      ...([0, shopId(hashText(ward.key)), 9, null] as const),
    );
    let [called, water, out, seconds] = [0, 0, 0, 0];
    let crew: string[] = [];
    while (out === 0 && seconds < 240) {
      run(0.5);
      seconds += 0.5;
      const { runs, jets } = flow.brigade;
      if (called === 0 && runs.length > 0) called = seconds;
      // Out of a hose in there, and not against the wall from the street (feedback 267).
      expect(jets).toHaveLength(0);
      if (water === 0 && town.systems.fire.hosesFor(world).some(({ spray }) => spray)) {
        water = seconds;
        crew = flow.people.walkers.filter((w) => w.state === "work").map((w) => w.kind.name);
      }
      if (town.systems.fire.spread.all.length === 0) out = seconds;
    }
    // Not at once: there is something to see first.
    expect(called).toBeGreaterThan(70);
    expect(water).toBeGreaterThan(called + 3);
    expect(water).toBeLessThan(140);
    expect(crew.length).toBeGreaterThanOrEqual(2);
    expect(new Set(crew)).toEqual(new Set(["firefighter"]));
    expect(out).toBeGreaterThan(water + 5);
    expect(out).toBeLessThan(water + 90);
    const black = all.filter((s) => town.stands.taken.has(s.key)).length / all.length;
    expect(black).toBeGreaterThan(0.04);
    expect(black).toBeLessThan(0.5);
    // They walk back along the hose, get in again and drive off.
    run(42);
    expect(flow.brigade.runs).toHaveLength(0);
    expect(flow.people.walkers.some((w) => w.state === "work")).toBe(false);
  });

  test("a tree nobody comes for burns down", () => {
    const { world, run, make } = start(0, 0);
    run(0.1);
    const tree = world.near.kerbs.find((k) => k.what === "tree");
    if (!tree) throw new Error("No tree");
    const car = make("merrow", tree.x + 2, tree.y);
    Object.assign(car, { damage: 100, fuse: STEP });
    run(0.2);
    // Nobody is called.
    world.flow.brigade.step = () => {};
    run(47);
    expect(world.taken.has(tree.key)).toBe(true);
  });

  test("with a stolen fire engine you blow people over, and save a car that burns", () => {
    const { world, flow, run, make } = start(0, 120);
    const engine = make("fire-engine", HERE.x, HERE.y);
    world.hero.car = engine;
    expect(world.special()).toBe("Water");
    const w = flow.people.walkers.find((o) => o.state === "walk" && !o.leader);
    if (!w) throw new Error("Nobody walks");
    const burning = make("merrow", engine.x + 14, engine.y);
    Object.assign(burning, { damage: 90 });
    run(0.1);
    Object.assign(w, { x: engine.x + 9, y: engine.y });
    let highest = 0;
    run(0.6, { special: true }, () => {
      Object.assign(engine, { x: HERE.x, y: HERE.y, vx: 0, vy: 0, dir: 0 });
      highest = Math.max(highest, w.z);
      expect(world.jet).not.toBeNull();
    });
    expect(highest).toBeGreaterThan(0.2);
    expect(w.hurt).toBe(false);
    expect(burning.fuse).toBe(Infinity);
    expect(burning.damage).toBeLessThan(85);
    run(STEP);
    expect(world.jet).toBeNull();
  });
});
