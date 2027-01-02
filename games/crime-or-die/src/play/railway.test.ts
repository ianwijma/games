/** The railway as a place to be: into a station and out, over the tracks, on the bridge over the sea, and before a train. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { along, pointAt } from "../map/along";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { inCutting, onMap } from "../map/stations";
import { type City, RAIL_STRIDE, type Station, type TransitLine } from "../map/types";
import { Flow } from "../traffic/flow";
import { Overpasses } from "../traffic/overpasses";
import { Rides } from "../traffic/rides";
import type { Loose } from "./loose";
import { isStanding, takesAlong, trainAt } from "./tracks";
import type { Wish } from "./wish";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity(defaults());
const rides = Rides.of(city);
const main = city.islands[0] as City["islands"][0];
const line = main.transit.lines.find((l) => l.system === "train") as TransitLine;
const stations = main.transit.stations.filter(inCutting);
const central = stations.find((s) => s.plan === "central") as Station;
const halfOf = (s: Station) => s.floors.find((f) => f.kind === "hall")?.b[1] ?? 0;
const EMPTY = { cars: 0, walkers: 0, hour: 14 };

function start(x = central.x, y = central.y) {
  const flow = new Flow(city);
  Object.assign(flow, EMPTY);
  const world = new World(flow, x, y, parkedIn, undefined, rides);
  const { hero, travels } = world;
  if (!travels) throw new Error("no trains");
  const run = (seconds: number, wish: Partial<Wish> = {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      world.time += STEP;
      world.step({ ...HANDS_OFF, run: false, ...wish });
    }
  };
  /** Walks to a spot in a station, straight on. */
  const goTo = (s: Station, a: number, b: number, seconds = 12) => {
    const [gx, gy] = onMap(s, a, b);
    for (let t = 0; t < seconds; t += 0.1) {
      const [dx, dy] = [gx - hero.x, gy - hero.y];
      if (Math.hypot(dx, dy) < 0.5) break;
      run(0.1, { toward: Math.atan2(dy, dx), push: 1 });
    }
    return Math.hypot(gx - hero.x, gy - hero.y);
  };
  const put = (px: number, py: number, h = 0) => {
    Object.assign(hero, { x: px, y: py, h, z: 0, v: 0, vx: 0, vy: 0 });
    run(0.05);
  };
  return { world, hero, travels, run, goTo, put };
}
/** On the street beside a station, at one end of its deck. */
function beside(s: Station) {
  const side = Math.sign(s.ways.find((w) => w.kerb !== undefined)?.from[1] ?? 1);
  const all = start();
  all.put(...onMap(s, 0, side * (halfOf(s) + 5)));
  return { ...all, side };
}
/** So many metres along the line, and beside its middle. */
function onLine(d: number, off: number): [number, number] {
  const [x, y, dx, dy] = pointAt(line.path, d);
  return [x - dy * off, y + dx * off];
}
const railsAt = (d: number): [high: number, apart: number] => {
  let i = 0;
  while ((line.rails[i] as number) < d) i += RAIL_STRIDE;
  return [line.rails[i + 1] as number, line.rails[i + 2] as number];
};
const long = line.rails[line.rails.length - RAIL_STRIDE] as number;

describe("a station of the railway", () => {
  test("you walk in from the street, down the stairs, and the board knows the train", () => {
    for (const s of stations) {
      const { world, hero, travels, goTo, side } = beside(s);
      expect(travels.now).toBeNull();
      expect(goTo(s, 0, side * (halfOf(s) - 2.5))).toBeLessThan(0.6);
      expect(travels.now?.kind).toBe("station");
      expect(hero.h).toBeCloseTo(0, 1);
      const wide = s.floors.find((f) => f.kind === "hall")?.a[1] ?? 0;
      goTo(s, wide - 1.2, 0);
      expect(goTo(s, wide + 12, 0)).toBeLessThan(0.6);
      expect(hero.h).toBeCloseTo(-4.2, 1);
      // At the end of the line it leaves from one side, and the other side says so.
      const boards = [2.5, -2.5].map((b) => {
        goTo(s, wide + 12, b);
        return world.board();
      });
      const [first] = boards.flatMap((b) => b?.list ?? []);
      expect(first?.title).toBe("Train");
      for (const b of boards) expect((b?.list.length ?? 0) > 0 || b?.ends).toBe(true);
    }
  });

  test("beside the spare tracks of the big station no train comes, and the board says so", () => {
    const { world, travels, hero } = start();
    const walk = travels.walkOf(0, central.stop);
    central.floors.forEach((f, floor) => {
      if (f.kind !== "platform") return;
      const b = (f.b[0] + f.b[1]) / 2;
      const at = walk.onPlatform(central, floor, ...onMap(central, 30, b + 2.5));
      Object.assign(hero, { x: at.x, y: at.y });
      travels.now = { kind: "station", island: 0, stop: central.stop, walk, at: at.at };
      const boards = [world.board()];
      Object.assign(hero, walk.onPlatform(central, floor, ...onMap(central, 30, b - 2.5)));
      boards.push(world.board());
      const count = boards.filter((o) => (o?.list.length ?? 0) > 0).length;
      expect(count, `platform at ${b}`).toBe(Math.abs(b) < 1 ? 1 : 0);
    });
  });

  test("on two of the spare tracks a train is parked, and nobody walks or drives through it", () => {
    const { hero, travels, goTo } = start();
    for (const kind of ["coach", "wagon"]) {
      const cars = central.things.filter((t) => t.kind === kind);
      expect(cars.length).toBeGreaterThan(3);
      const own = cars[2] as (typeof cars)[0];
      const [a, b] = [(own.a[0] + own.a[1]) / 2, (own.b[0] + own.b[1]) / 2];
      // It stands between two of the platforms, or beside one, and never in one.
      for (const f of central.floors.filter((o) => o.kind === "platform")) {
        expect(own.b[1] <= f.b[0] || own.b[0] >= f.b[1]).toBe(true);
      }
      // From the platform beside it straight on: they stop at its side.
      const floor = central.floors.findIndex(
        (f) => f.kind === "platform" && Math.min(...f.b.map((e) => Math.abs(e - b))) < 2.6,
      );
      const f = central.floors[floor] as (typeof central.floors)[0];
      const walk = travels.walkOf(0, central.stop);
      const from = walk.onPlatform(central, floor, ...onMap(central, a, (f.b[0] + f.b[1]) / 2));
      Object.assign(hero, { x: from.x, y: from.y });
      travels.now = { kind: "station", island: 0, stop: central.stop, walk, at: from.at };
      expect(goTo(central, a, b, 5)).toBeGreaterThan(1.4);
      // And a wall for who drives there.
      const [x, y] = onMap(central, a, b);
      const walls = new Overpasses(city).wallsNear(x, y, 8);
      expect(walls.some((w) => w.h < -4 && Math.hypot(w.x - x, w.y - y) < 6)).toBe(true);
    }
  });

  test("from the platform you can step on the rails, walk away through the cutting, and come back", () => {
    const { hero, travels, goTo, put } = beside(central);
    const [far] = onMap(central, 24, 0);
    expect(Number.isFinite(far)).toBe(true);
    // Straight onto the platform.
    const walk = travels.walkOf(0, central.stop);
    const at = walk.onPlatform(central, 0, ...onMap(central, 40, 0));
    put(at.x, at.y);
    travels.now = { kind: "station", island: 0, stop: central.stop, walk, at: at.at };
    goTo(central, 40, 5.6);
    expect(travels.now?.kind === "station" && travels.now.at.on.kind).toBe("rails");
    goTo(central, 58, 7.5);
    expect(travels.now).toBeNull();
    expect(hero.h).toBeCloseTo(-5, 1);
    // And back in over the rails.
    goTo(central, 40, 5.6);
    expect(travels.now).not.toBeNull();
    goTo(central, 40, 1);
    expect(hero.h).toBeCloseTo(-4.2, 1);
  });

  test("a fence keeps you on the street, and whoever is thrown over it falls into the cutting", () => {
    const { world, hero, run, put } = start();
    const half = main.waters.find((w) => w.kind === "railway")?.line[2] ?? 0;
    put(...onLine(400, half + 0.4));
    const [x, y] = onLine(400, 0);
    run(3, { toward: Math.atan2(y - hero.y, x - hero.x), push: 1, run: true });
    expect(hero.h).toBeCloseTo(0, 1);
    expect(world.vitals.health).toBe(100);
    // Over it, the way a car throws somebody.
    put(...onLine(400, half - 3));
    run(3);
    expect(hero.h).toBeCloseTo(-5, 1);
    expect(world.vitals.health).toBeLessThan(100);
  });
});

describe("the bridge over the sea", () => {
  test("carries whoever is there, all the way to the middle, and not who swims below it", () => {
    const { floors, ground } = start().world.town;
    let first = 0;
    while (railsAt(first)[0] < 0.4) first += 5;
    for (let d = first; d < long - 5; d += 15) {
      const [high] = railsAt(d);
      for (const off of [-3.5, 0, 3.5]) {
        const [x, y] = onLine(d, off);
        const z = floors.at(x, y, high + 0.2)?.z ?? -99;
        expect(z, `${d} m along`).toBeGreaterThan(high - 0.8);
        expect(ground.at(x, y, false, z).water, `${d} m along`).toBe(false);
        if (high > 3) expect(ground.at(x, y, true, 0).water, `below, ${d} m along`).toBe(true);
      }
    }
  });

  test("from the cutting to the bridge there is no gap", () => {
    const { hero, put, run } = start();
    let begin = 0;
    while (railsAt(begin)[0] < -4.5) begin += 5;
    put(...onLine(begin, 0));
    // They come down there first.
    run(4);
    expect(hero.h).toBeLessThan(-3.5);
    // Along the line, over the end of the cutting. Not when a train comes.
    vi.spyOn(rides, "over").mockReturnValue(null);
    for (let t = 0; t < 90 && hero.h < 2; t += 0.1) {
      const [x, y] = onLine(along(line.path, hero.x, hero.y) + 4, 0);
      run(0.1, { toward: Math.atan2(y - hero.y, x - hero.x), push: 1, run: true });
    }
    vi.restoreAllMocks();
    expect(hero.h).toBeGreaterThan(2);
    expect(hero.swims).toBeFalsy();
  });
});

/**
 * The map is bent after everything on it was laid out, so in every city the cutting is a bit wider or narrower, and the line lies
 * another way. In each of these something was wrong once: no way in, a hole beside the deck, a platform in a bend.
 */
describe.each(["side-1", "side-9", "side-13", "side-26", "side-27"])("in the city %s", (seed) => {
  const other = makeCity({ ...defaults(), seed });
  const trains = Rides.of(other);
  const flow = new Flow(other);
  Object.assign(flow, EMPTY);
  const world = new World(flow, 0, 0, parkedIn, undefined, trains);
  const { hero } = world;
  const still = { z: 0, v: 0, vx: 0, vy: 0, vz: 0, down: 0, swims: false };
  const walkTo = (x: number, y: number, seconds: number, run = false) => {
    for (let t = 0; t < seconds; t += STEP) {
      const [ex, ey] = [x - hero.x, y - hero.y];
      world.time += STEP;
      const push = Math.hypot(ex, ey) > 0.4 ? 1 : 0;
      world.step({ ...HANDS_OFF, run, toward: Math.atan2(ey, ex), push });
    }
  };
  const own = other.islands.flatMap(({ transit }) =>
    transit.stations.filter(inCutting).map((s) => ({ s, transit })),
  );

  test("you get into every station, and at a side that is shut you stay on the street", () => {
    expect(own.length).toBeGreaterThan(1);
    for (const { s } of own) {
      const hall = s.floors.find((f) => f.kind === "hall") as Station["floors"][0];
      const open = [1, -1].filter((side) =>
        s.ways.some((w) => w.kerb !== undefined && Math.sign(w.from[1]) === side),
      );
      expect(open.length, s.plan).toBeGreaterThan(0);
      for (const side of [1, -1]) {
        const edge = side > 0 ? hall.b[1] : -hall.b[0];
        const [x, y] = onMap(s, 0, side * (edge + 5));
        Object.assign(hero, { x, y, h: 0, ...still });
        if (world.travels) world.travels.now = null;
        const [gx, gy] = onMap(s, 0, side * (edge - 3));
        walkTo(gx, gy, 3);
        expect(hero.h, `${s.plan}, side ${side}`).toBeCloseTo(0, 1);
        const inside = Math.hypot(gx - hero.x, gy - hero.y);
        if (open.includes(side)) {
          expect(world.travels?.now?.kind, `${s.plan}, side ${side}`).toBe("station");
          expect(inside).toBeLessThan(0.8);
        } else expect(inside).toBeGreaterThan(2);
      }
    }
  });

  test("along a platform the track is straight", () => {
    for (const { s, transit } of own) {
      const { path } = transit.lines[s.line] as TransitLine;
      const at = along(path, s.x, s.y);
      for (let a = -48; a <= 48; a += 8) {
        const [x, y] = pointAt(path, at + a);
        expect(Math.abs((y - s.y) * s.dx - (x - s.x) * s.dy), s.plan).toBeLessThan(0.1);
      }
    }
  });

  test("on foot you get from the cutting onto the bridge, and never into the water", () => {
    vi.spyOn(trains, "over").mockReturnValue(null);
    for (const { transit } of other.islands) {
      const rail = transit.lines.find((l) => l.system === "train");
      if (!rail) continue;
      let i = 0;
      while ((rail.rails[i + 1] as number) < -2) i += RAIL_STRIDE;
      const begins = rail.rails[i] as number;
      const [x, y] = pointAt(rail.path, begins);
      Object.assign(hero, { x, y, ...still });
      if (world.travels) world.travels.now = null;
      walkTo(x, y, 0.05);
      Object.assign(hero, { x, y, h: rail.rails[i + 1] as number, ...still });
      for (let d = begins + 6; d < begins + 90; d += 6) {
        const [gx, gy] = pointAt(rail.path, d);
        walkTo(gx, gy, 1.1, true);
        expect(hero.swims, `${d - begins} m further`).toBeFalsy();
      }
      expect(hero.h).toBeGreaterThan(1.5);
    }
    vi.restoreAllMocks();
  });
});

describe("before a train", () => {
  /** When and where one drives by at full speed, far from every station. */
  const passes = () => {
    const spot = 500;
    for (const side of [1, -1]) {
      const [x, y] = onLine(spot, side * railsAt(spot)[1]);
      for (let time = 0; time < 900; time += 0.1) {
        const train = trainAt(rides, x, y, -5, time);
        if (train && !isStanding(train)) return { x, y, time, train };
      }
    }
    throw new Error("nothing passes");
  };

  test("it throws whoever stands there, and that hurts", () => {
    const { x, y, time } = passes();
    const { world, hero, run } = start();
    Object.assign(hero, { x, y, h: -5 });
    world.time = time - 0.3;
    const before = world.vitals.health;
    run(1);
    expect(world.vitals.health).toBeLessThan(before);
    expect(hero.down > 0 || hero.z > 0 || world.vitals.condition !== "up").toBe(true);
  });

  test("on the street above it nobody feels a thing", () => {
    const { x, y, time } = passes();
    expect(trainAt(rides, x, y, 0, time)).toBeNull();
    expect(trainAt(rides, x, y, -4, time)).not.toBeNull();
  });

  test("it takes a car along, once, and wrecks a lot of it", () => {
    const { x, y, time, train } = passes();
    const car = {
      ...{ x, y, h: -5, dir: 0.3, vx: 0, vy: 0, vh: 0, spin: 0 },
      ...{ long: 4.4, wide: 1.9, mass: 1300, damage: 0 },
    } as unknown as Loose;
    const hard = takesAlong(rides, car, time);
    expect(hard).toBeGreaterThan(10);
    expect(car.damage).toBeGreaterThan(30);
    // Along with the train, and a bit faster.
    const v = Math.hypot(train.vx, train.vy);
    expect((car.vx * train.vx + car.vy * train.vy) / v).toBeGreaterThan(v);
    const { damage } = car;
    takesAlong(rides, car, time);
    expect(car.damage - damage).toBeLessThan(25);
  });

  /**
   * A car that rolls into the side of one, past its nose, at so many metres per second: what that does to it until it is clear of it.
   * `slant`: how much of that it goes along with the train, or against it.
   */
  const intoSide = (speed: number, slant = 0, later = 0) => {
    const { x, y, time, train } = passes();
    const v = Math.hypot(train.vx, train.vy);
    const [ux, uy] = [train.vx / v, train.vy / v];
    const [along, at] = [slant * speed, 7];
    const car = {
      ...{ x: x - uy * at, y: y + ux * at, h: -5, vh: 0, spin: 0, damage: 0 },
      ...{ vx: uy * speed + ux * along, vy: -ux * speed + uy * along },
      ...{ long: 4.4, wide: 1.9, mass: 1300 },
    } as unknown as Loose;
    car.dir = Math.atan2(car.vy, car.vx);
    const blows: number[] = [];
    let touched = 0;
    for (let t = 0; t < 2; t += STEP) {
      car.x += car.vx * STEP;
      car.y += car.vy * STEP;
      // It is there when the front of the train is about forty metres past.
      const now = time + 1.1 + later - (at - 3.5) / speed + t;
      const { damage } = car;
      const hard = takesAlong(rides, car, now);
      if (hard > 0) blows.push(hard);
      if (car.damage > damage) touched++;
    }
    const aside = (car.y - y) * ux - (car.x - x) * uy;
    return { car, blows, touched, aside, v, goes: car.vx * ux + car.vy * uy };
  };

  test("its side is a wall: only how fast they drive into it counts, and it scrapes (feedback 363)", () => {
    for (const [speed, least, most] of [
      [3, 0, 6],
      [8, 5, 20],
      [15, 40, 65],
    ] as const) {
      const { car, blows, touched, aside, v, goes } = intoSide(speed);
      expect(touched, `${speed}`).toBeGreaterThan(0);
      // One blow, as hard as they drove into it. The rest is scraping.
      expect(blows, `${speed}`).toEqual([expect.closeTo(speed, 3)]);
      expect(car.damage, `${speed}`).toBeGreaterThan(least);
      expect(car.damage, `${speed}`).toBeLessThan(most);
      // Off it again, on the side where they came from, and not thrown along with it.
      expect(aside, `${speed}`).toBeGreaterThan(3);
      expect(goes, `${speed}`).toBeGreaterThan(0);
      expect(goes, `${speed}`).toBeLessThan(v / 2);
      expect(Math.abs(car.spin), `${speed}`).toBeLessThan(3);
    }
    // At a slant too, with the train and against it, and at every moment: the edge of a train is not quite straight.
    for (const slant of [0, 1, -1]) {
      for (let later = 0; later < 0.12; later += 0.01) {
        const { damage } = intoSide(8, slant, later).car;
        expect(damage, `${slant}, ${later.toFixed(2)} s later`).toBeLessThan(25);
      }
    }
  });

  test("its nose is not: who stands there is wrecked, also close to the edge of the track (feedback 363)", () => {
    const { x, y, time, train } = passes();
    const v = Math.hypot(train.vx, train.vy);
    for (const off of [0, 0.8, -0.8]) {
      const car = {
        ...{ x: x - (train.vy / v) * off, y: y + (train.vx / v) * off, h: -5, dir: 0.3 },
        ...{ vx: 0, vy: 0, vh: 0, spin: 0, long: 4.4, wide: 1.9, mass: 1300, damage: 0 },
      } as unknown as Loose;
      let hard = 0;
      for (let t = time - 0.5; hard === 0 && t < time + 1; t += STEP) {
        hard = takesAlong(rides, car, t);
      }
      expect(hard, `${off}`).toBeCloseTo(v, 0);
      expect(car.damage, `${off}`).toBe(100);
    }
  });

  test("its edge is straight, so its nose does not miss who drives right past it (feedback 363)", () => {
    const { x, y, time, train } = passes();
    const v = Math.hypot(train.vx, train.vy);
    const [ux, uy] = [train.vx / v, train.vy / v];
    for (const side of [1.78, -1.78]) {
      const beside = (along: number, t: number) =>
        trainAt(rides, x + ux * along - uy * side, y + uy * along + ux * side, -5, t);
      for (let along = -1.5; along < 1.5; along += 0.05) {
        expect(beside(along, time + 1), `${side}, ${along.toFixed(2)}`).not.toBeNull();
      }
      // It is no wider than it was.
      const wider = trainAt(rides, x - uy * side * 1.03, y + ux * side * 1.03, -5, time + 1);
      expect(wider, `${side}`).toBeNull();
      // Against it at seventy, and every time the clock is somewhere else between two steps.
      for (let late = 0; late < STEP; late += STEP / 20) {
        const car = {
          ...{ x: 0, y: 0, h: -5, dir: Math.atan2(-uy, -ux), vx: -ux * 20, vy: -uy * 20 },
          ...{ vh: 0, spin: 0, long: 4.4, wide: 1.9, mass: 1300, damage: 0 },
        } as unknown as Loose;
        let hard = 0;
        for (let t = time - 0.3 + late; car.damage === 0 && t < time + 0.5; t += STEP) {
          const along = -20 * (t - time);
          Object.assign(car, { x: x + ux * along - uy * side, y: y + uy * along + ux * side });
          hard = takesAlong(rides, car, t);
        }
        expect(hard, `${side}, ${late.toFixed(4)} s later`).toBeGreaterThan(v + 19);
      }
    }
  });

  test("what is its nose and what its side is the same however fast they go, and wherever they come from (feedback 363)", () => {
    /** A straight train of eighty metres that goes to the right, so fast. Its front is at 0 when the clock is. */
    const straight = (v: number) => ({
      over: (x: number, y: number, now: number) => {
        // With a round end, as the real ones.
        const ahead = x - v * now;
        const beside = Math.hypot(Math.max(0, ahead, -80 - ahead), y) < 1.75;
        return beside ? { x: Math.min(x, v * now), y: 0, vx: v, vy: 0, high: -5 } : null;
      },
    });
    /** Drives on from there until they touch. The blow, and whether it was thrown along with the train. */
    const meets = (v: number, from: [number, number], goes: [number, number], late: number) => {
      const car = {
        ...{ x: from[0], y: from[1], h: -5, dir: Math.atan2(goes[1], goes[0] || 1e-9) },
        ...{ vx: goes[0], vy: goes[1], vh: 0, spin: 0, damage: 0 },
        ...{ long: 4.4, wide: 1.9, mass: 1300 },
      } as unknown as Loose;
      for (let t = late; t < 12; t += STEP) {
        const hard = takesAlong(straight(v) as never, car, t);
        // Its nose takes them along, a bit faster than it goes itself.
        if (hard > 0) return { hard, isNose: Math.abs(car.vx - v * 1.08) < 1e-6 };
        car.x += car.vx * STEP;
        car.y += car.vy * STEP;
      }
      return null;
    };
    for (let late = 0; late < STEP; late += STEP / 5) {
      for (const v of [2, 5, 15, 37]) {
        const what = `${v} m/s, ${late.toFixed(4)} s`;
        // Head on, at every speed, also when they are not quite in the middle of the track.
        for (const own of [0, 5, 18]) {
          for (const y of [0, 1]) {
            const far = (v + own) * 1.5;
            const blow = meets(v, [far + 4, y], [-own, 0], late);
            if (v + own > 2.5) {
              expect(blow?.isNose, `head on at ${own}, ${what}`).toBe(true);
              expect(blow?.hard, `head on at ${own}, ${what}`).toBeCloseTo(v + own, 6);
            }
          }
        }
        // It catches up with who drives the same way, and who drives into the back of it is no better off.
        if (v > 10) {
          expect(meets(v, [20, 0], [v - 8, 0], late)?.isNose, `from behind, ${what}`).toBe(true);
        }
        expect(meets(v, [-100, 0], [v + 9, 0], late)?.isNose, `into its back, ${what}`).toBe(true);
        // Faster than the train, and then across right in front of it: the round of its nose clips them, half a metre ahead of its side.
        const [far, aside] = [18, 8];
        const dir = Math.atan2(-aside, v + far);
        const until = (9 + Math.sin(dir) * 1.848 - 1.68) / aside;
        const across = meets(
          v,
          [0.5 - Math.cos(dir) * 1.848 - far * until, 9],
          [v + far, -aside],
          late,
        );
        expect(across?.isNose, `across its nose, ${what}`).toBe(true);
        // Into its side, straight on and at a slant, halfway along it.
        for (const own of [5, 12]) {
          for (const slant of [0, 0.7, -0.7]) {
            const [ax, ay] = [own * slant, -own];
            const blow = meets(v, [-40 + (v - ax) * (6 / own), 9], [ax, ay], late);
            expect(blow?.isNose, `side at ${own}, slant ${slant}, ${what}`).toBe(false);
            expect(blow?.hard, `side at ${own}, slant ${slant}, ${what}`).toBeCloseTo(own, 6);
          }
        }
      }
    }
  });

  test("its side is its side in a curve too, also for who drives along with it (feedback 363)", () => {
    /** One of eighty metres on a round track of 200 metres, at 37 metres per second. Its front is at (200, 0) when the clock is at 0. */
    const [wide, v] = [200, 37];
    const round = {
      over: (x: number, y: number, now: number) => {
        const behind = v * now - Math.atan2(y, x) * wide;
        if (Math.abs(Math.hypot(x, y) - wide) > 1.75 || behind < 0 || behind > 80) return null;
        const [ux, uy] = [x / Math.hypot(x, y), y / Math.hypot(x, y)];
        return { x: ux * wide, y: uy * wide, vx: -uy * v, vy: ux * v, high: -5 };
      },
    };
    for (const along of [v, v - 2, v + 2, 12, 0]) {
      const car = {
        // On the outside of the curve, halfway along it, and into it at eight metres per second.
        ...{ x: wide + 1.7, y: 0, h: -5, dir: Math.PI / 2, vx: -8, vy: along, vh: 0, spin: 0 },
        ...{ long: 4.4, wide: 1.9, mass: 1300, damage: 0 },
      } as unknown as Loose;
      expect(takesAlong(round as never, car, 40 / v), `${along}`).toBeCloseTo(8, 6);
      expect(car.damage, `${along}`).toBeLessThan(20);
    }
  });

  test("nobody is there when no train is", () => {
    const { x, y } = passes();
    const quiet = Array.from({ length: 900 }, (_, t) => trainAt(rides, x, y, -5, t)).filter(
      Boolean,
    );
    // One every three minutes each way, and it is gone in a few seconds.
    expect(quiet.length).toBeLessThan(60);
  });
});
