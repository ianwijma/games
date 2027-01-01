/** People in and out of cars, the ambulance, and how busy it is. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP, speedOf } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { mooringsOf } from "../map/moorings";
import { defaults } from "../map/settings";
import { type City, SPOT, SPOT_STRIDE } from "../map/types";
import { CREW } from "../people/folk";
import type { Body } from "../traffic/body";
import { Flow } from "../traffic/flow";
import { outside } from "../traffic/pavement";
import { planesAt } from "../traffic/planes";
import { Rides } from "../traffic/rides";
import type { Loose } from "./loose";
import { ridersOf } from "./riders";
import { PLAIN, testSpot } from "./testspot";
import type { Wish } from "./wish";
import { World } from "./world";
import { visitAirport } from "./world/visits";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity({ ...defaults(), ...PLAIN });
const hub = city.islands[0] as City["islands"][0];
const HERE = testSpot(city);

type Run = (seconds: number, wish: Partial<Wish>, each?: () => void) => void;
function start(cars = 25, walkers = 40, at = HERE, hour = 14) {
  const rides = Rides.of(city);
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars, walkers, hour });
  const look = (x: number, y: number) => ({ x0: x - 40, y0: y - 30, x1: x + 40, y1: y + 30 });
  flow.advance(100, look(at.x, at.y));
  const world = new World(flow, at.x, at.y, parkedIn);
  let now = 100;
  const run: Run = (seconds, wish, each) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look(world.hero.x, world.hero.y));
      world.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  return { world, flow, run };
}
/** A car out of the traffic, whoever is in it. */
function pull(world: World, b: Body): Loose {
  const car = world.town.outOfTraffic(b);
  if (!car) throw new Error("Not a car");
  return car;
}
/** Stands beside something in the traffic and gets in. */
function take(world: World, b: Body): Loose {
  b.v = 0;
  const off = b.wide / 2 + 0.6;
  Object.assign(world.hero, { x: b.x + b.dy * off, y: b.y - b.dx * off, down: 0, z: 0, car: null });
  expect(world.use()).toBe(true);
  return world.hero.car as Loose;
}

describe("people on the street", () => {
  test("who is hit hard stays down until an ambulance comes, who is hit softly gets up", () => {
    const { flow, run } = start(20, 40);
    const near = flow.people.walkers.filter((w) => w.state === "walk" && !w.leader);
    const [hard, soft] = near as [(typeof near)[0], (typeof near)[0]];
    expect(flow.people.hit(soft, 4, 0)).toBe(true);
    expect(flow.people.hit(hard, 14, 0)).toBe(true);
    run(7, {});
    expect(soft.state).not.toBe("lie");
    expect(hard.state).toBe("lie");
    let [came, medics, seconds, knelt] = [false, 0, 7, 0];
    while (hard.hurt && seconds < 100) {
      run(0.5, {});
      seconds += 0.5;
      came ||= flow.bodies.some((b) => b.vehicle?.name === "ambulance" && b.stop !== null);
      const beside = flow.people.walkers.some(
        (w) => flow.rescue.kneels(w) && Math.hypot(w.x - hard.x, w.y - hard.y) < 1.2,
      );
      if (beside) knelt += 0.5;
      medics = Math.max(medics, flow.people.walkers.filter((w) => w.kind.name === "medic").length);
    }
    expect(came).toBe(true);
    expect(medics).toBe(2);
    expect(seconds).toBeLessThan(75);
    expect(knelt).toBeGreaterThan(3);
    // They get up while the medic is still with them.
    run(0.8, {});
    expect(hard.state).not.toBe("lie");
    const near2 = (w: (typeof near)[0]) => Math.hypot(w.x - hard.x, w.y - hard.y) < 3.5;
    expect(flow.people.walkers.some((w) => w.kind.name === "medic" && near2(w))).toBe(true);
    // And then it drives off again, with both of them.
    run(25, {});
    expect(flow.rescue.runs.length).toBe(0);
    expect(flow.people.walkers.some((w) => w.state === "work")).toBe(false);
  });

  test("the medics help on when somebody runs into their ambulance, and nobody gets up alone", () => {
    const { world, flow, run } = start(20, 40);
    const near = flow.people.walkers.filter((w) => w.state === "walk" && !w.leader);
    const hurt = near.slice(0, 3);
    for (const w of hurt) flow.people.hit(w, 8, 0);
    const van = () => flow.bodies.find((b) => b.vehicle?.name === "ambulance" && b.stop !== null);
    for (let t = 0; t < 60 && !van(); t += 0.5) run(0.5, {});
    // Close by, but nobody is out yet.
    const there = (b: Body) => hurt.some((w) => Math.hypot(w.x - b.x, w.y - b.y) < 25);
    for (let t = 0; t < 40 && !there(van() as Body); t += STEP) run(STEP, {});
    const b = van() as Body;
    expect(flow.rescue.isOut(b)).toBe(false);
    const car = pull(world, b);
    Object.assign(car, { vx: 0, vy: 0, scared: true });
    const medics = () => flow.people.walkers.filter((w) => w.kind.name === "medic");
    const helped = new Set<(typeof near)[0]>();
    run(60, {}, () => {
      for (const w of hurt) {
        if (w.hurt || helped.has(w)) continue;
        expect(medics().some((m) => Math.hypot(m.x - w.x, m.y - w.y) < 1.5)).toBe(true);
        helped.add(w);
      }
    });
    expect(helped.size).toBe(3);
  });

  test("a medic runs from a shot, and comes back to help when it is quiet", () => {
    const { flow, run } = start(20, 40);
    const [hurt] = flow.people.walkers.filter((w) => w.state === "walk" && !w.leader);
    if (!hurt) throw new Error("Nobody here");
    flow.people.hit(hurt, 14, 0);
    const kneeling = () => flow.people.walkers.find((w) => flow.rescue.kneels(w));
    for (let t = 0; t < 100 && !kneeling(); t += 0.25) run(0.25, {});
    const medic = kneeling();
    if (!medic) throw new Error("No medic came");
    const { x, y } = medic;
    flow.people.alarm(x + 2, y, 16);
    let far = 0;
    run(1.5, {}, () => {
      far = Math.max(far, Math.hypot(medic.x - x, medic.y - y));
    });
    expect(far).toBeGreaterThan(3);
    expect(hurt.hurt).toBe(true);
    for (let t = 0; t < 40 && hurt.hurt; t += 0.5) run(0.5, {});
    expect(hurt.hurt).toBe(false);
  });

  test("every crew has clothes of its own", () => {
    const { flow } = start(20, 0);
    const [b] = flow.bodies.filter((o) => o.vehicle);
    if (!b) throw new Error("No car here");
    const crew = (name: string) => {
      const looks = ridersOf(b, "downtown", 14, vehicleOf(name));
      // An armoured van brings more of them.
      expect(looks.length, name).toBe(name === "patrol-van" ? 4 : 2);
      return new Set(looks.map((l) => l.kind.name));
    };
    expect([...crew("ambulance")]).toEqual(["medic"]);
    expect([...crew("fire-engine")]).toEqual(["firefighter"]);
    expect([...crew("patrol")]).toEqual(["officer"]);
    // Everything heavier is of the FBI (feedback 249).
    for (const name of ["patrol-fbi", "patrol-van", "patrol-riot"]) {
      expect([...crew(name)], name).toEqual(["agent"]);
    }
    const all = [CREW.medic, CREW.firefighter, CREW.officer, CREW.agent];
    expect(new Set(all.map((k) => k.tops.join())).size).toBe(4);
    expect(new Set(all.map((k) => k.heads.join())).size).toBe(4);
  });

  test("downtown is much busier than a suburb, and the night is quiet", () => {
    const zoneAt = (zone: string) => {
      const all = [...new Flow(city).finder.blocksIn(-9e3, -9e3, 9e3, 9e3)].filter(
        (b) => b.zone === zone && b.shape.x.length > 3,
      );
      const { shape } = all[Math.floor(all.length / 2)] as (typeof all)[0];
      return { x: shape.x[0] as number, y: shape.y[0] as number };
    };
    const count = (zone: string, hour: number) =>
      start(0, 55, zoneAt(zone), hour).flow.people.walkers.length;
    const [town, homes, night] = [count("downtown", 14), count("suburbs", 14), count("suburbs", 3)];
    expect(town).toBeGreaterThan(homes * 3);
    expect(night).toBeLessThan(homes * 0.4);
    expect(outside(3, "suburbs")).toBeLessThan(0.1);
    expect(outside(1, "downtown")).toBeGreaterThan(0.3);
    expect(outside(24, "suburbs")).toBeCloseTo(outside(0, "suburbs"));
  });
});

describe("people in cars", () => {
  test("the driver of a car you steal gets out, and the others only when it stands still", () => {
    const { world, flow, run } = start(60, 0);
    let [drivers, most] = [0, 0];
    for (let k = 0; k < 14; k++) {
      run(1, {});
      const b = flow.bodies.find((o) => o.vehicle?.family === "family" && o.v < 5);
      if (!b) continue;
      const before = flow.people.walkers.length;
      const car = take(world, b);
      if (flow.people.walkers.length > before) drivers++;
      most = Math.max(most, car.aboard.length);
      const left = car.aboard.length;
      Object.assign(car, { vx: Math.cos(car.dir) * 9, vy: Math.sin(car.dir) * 9 });
      run(0.5, { gas: 1 });
      if (speedOf(car) > 2) expect(car.aboard.length).toBe(left);
      Object.assign(car, { vx: 0, vy: 0 });
      run(4, { brake: 0 });
      expect(car.aboard.length).toBe(0);
    }
    expect(drivers).toBeGreaterThan(4);
    expect(most).toBeGreaterThan(0);
  });

  test("a bus has a driver in uniform and passengers", () => {
    const stop = hub.transit.stops.find((s) => s.system === "bus") ?? HERE;
    const { world, flow, run } = start(0, 1, stop);
    let bus: Body | undefined;
    for (let k = 0; k < 400 && !bus; k++) {
      run(0.5, {});
      bus = flow.bodies.find((b) => b.kind === "bus");
    }
    if (!bus) throw new Error("No bus");
    const car = take(world, bus);
    expect(flow.people.walkers.some((w) => w.kind.name === "driver")).toBe(true);
    expect(car.aboard.length).toBeGreaterThan(3);
  });

  test("they run from a car that burns, and who stays flops out of it", () => {
    const { world, flow, run } = start(60, 0);
    let [ran, flew] = [0, 0];
    for (let k = 0; k < 8; k++) {
      run(1, {});
      const b = flow.bodies.find((o) => o.vehicle?.family === "family");
      if (!b) continue;
      const car = pull(world, b);
      Object.assign(car, { vx: 0, vy: 0, damage: 90 });
      const riders = car.aboard.length;
      expect(riders).toBeGreaterThan(0);
      run(3, {});
      if (car.aboard.length < riders) ran++;
      car.aboard = [...car.aboard, ...pull(world, b).aboard].slice(0, 2);
      const inside = car.aboard.length;
      car.dice = 0.1;
      car.fuse = STEP / 2;
      run(STEP * 2, {});
      if (inside > 0 && flow.people.walkers.some((w) => w.hurt && world.mess.burns(w))) flew++;
    }
    expect(ran).toBeGreaterThan(2);
    expect(flew).toBeGreaterThan(2);
  });

  test("you jump out of a car that drives, roll on, and the car goes on without you", () => {
    const { world, run } = start(0, 0);
    const car = world.town.free(vehicleOf("merrow"), [9, 9, 9], 0.5, HERE.x, HERE.y, 0);
    Object.assign(car, { vx: 14, vy: 0 });
    world.hero.car = car;
    expect(world.use()).toBe(true);
    expect(world.hero.car).toBeNull();
    expect(car.wild).toBe(true);
    const x = world.hero.x;
    run(0.6, {});
    expect(world.hero.x - x).toBeGreaterThan(2);
    expect(world.mess.stains.length).toBeGreaterThan(0);
    run(5, {});
    expect(world.hero.down).toBeLessThanOrEqual(0);
  });

  test("a hard crash can throw you out, and off a bike only a bit sooner", () => {
    const { world } = start(0, 0);
    const crash = (name: string, v: number, dice: number) => {
      const car = world.town.free(vehicleOf(name), [9, 9, 9], dice, HERE.x, HERE.y, 0);
      Object.assign(world.hero, { car, down: 0, z: 0 });
      // Every time as good as new: what the last crash did to them does not count.
      world.vitals.wake();
      world.step({ ...HANDS_OFF, run: false });
      Object.assign(car, { x: HERE.x, y: HERE.y, vx: v, vy: 0, dir: 0, damage: 0 });
      const x = HERE.x + car.long / 2 + 0.45;
      const box = { x, y: HERE.y, dir: 0, long: 1, wide: 30, vx: 0, vy: 0, spin: 0, mass: 0 };
      (world as unknown as { near: { walls: unknown[] } }).near.walls = [box];
      world.step({ ...HANDS_OFF, run: false });
      return world.hero.car === null;
    };
    const often = (name: string, v: number) => {
      let count = 0;
      for (let k = 0; k < 40; k++) if (crash(name, v, k / 40)) count++;
      return count / 40;
    };
    const [car, bike] = [often("merrow", 20), often("gravelgrin", 20)];
    expect(car).toBeGreaterThan(0.1);
    expect(often("merrow", 7)).toBe(0);
    // A bump at the speed of a quiet street does nothing on a bike either.
    expect(often("gravelgrin", 7)).toBe(0);
    expect(bike).toBeGreaterThan(car);
    expect(bike - car).toBeLessThan(0.45);
    expect(often("gravelgrin", 32)).toBeGreaterThan(0.8);
  });

  test("a plane that taxis throws you aside, and one that stands is in the way", () => {
    const { world, flow, run } = start(0, 0);
    expect(visitAirport(world)).toBe(true);
    const all = [-1e6, -1e6, 1e6, 1e6] as const;
    const [parked] = planesAt(city, flow.time, all).filter((p) => p.what === "parked");
    if (!parked) throw new Error("Nothing stands there");
    // Walking at its body from the side.
    const side = (off: number) => [parked.x - parked.dy * off, parked.y + parked.dx * off] as const;
    const [x, y] = side(8);
    Object.assign(world.hero, { x, y, v: 0, down: 0, h: 0, car: null });
    run(3, { toward: Math.atan2(-parked.dx, parked.dy), push: 0.8 });
    const off = Math.hypot(world.hero.x - parked.x, world.hero.y - parked.y);
    expect(off).toBeGreaterThan(2);
    expect(off).toBeLessThan(4);
    // In the way of one that comes: found on the clock, because it follows that.
    let hit = false;
    for (let k = 0; k < 900 && !hit; k++) {
      run(0.5, {});
      const p = planesAt(city, flow.time, all).find((o) => o.v > 8 && o.z < 0.1);
      if (!p || k % 4 !== 0) continue;
      Object.assign(world.hero, {
        x: p.x + p.dx * 21,
        y: p.y + p.dy * 21,
        v: 0,
        down: 0,
        z: 0,
        h: 0,
      });
      run(1, {});
      hit = world.hero.down > 0 || world.hero.z > 0;
    }
    expect(hit).toBe(true);
  });

  test("a pier carries you to the boat", () => {
    const { world } = start(0, 0);
    let piers = 0;
    for (const { spots, spotKind } of city.islands) {
      for (let n = 0; n < spotKind.length; n++) {
        if (spotKind[n] !== SPOT.waterdoor) continue;
        const at = (k: number) => spots[n * SPOT_STRIDE + k] as number;
        const spot = (a: number, b: number) =>
          [at(0) + a * at(2) - b * at(3), at(1) + a * at(3) + b * at(2)] as const;
        piers++;
        for (let a = -4; a < 14; a += 0.5) expect(world.ground(...spot(a, 0)).water).toBe(false);
        expect(world.ground(...spot(12, 5)).water).toBe(false);
        // Beside it there is only water: the boat that was painted there is a real one now, outside the head.
        expect(world.ground(...spot(7, 3.2)).water).toBe(true);
        const [hx, hy] = spot(14, 0);
        const boats = mooringsOf(city).filter((m) => Math.hypot(m.x - hx, m.y - hy) < 4);
        expect(boats.length).toBeGreaterThan(0);
      }
    }
    expect(piers).toBeGreaterThan(0);
  });
});
