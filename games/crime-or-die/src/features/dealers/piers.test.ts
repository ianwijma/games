/** Who buys boats: where they are, that you can sail there and step off, and what they pay. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP, speedOf } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Pad } from "../../play/pads";
import type { Wish } from "../../play/wish";
import { World } from "../../play/world";
import { Flow } from "../../traffic/flow";

vi.setConfig({ testTimeout: 90_000 });
const cities: City[] = ["dusk-4821", "a", "b"].map((seed) => makeCity({ ...defaults(), seed }));
const city = cities[0] as City;

function start(own: City = city) {
  const flow = new Flow(own);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const world = new World(flow, 0, 0, parkedIn);
  const docks = world.dealers.all.filter((p) => p.what === "dock");
  const run = (seconds: number, wish: Partial<Wish> = {}, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      world.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  /** In a boat of this kind, so many metres before a buyer, with its bow that way. */
  const sail = (pad: Pad, back: number, name = "splashback", damage = 0) => {
    const [x, y] = [pad.x - pad.dx * back, pad.y - pad.dy * back];
    const dir = Math.atan2(pad.dy, pad.dx);
    const boat = world.town.free(vehicleOf(name), [200, 60, 60], 0.4, x, y, dir);
    boat.damage = damage;
    Object.assign(world.hero, { x, y, car: boat });
    run(0.2);
    return boat;
  };
  return { world, docks, run, sail };
}

describe("who buys boats", () => {
  test("every city has some, on more than one island, on open water beside a pier", () => {
    for (const own of cities) {
      const { world, docks } = start(own);
      expect(docks.length).toBeGreaterThan(1);
      expect(docks.length).toBeLessThan(12);
      const { ground, stands } = world.town;
      for (const p of docks) {
        const foot = p.foot as { x: number; y: number };
        expect(ground.wet(p.x, p.y)).toBe(true);
        expect(ground.at(foot.x, foot.y).water).toBe(false);
        expect(Math.hypot(foot.x - p.x, foot.y - p.y)).toBeLessThan(10);
        // No boat lies in the way.
        for (const k of stands.moored) expect(Math.hypot(k.x - p.x, k.y - p.y)).toBeGreaterThan(6);
        const others = docks.filter((q) => q !== p);
        for (const q of others) expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeGreaterThan(500);
      }
    }
  });

  test("you sail in from the open side, sell it, stand on the pier with the money, and it disappears", () => {
    const { world, docks, run, sail } = start();
    const pad = docks[0] as Pad;
    const boat = sail(pad, 12);
    expect(world.sale()).toBeNull();
    let sale = world.sale();
    for (let t = 0; t < 20 && !sale?.price; t += 0.1) {
      const far = (pad.x - boat.x) * pad.dx + (pad.y - boat.y) * pad.dy;
      run(0.1, far > 6 ? { gas: 0.5 } : speedOf(boat) > 2 ? { brake: 1 } : { gas: 0.15 });
      sale = world.sale();
    }
    expect(sale?.label).toMatch(/^Sell it for \$/);
    const before = world.score;
    expect(world.sell()).toBe(true);
    expect(world.score).toBe(before + (sale?.price ?? 0));
    expect(world.hero.car).toBeNull();
    expect(world.town.ground.at(world.hero.x, world.hero.y).water).toBe(false);
    run(6);
    expect(world.loose).not.toContain(boat);
    // Again the same kind brings less.
    sail(pad, 1);
    run(0.3);
    expect(world.sale()?.price).toBeLessThan(sale?.price ?? 0);
  });

  test("a bigger boat brings more, one full of holes nothing, and a car has nothing to look for there", () => {
    const price = (name: string, damage = 0) => {
      const { world, docks, sail } = start();
      sail(docks[0] as Pad, 0.5, name, damage);
      return world.sale();
    };
    expect(price("aquaholic")?.price).toBeGreaterThan(price("splashback")?.price ?? 0);
    expect(price("splashback")?.price).toBeGreaterThan(price("bobber")?.price ?? 0);
    expect(price("splashback", 70)).toMatchObject({ price: null, label: "It would sink on them" });
    const { world, docks } = start();
    const pad = docks[0] as Pad;
    const car = world.town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, pad.x, pad.y, 0);
    expect(world.dealers.at(car)).toBeNull();
  });
});
