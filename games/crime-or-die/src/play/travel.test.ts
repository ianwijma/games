import { describe, expect, test, vi } from "vitest";
import { parkedIn } from "../draw/props";
import { Rides } from "../draw/rides";
import { HANDS_OFF, STEP } from "../drive/car";
import { type City, defaults, makeCity, onMap, type System } from "../map/index";
import { Flow } from "../traffic/flow";
import { type Wish, World } from "./world";

vi.setConfig({ testTimeout: 90_000 });

const city: City = makeCity({ ...defaults(), "transit-mix": "tram-and-express-and-metro" });
const hub = city.islands[0] as City["islands"][0];
const rides = Rides.of(city);

function start() {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 8, walkers: 0, hour: 14 });
  const look = (x: number, y: number) => ({ x0: x - 60, y0: y - 60, x1: x + 60, y1: y + 60 });
  flow.advance(100, look(hub.x, hub.y));
  const world = new World(flow, hub.x, hub.y, parkedIn, undefined, rides);
  const clock = { now: 100 };
  world.time = clock.now;
  const run = (seconds: number, wish: Partial<Wish> = {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      clock.now += STEP;
      world.time = clock.now;
      flow.advance(clock.now, look(world.hero.x, world.hero.y));
      world.step({ ...HANDS_OFF, run: false, ...wish });
    }
  };
  /** Waits until there is something to choose that begins like this, and does it. */
  const choose = (label: string, most = 900) => {
    for (let t = 0; t < most; t += 0.25) {
      const choice = world.choices().find((c) => c.label.startsWith(label));
      if (choice) {
        choice.act();
        return t;
      }
      run(0.25);
    }
    throw new Error(`Never saw "${label}"`);
  };
  return { world, run, choose, clock };
}

describe("public transport", () => {
  test("the board at a platform says when the train really comes", () => {
    const { world, run, choose } = start();
    expect(world.visitStop("metro")).toBe(true);
    choose("To the platform", 1);
    const next = world.board()?.list.find((d) => d.in > 5);
    if (!next) throw new Error("Nothing on the board");
    run(Math.floor(next.in) - 1);
    const later = world
      .board()
      ?.list.find((d) => d.title === next.title && d.towards === next.towards);
    expect(later?.in).toBeLessThan(3);
    run(2.5);
    const now = world
      .board()
      ?.list.find((d) => d.title === next.title && d.towards === next.towards);
    expect(now?.in).toBe(0);
  });

  for (const system of ["metro", "express"] as System[]) {
    test(`down to the ${system}, a ride, and up again somewhere else`, () => {
      const { world, run, choose } = start();
      world.visitStop(system);
      const from = { ...world.hero };
      choose("To the platform", 1);
      expect(world.travels?.level).not.toBeNull();
      // Whatever way they run, they stay on the platform.
      for (let k = 0; k < 12; k++) {
        run(3, { toward: k * 2.4, push: 1, run: true });
        const now = world.travels?.now;
        if (now?.kind !== "platform") throw new Error("Not on a platform any more");
        const { station } = now;
        const off = Math.hypot(world.hero.x - station.x, world.hero.y - station.y);
        expect(off).toBeLessThan(90);
      }
      // Along a platform there is a train within reach sooner or later.
      choose("Get on");
      expect(world.travels?.now?.kind).toBe("ride");
      run(30);
      choose("Get off");
      expect(world.travels?.now?.kind).toBe("platform");
      choose("To the street", 1);
      expect(world.travels?.now).toBeNull();
      const { x, y } = world.hero;
      expect(Math.hypot(x - from.x, y - from.y)).toBeGreaterThan(150);
      run(0.5);
      expect(world.hero.swims).toBe(false);
    });
  }

  test("the board of a bus stop is about its own side of the road, with the stops that follow", () => {
    const { world, run } = start();
    let pairs = 0;
    for (const { transit } of city.islands.slice(0, 1)) {
      for (const [stop] of transit.stops.entries()) {
        const sides = transit.kerbs.filter((k) => k.system === "bus" && k.stop === stop);
        if (sides.length !== 2) continue;
        const boards = sides.map((k) => {
          Object.assign(world.hero, { x: k.x - k.dy * 1.5, y: k.y + k.dx * 1.5 });
          return world.board()?.list ?? [];
        });
        const [here, there] = boards.map((l) => l.map((d) => `${d.title} ${d.towards}`));
        if (!here?.length || !there?.length) continue;
        pairs++;
        for (const d of here) expect(there).not.toContain(d);
        for (const d of boards.flat()) {
          expect(d.via.length).toBeGreaterThan(0);
          expect(d.via.length).toBeLessThanOrEqual(4);
        }
      }
    }
    expect(pairs).toBeGreaterThan(5);
    run(0.1);
  });

  test("on the rails a train throws you back onto the platform", () => {
    const { world, run, choose } = start();
    world.visitStop("metro");
    choose("To the platform", 1);
    const now = world.travels?.now;
    if (now?.kind !== "platform") throw new Error("Not on a platform");
    const { station } = now;
    const high = world.travels?.level?.high ?? 0;
    // Down onto the rails: from a platform beside them to the middle, or out from one in the middle.
    const f = station.floors[now.floor];
    const b = f && f.b[0] > 0 ? f.b[0] - 2 : f && f.b[1] < 0 ? f.b[1] + 2 : (f?.b[1] ?? 0) + 2;
    [world.hero.x, world.hero.y] = onMap(station, 0, b);
    run(0.1);
    expect(world.travels?.level?.high).toBeLessThan(high - 0.5);
    let [thrown, highest] = [false, 0];
    for (let t = 0; t < 400 && !(thrown && world.hero.down <= 0); t += 0.05) {
      run(0.05);
      highest = Math.max(highest, world.hero.z);
      if (world.hero.down > 0) thrown = true;
    }
    expect(thrown).toBe(true);
    expect(highest).toBeGreaterThan(0.4);
    expect(world.travels?.now?.kind).toBe("platform");
    expect(world.travels?.level?.high).toBeCloseTo(high);
  });

  for (const system of ["tram", "bus"] as System[]) {
    test(`on the ${system} at a stop, and off at another one`, () => {
      const { world, run, choose } = start();
      expect(world.visitStop(system)).toBe(true);
      const from = { ...world.hero };
      expect(world.board()?.list.length).toBeGreaterThan(0);
      choose("Get on");
      const now = world.travels?.now;
      expect(now?.kind === "ride" && now.system).toBe(system);
      for (let t = 0; t < 240; t++) {
        run(1);
        if (Math.hypot(world.hero.x - from.x, world.hero.y - from.y) > 150) break;
      }
      choose("Get off");
      expect(Math.hypot(world.hero.x - from.x, world.hero.y - from.y)).toBeGreaterThan(100);
      run(0.5);
      expect(world.hero.swims).toBe(false);
      // And from there you simply walk on.
      const at = { ...world.hero };
      run(2, { toward: Math.atan2(at.dy, at.dx), push: 0.8 });
      expect(Math.hypot(world.hero.x - at.x, world.hero.y - at.y)).toBeGreaterThan(1);
    });
  }
});
