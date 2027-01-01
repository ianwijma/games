/** What an explosion does: how far it reaches, what it sets on fire, trams, and who gets the money. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { TRAMCAR, trafficIn, trailerOf, vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { type City, SPOT } from "../map/types";
import type { Body } from "../traffic/body";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { bangOf } from "./bang";
import type { Loose } from "./loose";
import { PLAIN, testSpot } from "./testspot";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

function start(cars = 0, at = HERE) {
  const rides = Rides.of(city);
  const flow = new Flow(city, rides.street());
  rides.live = flow;
  Object.assign(flow, { cars, walkers: 0, hour: 14 });
  const look = (x: number, y: number) => ({ x0: x - 60, y0: y - 60, x1: x + 60, y1: y + 60 });
  flow.advance(100, look(at.x, at.y));
  const world = new World(flow, at.x, at.y, parkedIn);
  // Far enough away to stay on their feet.
  Object.assign(world.hero, { x: at.x, y: at.y + 45 });
  let now = 100;
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look(at.x, at.y));
      world.step({ ...HANDS_OFF, run: false });
      each?.();
    }
  };
  const make = (name: string, x: number, y: number, dir = 0): Loose => {
    const car = world.town.free(vehicleOf(name), [200, 60, 60], 0.4, x, y, dir);
    car.aboard = [];
    return car;
  };
  /** Blows this one up now. */
  const blow = (car: Loose) => Object.assign(car, { damage: 100, fuse: STEP });
  return { world, flow, rides, run, make, blow };
}
/** Trams that drive close to a spot. */
const tramsOf = (flow: Flow): Body[] => flow.bodies.filter((b) => b.kind === "tram");

/** Where a tram is when the tests begin. */
function whereTramsAre(): { x: number; y: number } {
  const rides = Rides.of(city);
  for (const s of rides.street()) {
    if (s.kind !== "tram") continue;
    for (let number = 0; number < s.count; number++) {
      const place = s.place(number, 100);
      const [x, y] = (place && s.legs[place.leg]?.spot(place.at)) ?? [];
      if (x !== undefined && y !== undefined) return { x, y };
    }
  }
  throw new Error("No tram");
}

describe("how big a bang is", () => {
  const size = (name: string) => {
    const v = vehicleOf(name);
    return bangOf({ vehicle: v, long: v.long, trailer: null }).pushes;
  };
  test("from a scooter to a petrol truck it only gets bigger", () => {
    const sizes = ["zizzer", "merrow", "cratewell", "citybus", TRAMCAR, "slosher"].map(size);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(size("zizzer")).toBeLessThan(6);
    expect(size("slosher")).toBeGreaterThan(size("merrow") * 3);
  });
});

describe("fire that spreads", () => {
  test("cars around a bus burn, and explode a bit later", () => {
    const { world, run, make, blow } = start();
    const bus = make("citybus", HERE.x, HERE.y);
    const near = make("merrow", HERE.x + 15, HERE.y);
    const far = make("merrow", HERE.x + 30, HERE.y);
    blow(bus);
    run(STEP * 3);
    expect(near.damage).toBeGreaterThanOrEqual(85);
    expect(near.fuse).toBeGreaterThan(0.8);
    expect(far.fuse).toBe(Infinity);
    const blasts = () => world.effects.filter((e) => e.kind === "blast").length;
    expect(blasts()).toBe(1);
    run(5);
    expect(near.fuse).toBeLessThan(0);
    expect(blasts()).toBeGreaterThanOrEqual(2);
  });

  test("an ordinary car only pushes away what stands a bit further off", () => {
    const { run, make, blow } = start();
    blow(make("merrow", HERE.x, HERE.y));
    const other = make("merrow", HERE.x + 7, HERE.y);
    run(STEP * 3);
    expect(other.fuse).toBe(Infinity);
    expect(other.damage).toBeGreaterThan(20);
    expect(other.damage).toBeLessThan(85);
  });

  test("whoever began it gets the money for all of it", () => {
    const { world, flow, run, make, blow } = start();
    const bus = make("citybus", HERE.x, HERE.y);
    const cars = [-15, -10, 10, 15].map((d) => make("merrow", HERE.x + d, HERE.y));
    // Another player pushed these a while ago. They stand where the first does.
    const { x, y } = world.hero;
    const other = new World(flow, x, y, parkedIn, undefined, undefined, world.town);
    Object.assign(other.hero, { x, y });
    const theirs = other.score;
    for (const c of cars) c.by = other;
    bus.by = world;
    const before = world.score;
    blow(bus);
    run(6);
    expect(cars.every((c) => c.fuse < 0)).toBe(true);
    // The same model over and over pays less: see `combo.ts`.
    expect(world.score - before).toBeGreaterThan(350 * 3);
    expect(other.score).toBe(theirs);
  });
});

describe("trams", () => {
  const spot = whereTramsAre();

  test("a big explosion throws one off its rails, and its cars go one after the other", () => {
    const { world, flow, rides, run, make, blow } = start(0, spot);
    const [tram] = tramsOf(flow);
    if (!tram) throw new Error("No tram");
    const { service, number } = tram;
    const truck = make("slosher", tram.x - tram.dy * 8, tram.y + tram.dx * 8);
    truck.by = world;
    const before = world.score;
    blow(truck);
    run(STEP * 3);
    const cars = world.loose.filter((c) => c.vehicle.name === TRAMCAR);
    expect(cars.length).toBe(3);
    expect(flow.bodies.includes(tram)).toBe(false);
    // The timetable knows it too, so nobody sees it drive on.
    expect(flow.missing(service?.id ?? -1, number)).toBe(true);
    expect(rides.where({ service: service?.id ?? -1, number }, 100.2)).toBeNull();
    const moments = new Map<Loose, number>();
    let t = 0;
    run(8, () => {
      t += STEP;
      for (const c of cars) if (c.fuse < 0 && !moments.has(c)) moments.set(c, t);
    });
    const [first = 0, second = 0, third = 0] = [...moments.values()];
    expect(moments.size).toBe(3);
    // So far apart that you see three of them.
    expect(second - first).toBeGreaterThan(0.25);
    expect(third - second).toBeGreaterThan(0.25);
    expect(world.score - before).toBeGreaterThanOrEqual(1000 + 3 * 600);
  });

  test("it takes a few hard hits of something heavy", () => {
    const { world, flow } = start(0, spot);
    const [tram] = tramsOf(flow);
    if (!tram) throw new Error("No tram");
    const hit = () => world.town.batter(tram, 40, world, tram.x, tram.y);
    hit();
    hit();
    expect(world.loose.length).toBe(0);
    hit();
    const cars = world.loose.filter((c) => c.vehicle.name === TRAMCAR);
    expect(cars.length).toBe(3);
    expect(cars.filter((c) => c.damage >= 100).length).toBe(1);
    expect(cars.every((c) => c.by === world)).toBe(true);
  });

  test("nobody gets into what is left of one", () => {
    const { world, flow } = start(0, spot);
    const [tram] = tramsOf(flow);
    if (!tram) throw new Error("No tram");
    const [car] = world.town.derail(tram, null);
    if (!car) throw new Error("No car");
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    Object.assign(world.hero, { x: car.x - s * 2, y: car.y + c * 2 });
    expect(world.within()?.label).not.toBe("Tram");
  });
});

const TOWN = ["downtown", "waterfront", "suburbs", "poor-side"] as const;
describe("petrol trucks", () => {
  test("you meet one now and then in every zone where people live and work", () => {
    const zones = [...TOWN, "industry", "highway"] as const;
    const share = (zone: (typeof zones)[number]) => {
      const n = 60;
      let found = 0;
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < n; k++) {
          const v = trafficIn(zone, 30, 12, [(i + 0.5) / n, (k + 0.5) / n]);
          if (v.name === "slosher") found++;
          else if (v.trailers) {
            for (let t = 0; t < 10; t++) {
              if (trailerOf(v, zone, (t + 0.5) / 10) === "tank") found += 0.1;
            }
          }
        }
      }
      return found / (n * n);
    };
    for (const zone of zones) expect(share(zone), zone).toBeGreaterThan(0.006);
    expect(share("industry")).toBeGreaterThan(0.06);
    expect(share("highway")).toBeGreaterThan(0.03);
  });

  test("they stand at filling stations", () => {
    const count = (kind: number) =>
      city.islands.reduce((sum, o) => sum + o.spotKind.filter((k) => k === kind).length, 0);
    const stations = count(SPOT.canopy);
    expect(stations).toBeGreaterThan(5);
    expect(count(SPOT.petroltruck)).toBeGreaterThan(stations * 0.3);
  });
});
