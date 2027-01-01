/** Life on the water: who is on a boat, what a bump does to it and to them, and how somebody swims (feedback 296 to 304, 312). */
import { beforeAll, describe, expect, test, vi } from "vitest";
import { afloat } from "../drive/boat";
import { deckOf, seatOf, seatsOf } from "../drive/boatseats";
import { HANDS_OFF, harm, harmAfloat, STEP, speedOf } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { FLEET, seatsIn, vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { AFLOAT } from "./afloat";
import { SWIMS } from "./effects";
import { carOf } from "./guest";
import type { Loose } from "./loose";
import { mateOf, matesOn } from "./riders";
import { outOf, windowOf } from "./shots";
import { goesDown } from "./sinking";
import { testSpot } from "./testspot";
import { World } from "./world";
import { visitBoat } from "./world/visits";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
let city: City;
let rides: Rides;
let SPOT: ReturnType<typeof testSpot>;
beforeAll(() => {
  city = makeCity(defaults());
  rides = Rides.of(city);
  SPOT = testSpot(city);
});

function start() {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const look = (x: number, y: number) => ({ x0: x - 80, y0: y - 60, x1: x + 80, y1: y + 60 });
  flow.advance(100, look(SPOT.x, SPOT.y));
  const world = new World(flow, SPOT.x, SPOT.y, parkedIn);
  const { town, hero } = world;
  let now = 100;
  const run = (seconds: number, wish: Partial<typeof HANDS_OFF> & { run?: boolean } = {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look(hero.x, hero.y));
      world.step({ ...HANDS_OFF, run: false, ...wish });
    }
  };
  return { world, town, hero, run };
}
/** At the wheel of a boat with open sea all round, its bow to the east. */
function atSea(name = "splashback") {
  const all = start();
  const { world, town, hero, run } = all;
  const [berth] = world.boats(1);
  if (!berth) throw new Error("no boat");
  visitBoat(world, berth.key);
  run(0.1);
  world.getIn();
  const own = carOf(hero) as Loose;
  own.vehicle = vehicleOf(name);
  Object.assign(own, { long: own.vehicle.long, wide: own.vehicle.wide });
  const { wet } = town.ground;
  for (let far = 100; far < 6000; far += 100) {
    const [x, y] = [own.x + far, own.y];
    let free = true;
    for (let a = -80; a <= 160 && free; a += 10) {
      for (let b = -80; b <= 80 && free; b += 10) free = wet(x + a, y + b);
    }
    if (!free) continue;
    Object.assign(own, { x, y, dir: 0, vx: 0, vy: 0, spin: 0 });
    return { ...all, own };
  }
  throw new Error("no sea");
}
/** Another boat, so many metres ahead, with people on it. */
function another(town: World["town"], own: Loose, name: string, ahead: number, turn = 0): Loose {
  const v = vehicleOf(name);
  const car = town.free(v, [200, 60, 50], 0.42, own.x + ahead, own.y, turn);
  Object.assign(car, { h: AFLOAT, float: afloat(), mates: deckOf(v).length });
  return car;
}

describe("the seats and the deck of a boat", () => {
  test("every boat somebody can take has a seat for each of them, inside its hull", () => {
    for (const v of FLEET.filter((o) => o.family === "boat" && o.name !== "debtor")) {
      const { at } = seatsOf(v);
      expect(at.length, v.name).toBeGreaterThanOrEqual(Math.max(1, seatsIn(v)));
      for (const [a, b] of [...at, ...deckOf(v).map((d) => [d.a, d.b] as const)]) {
        expect(Math.abs(a), v.name).toBeLessThan(v.long / 2);
        expect(Math.abs(b), v.name).toBeLessThan(v.wide / 2);
      }
    }
  });

  test("the same boat always has the same people on it, and not every boat has some", () => {
    const v = vehicleOf("reel-deal");
    const many = Array.from({ length: 200 }, (_, n) => matesOn(v, n / 200));
    expect(Math.min(...many)).toBe(0);
    expect(Math.max(...many)).toBe(deckOf(v).length);
    const alone = many.filter((n) => n === 0).length;
    expect(alone).toBeGreaterThan(25);
    expect(alone).toBeLessThan(80);
    expect(mateOf(0.4, 1)).toEqual(mateOf(0.4, 1));
    expect(mateOf(0.4, 1)).not.toEqual(mateOf(0.4, 2));
  });
});

describe("one boat runs into another", () => {
  test("that costs both more than two cars would lose, and one hit never sinks a boat that was whole", () => {
    for (const hard of [5, 9, 14]) {
      expect(harmAfloat(hard, 1500, 1500)).toBeGreaterThan(harm(hard, 1500, 1500) * 2);
    }
    expect(harmAfloat(1.5, 1500, 1500)).toBe(0);
    expect(harmAfloat(60, 1500, 780_000)).toBeLessThan(100);
  });

  test("hit in its side it slides away over the water, and who was on deck swims", () => {
    const { town, own, run } = atSea();
    const other = another(town, own, "splashback", 9, Math.PI / 2);
    Object.assign(own, { vx: 13, vy: 0 });
    run(0.6, { gas: 1 });
    expect(other.damage).toBeGreaterThan(8);
    expect(own.damage).toBeGreaterThan(8);
    expect(other.vx).toBeGreaterThan(4);
    expect(other.mates).toBe(0);
    const swimmers = town.effects.filter((e) => e.kind === "plunge" && e.size >= SWIMS);
    expect(swimmers).toHaveLength(3);
    for (const e of swimmers) expect(town.ground.wet(e.x, e.y)).toBe(true);
    const { x } = other;
    Object.assign(own, { x: own.x - 60, vx: 0 });
    run(1.5);
    expect(other.x - x).toBeGreaterThan(3);
    // They are there for a while, and not for ever.
    run(4);
    expect(town.effects.filter((e) => e.size >= SWIMS)).toHaveLength(3);
    run(12);
    expect(town.effects.filter((e) => e.size >= SWIMS)).toHaveLength(0);
  });

  test("a soft bump, or a small boat against a big one, throws nobody off", () => {
    const soft = atSea();
    const other = another(soft.town, soft.own, "splashback", 8.4);
    Object.assign(soft.own, { vx: 1.6 });
    soft.run(0.8);
    expect(other.mates).toBe(3);
    const small = atSea("bobber");
    const ferry = another(small.town, small.own, "ferrywell", 9, Math.PI / 2);
    Object.assign(small.own, { vx: 9 });
    small.run(0.6, { gas: 1 });
    expect(ferry.mates).toBe(5);
    expect(speedOf(ferry)).toBeLessThan(0.5);
  });

  test("whoever takes the wheel has the boat for themselves: everybody else jumps", () => {
    const { world, town, own, run } = atSea();
    const other = another(town, own, "splashback", 0);
    Object.assign(other, { y: own.y + 3.4, driven: true });
    expect(world.use()).toBe(true);
    run(0.2);
    expect(carOf(world.hero)).toBe(other);
    expect(other.mates).toBe(0);
    expect(town.effects.filter((e) => e.size >= SWIMS).length).toBeGreaterThanOrEqual(3);
  });
});

describe("a boat that you leave (row 479)", () => {
  test("drifts away with the wind, further and further", () => {
    const { world, town, own, run } = atSea();
    town.sea.wind = [2.4, 1.2];
    world.leave();
    run(1);
    const { x, y } = own;
    run(60);
    const far = Math.hypot(own.x - x, own.y - y);
    expect(far).toBeGreaterThan(6);
    expect(own.x).toBeGreaterThan(x);
    run(60);
    expect(Math.hypot(own.x - x, own.y - y)).toBeGreaterThan(far * 1.7);
  });

  test("stays within 25 metres of its anchor, and comes loose when you want to sail", () => {
    const { world, town, own, run } = atSea();
    town.sea.wind = [9, 4.5];
    expect(world.canMoor()?.does).toBe("anchor");
    // Not while it still goes fast.
    own.vx = 6;
    expect(world.canMoor()).toBeNull();
    own.vx = 0;
    expect(world.moors()).toBe(true);
    const { x, y } = own;
    world.leave();
    run(150);
    expect(Math.hypot(own.x - x, own.y - y)).toBeGreaterThan(15);
    expect(Math.hypot(own.x - x, own.y - y)).toBeLessThan(26);
    expect(world.ownBoat).toMatchObject({ x, y });
    Object.assign(world.hero, { x: own.x, y: own.y + own.wide / 2 + 0.6 });
    run(0.1);
    expect(world.canMoor()?.does).toBe("free");
    expect(world.getIn()).toBe(true);
    run(1);
    expect(own.moor).toBeTruthy();
    run(1, { gas: 1 });
    expect(own.moor).toBeNull();
    expect(world.ownBoat).toBeNull();
  });

  test("lies still when you tie it up at a pier, also when a storm blows", () => {
    const { world, town, hero, run } = start();
    const [berth] = world.boats(1);
    visitBoat(world, berth?.key ?? "");
    run(0.1);
    world.getIn();
    const own = carOf(hero) as Loose;
    town.sea.wind = [9, 4.5];
    expect(world.canMoor()?.does).toBe("tie");
    expect(world.moors()).toBe(true);
    const { x, y } = own;
    world.leave();
    run(40);
    expect([own.x, own.y]).toEqual([x, y]);
  });

  test("is still there when you come back, but only when it is held (row 480)", () => {
    const stays = (held: boolean) => {
      const { world, town, own, run, hero } = atSea();
      if (held) world.moors();
      world.leave();
      run(0.2);
      Object.assign(hero, { x: SPOT.x, y: SPOT.y, swims: false });
      run(24);
      return town.loose.includes(own);
    };
    expect(stays(true)).toBe(true);
    expect(stays(false)).toBe(false);
  });
});

describe("in the water and at the wheel", () => {
  test("you swim faster when you would run on land (feedback 297)", () => {
    const { world, hero, run } = atSea();
    world.leave();
    run(0.5);
    expect(hero.swims).toBe(true);
    const goes = (wish: { push: number; run?: boolean }) => {
      run(1, { toward: 0, ...wish });
      const { x } = hero;
      run(2, { toward: 0, ...wish });
      return (hero.x - x) / 2;
    };
    const slow = goes({ push: 0.9 });
    expect(slow).toBeGreaterThan(1.2);
    expect(slow).toBeLessThan(2);
    // With Shift, or with a stick that is pushed all the way.
    expect(goes({ push: 0.9, run: true })).toBeGreaterThan(slow * 1.5);
    expect(goes({ push: 1 })).toBeGreaterThan(slow * 1.5);
  });

  test("whoever shoots from a boat does that from their own seat, whichever way they aim (feedback 312)", () => {
    const { town, own } = atSea();
    for (const name of ["bobber", "splashback", "aquaholic", "ferrywell", "tax-haven"]) {
      const v = vehicleOf(name);
      const car = town.free(v, [1, 2, 3], 0.5, own.x + 90, own.y, 0);
      for (const seat of [0, 1]) {
        const { a, b } = seatOf(v, seat);
        for (const dir of [0, 1.5, 3, -1.5]) {
          const w = windowOf(car, dir, seat);
          expect(w.x - car.x, name).toBeCloseTo(a);
          expect(w.y - car.y, name).toBeCloseTo(b);
          // And it still lands where they aim.
          const from = outOf(car, { x: car.x, y: car.y, h: 0, dir }, 30, seat);
          expect(from.x + Math.cos(from.dir) * from.far).toBeCloseTo(car.x + Math.cos(dir) * 30);
          expect(from.y + Math.sin(from.dir) * from.far).toBeCloseTo(car.y + Math.sin(dir) * 30);
        }
      }
      town.remove(car);
    }
  });
});

describe("a boat that is wrecked (feedback 329)", () => {
  /** What happens to one until it is gone, and after how many seconds. */
  const wreck = (name: string, idle: number) => {
    const { town, own, run } = atSea();
    const other = another(town, own, name, 60);
    Object.assign(other, { idle, damage: 100 });
    const seen: { at: number; sunk: number }[] = [];
    let bang = -1;
    let at = 0;
    for (; at < 60 && town.loose.includes(other); at += 0.25) {
      run(0.25);
      if (bang < 0 && other.fuse < -1) bang = at;
      seen.push({ at, sunk: other.sunk ?? 0 });
    }
    return { bang, gone: at, seen, town, other };
  };

  test("explodes first, also when nobody was on it for a long time, and then goes down slowly", () => {
    for (const idle of [0, 500]) {
      const { bang, gone, seen } = wreck("splashback", idle);
      expect(bang).toBeGreaterThan(1.5);
      expect(bang).toBeLessThan(4);
      for (const { at, sunk } of seen) if (at < bang) expect(sunk).toBe(0);
      // It takes about ten seconds, and never jumps.
      expect(gone - bang).toBeGreaterThan(8);
      expect(gone - bang).toBeLessThan(13);
      seen.slice(1).forEach(({ sunk }, k) => {
        expect(sunk - (seen[k]?.sunk ?? 0)).toBeLessThan(0.06);
      });
    }
    // A big one takes longer.
    const big = wreck("tax-haven", 500);
    expect(big.gone - big.bang).toBeGreaterThan(28);
  });

  test("sinks with its stern first, and in the end all of it is under water", () => {
    const { vehicle } = another(atSea().town, atSea().own, "aquaholic", 40);
    const at = (sunk: number) => {
      const own = { vehicle, long: vehicle.long, damage: 100, fuse: -2, dice: 0.3, sunk };
      const { z, pitch } = goesDown(own);
      const end = (vehicle.long / 2) * Math.sin(pitch);
      return { stern: z - end, bow: z + end };
    };
    expect(at(0).stern).toBeCloseTo(0);
    expect(at(0.4).stern).toBeLessThan(at(0.4).bow - 1);
    expect(at(1).bow + vehicle.high).toBeLessThan(0);
  });
});

test("whoever is hit off a bike lands where you can still see them (feedback 304)", () => {
  const { town, hero, run } = start();
  const { x, y } = SPOT;
  const near = (v: string, at: number) => town.free(vehicleOf(v), [90, 90, 90], 0.4, x + at, y, 0);
  const [car, bike] = [near("merrow", 0), near("gravelgrin", 3)];
  Object.assign(bike, { aboard: [mateOf(0.3, 0)], driven: true });
  Object.assign(car, { vx: 24 });
  Object.assign(hero, { x: x - 12, y });
  town.meet(car, bike, () => {});
  expect(bike.aboard).toHaveLength(0);
  const [who] = town.flow.people.walkers;
  if (!who) throw new Error("nobody fell off");
  expect(who.state).toBe("fly");
  // The car does not push them on.
  Object.assign(car, { x: x - 60, vx: 0 });
  run(3);
  const far = Math.hypot(who.x - x, who.y - y);
  expect(far).toBeGreaterThan(4);
  expect(far).toBeLessThan(20);
});
