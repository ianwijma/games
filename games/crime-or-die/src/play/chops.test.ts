/** Chop shops: all over the city, and you really can drive a car from the street on to the mat of every one. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { finderOf } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { homesOf } from "../room/homes";
import { entrancesOf } from "../shops/entrances";
import { Flow } from "../traffic/flow";
import type { Pad } from "./dealers";
import { badgeOf } from "./garage";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });

const worlds = ["dusk-4821", "chop-1"].map((seed) => {
  const flow = new Flow(makeCity({ ...defaults(), seed }));
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  return new World(flow, 0, 0, parkedIn);
});
const chopsIn = (world: World): Pad[] => world.dealers.all.filter((p) => p.what === "chop");

/** Sits in a car, so many metres back from the mat with its nose to the door. */
function sit(world: World, pad: Pad, back: number, name = "merrow", damage = 0) {
  const [x, y] = [pad.x - pad.dx * back, pad.y - pad.dy * back];
  const dir = Math.atan2(pad.dy, pad.dx);
  const car = world.town.free(vehicleOf(name), [200, 60, 60], 0.4, x, y, dir);
  Object.assign(car, { driven: false, damage });
  Object.assign(world.hero, { x, y, car });
  return car;
}
const run = (world: World, seconds: number, gas = 0) => {
  for (let t = 0; t < seconds; t += STEP) world.step({ ...HANDS_OFF, run: false, gas });
};

describe("chop shops", () => {
  test("are all over the city, never close to each other, and never before a door", () => {
    for (const world of worlds) {
      const { city } = world.flow;
      const chops = chopsIn(world);
      expect(chops.length).toBeGreaterThan(40);
      expect(chops.length).toBeLessThan(100);
      const finder = finderOf(city);
      for (const p of chops) {
        // The end of the mat is not on the street, where the traffic is.
        for (const side of [-2.2, 2.2]) {
          const [x, y] = [p.x - p.dx * 4 - p.dy * side, p.y - p.dy * 4 + p.dx * side];
          expect(world.flow.works.isClear(x, y, 0.1), `${p.name} on the street`).toBe(true);
        }
        // That of a safehouse is where the safehouse is.
        for (const q of p.front === "den" ? [] : chops) {
          const least = q.front === "den" ? 12 : 550;
          if (p !== q) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(least);
        }
        for (const h of finder.housesIn(p.x - 9, p.y - 9, p.x + 9, p.y + 9)) {
          for (const e of entrancesOf(city, h)) {
            expect(Math.hypot(e.x - p.x, e.y - p.y), `${p.name} at ${e.what}`).toBeGreaterThan(3);
          }
        }
      }
      // From nearly every building you are there in no time.
      const far = [...finder.everyHouse()].map((h) =>
        Math.min(...chops.map((p) => Math.hypot(p.x - h.x, p.y - h.y))),
      );
      expect(far.filter((d) => d < 500).length / far.length).toBeGreaterThan(0.9);
      expect(new Set(chops.map((p) => p.front)).size).toBe(4);
    }
  });

  test("every safehouse has a garage door close by, that takes a lorry too, but not a car you paid for", () => {
    for (const world of worlds) {
      const dens = chopsIn(world).filter((p) => p.front === "den");
      const homes = homesOf(world.flow.city);
      expect(dens).toHaveLength(homes.length);
      for (const h of homes) {
        const far = Math.min(...dens.map((p) => Math.hypot(p.x - h.x, p.y - h.y)));
        expect(far).toBeLessThan(125);
      }
      const [pad] = dens as [Pad];
      const lorry = sit(world, pad, 0, "cratewell");
      expect(world.dealers.offer(pad, lorry)).toHaveProperty("price");
      lorry.from = badgeOf(1);
      expect(world.dealers.offer(pad, lorry)).toHaveProperty("no");
      world.hero.car = null;
      world.town.remove(lorry);
    }
  });

  test("you drive on to the mat of every one from the street, and nothing is in the way", () => {
    for (const world of worlds) {
      for (const pad of chopsIn(world)) {
        const { x, y, dx, dy, name } = pad;
        const car = sit(world, pad, 6);
        run(world, 0.2);
        const what = `${name} at ${x.toFixed(0)}, ${y.toFixed(0)}`;
        for (let k = 0; k < 5 / STEP && world.dealers.at(car) !== pad; k++) {
          world.step({ ...HANDS_OFF, run: false, gas: 0.5 });
        }
        expect(world.dealers.at(car), what).toBe(pad);
        expect(car.damage, what).toBeLessThan(3);
        const aside = Math.abs((car.y - y) * dx - (car.x - x) * dy);
        expect(aside, `${what}, pushed aside`).toBeLessThan(0.6);
        world.hero.car = null;
        world.town.loose.splice(world.town.loose.indexOf(car), 1);
      }
    }
  });

  test("take cars and vans for less than the harbour, but nothing that is too big or a wreck", () => {
    const [world] = worlds as [World];
    const [pad] = chopsIn(world) as [Pad];
    const ship = world.dealers.all.find((p) => p.what === "export") as Pad;
    const priceOf = (name: string, damage = 0, at = pad) => {
      const offer = world.dealers.offer(at, sit(world, at, 0, name, damage));
      return "price" in offer ? offer.price : offer.no;
    };
    expect(priceOf("merrow")).toBeGreaterThan(50);
    expect(priceOf("merrow")).toBeLessThan(priceOf("merrow", 0, ship) as number);
    expect(priceOf("drippys")).toBeGreaterThan(50);
    expect(priceOf("citybus")).toMatch(/Too big/);
    expect(priceOf("merrow", 80)).toMatch(/Too dented/);
    world.hero.car = null;
    world.town.loose.length = 0;
  });

  test("the car goes in through the door, and two shops can work at the same time", () => {
    const [world] = worlds as [World];
    const [one, two] = chopsIn(world) as [Pad, Pad];
    const cars = [one, two].map((pad) => {
      const car = sit(world, pad, 0);
      run(world, 0.2);
      const before = world.score;
      const price = world.sale()?.price ?? 0;
      expect(price).toBeGreaterThan(0);
      expect(world.sell()).toBe(true);
      expect(world.score).toBe(before + price);
      expect(world.hero.car).toBeNull();
      return car;
    });
    expect(world.dealers.deals).toHaveLength(2);
    run(world, 2);
    const [car] = cars;
    expect(((car?.x ?? 0) - one.x) * one.dx + ((car?.y ?? 0) - one.y) * one.dy).toBeGreaterThan(1);
    run(world, 2);
    for (const c of cars) expect(world.loose).not.toContain(c);
    expect(world.dealers.deals).toHaveLength(0);
  });
});
