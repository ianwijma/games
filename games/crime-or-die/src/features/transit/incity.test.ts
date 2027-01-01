import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { vehicleOf } from "../../drive/vehicles";
import { titleOf } from "../../map/board";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { inStation, onMap } from "../../map/stations";
import type { City, System } from "../../map/types";
import { actionsOf, wanted } from "../../play/actions";
import type { Wish } from "../../play/wish";
import { World } from "../../play/world";
import { visitStop } from "../../play/world/visits";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import { getOn } from "./rules";

vi.setConfig({ testTimeout: 90_000 });

const city: City = makeCity({
  ...defaults(),
  "transit-mix": "tram-and-express-and-metro",
  "downtown-place": "centre",
  "more-centres": "none",
});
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
  /** On a platform at once. How you walk there has a test of its own. */
  const onPlatform = (system: System, plan?: string, floor?: number, which = 0) => {
    const { travels, hero } = world;
    const found = city.islands.flatMap(({ transit: t }, n) =>
      t.stations
        .filter((s) => t.lines[s.line]?.system === system && (!plan || s.plan === plan))
        .map((s) => [n, s] as const),
    )[which];
    if (!travels || !found) throw new Error(`No station of the ${system}`);
    const [island, station] = found;
    const walk = travels.walkOf(island, station.stop);
    const n = floor ?? station.floors.findIndex((f) => f.kind === "platform");
    const free = walk.onPlatform(station, n, station.x, station.y);
    [hero.x, hero.y] = [free.x, free.y];
    travels.now = { kind: "station", island, stop: station.stop, walk, at: free.at };
    return station;
  };
  return { world, run, choose, clock, onPlatform };
}

describe("public transport", () => {
  test("the board at a platform says when the train really comes", () => {
    const { world, run, onPlatform } = start();
    onPlatform("metro");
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

  /** Every tram stop: the road it is on, and where people wait. */
  const tramStops = city.islands.flatMap(({ transit: t }) =>
    t.stations
      .filter((s) => t.lines[s.line]?.system === "tram")
      .map((s) => ({ s, half: t.stops[s.stop]?.half ?? 0 })),
  );
  const lastStop = (s: (typeof tramStops)[0]["s"]) =>
    city.islands.some(({ transit: t }) => {
      const stops = t.stations.includes(s) ? (t.lines[s.line]?.stops ?? []) : [];
      return s.stop === stops[0] || s.stop === stops[stops.length - 1];
    });
  /** Somebody at a spot of a tram stop. */
  const at = (world: World, s: (typeof tramStops)[0]["s"], a: number, b: number) => {
    const [x, y] = onMap(s, a, b);
    Object.assign(world.hero, { x, y });
    return world.board();
  };

  test("a tram stop says nothing on the pavement across the road, and one direction on a platform", () => {
    const { world } = start();
    let [seen, both] = [0, 0];
    for (const { s, half } of tramStops) {
      const floors = s.floors.filter((f) => f.kind === "platform");
      if (floors.length === 0) continue;
      const name = `${s.plan} at ${s.x.toFixed()},${s.y.toFixed()}`;
      const own = (t: string | undefined) => t === world.travels?.board(world.hero, 100)?.name;
      // On a narrow road the platform is a part of the pavement.
      if (s.plan !== "cape" && s.plan !== "raised") {
        for (const side of [1, -1]) {
          const board = at(world, s, 0, side * (half + 2));
          // Another stop can be right beside it, but this is not the tram.
          expect(board?.list.every((d) => d.system !== "tram") ?? true, name).toBe(true);
          expect(world.choices().filter((c) => c.label.includes(" T"))).toEqual([]);
        }
      }
      let silent = false;
      const ways = new Map<number, string[]>();
      for (const f of floors) {
        const [a, b] = [(f.a[0] + f.a[1]) / 2, (f.b[0] + f.b[1]) / 2];
        const wide = f.b[1] - f.b[0];
        for (const off of floors.length === 1 ? [wide / 4, -wide / 4] : [0]) {
          const board = at(world, s, a, b + off);
          expect(own(board?.name), name).toBe(true);
          const trams = board?.list.map((d) => `${d.title} ${d.towards}`) ?? [];
          ways.set(Math.sign(b + off), trams);
          silent ||= trams.length === 0;
          if (trams.length === 0) expect(board?.ends, name).toBe(true);
        }
      }
      const [on, back] = [ways.get(1) ?? [], ways.get(-1) ?? []];
      // Only at the last stop one side is empty, and then it says so.
      if (silent) expect(lastStop(s), name).toBe(true);
      expect(on.filter((t) => back.includes(t), name)).toEqual([]);
      seen++;
      if (on.length > 0 && back.length > 0) both++;
    }
    expect(seen).toBeGreaterThan(10);
    expect(both).toBeGreaterThan(seen / 2);
  });

  test("on a platform between two tracks you see only what stops on your own side", () => {
    const { world, onPlatform } = start();
    const s = onPlatform("express", "middle");
    const floor = s.floors.findIndex((f) => f.kind === "platform");
    const { travels, hero } = world;
    const { now } = travels ?? {};
    if (now?.kind !== "station") throw new Error("Not in a station");
    const sideOf = (b: number) => {
      const [x, y] = onMap(s, 6, b);
      const free = now.walk.onPlatform(s, floor, x, y);
      [hero.x, hero.y] = [free.x, free.y];
      return world.board()?.list.map((d) => `${d.title} ${d.towards}`) ?? [];
    };
    const [left, right] = [sideOf(3), sideOf(-3)];
    expect(left.length + right.length).toBeGreaterThan(0);
    expect(left.filter((t) => right.includes(t))).toEqual([]);
    // In the middle it stays with the side they were on, so it does not keep changing.
    expect(sideOf(0.2)).toEqual(right);
    sideOf(3);
    expect(sideOf(-0.2)).toEqual(left);
  });

  test("at the end of a line the board hangs where it stands, also when it leaves from where it came in", () => {
    const { world } = start();
    const { travels, hero } = world;
    const seen = new Set<System>();
    for (const [island, { transit: t }] of city.islands.entries()) {
      for (const s of t.stations) {
        const line = t.lines[s.line];
        if (!line || !travels) continue;
        const end = line.ends[s.stop === line.stops[0] ? 0 : 1];
        if (end.kind !== "switch" || ![line.stops[0], line.stops.at(-1)].includes(s.stop)) continue;
        const name = `${line.system} at ${t.stops[s.stop]?.name}`;
        // On both sides of every platform, close to its edge.
        const spots = s.floors.flatMap((f) =>
          f.kind === "platform" ? [f.b[0] + 0.7, f.b[1] - 0.7] : [],
        );
        const own = spots.filter((b) => {
          const floor = s.floors.findIndex(
            (f) => f.kind === "platform" && b > f.b[0] && b < f.b[1],
          );
          world.time = 300;
          [hero.x, hero.y] = onMap(s, 6, b);
          travels.now = null;
          if (line.system !== "tram") {
            const walk = travels.walkOf(island, s.stop);
            const at = walk.onPlatform(s, floor, hero.x, hero.y);
            [hero.x, hero.y] = [at.x, at.y];
            travels.now = { kind: "station", island, stop: s.stop, walk, at: at.at };
          }
          const next = world.board()?.list.find((d) => d.title === titleOf(line));
          if (!next) return false;
          world.time += next.in + 1;
          const it = rides.standing(hero.x, hero.y, 6, world.time, [line.system]);
          expect(it?.towards, name).toBe(next.towards);
          const { x, y } = (it && rides.where(it.id, world.time)) ?? { x: 0, y: 0 };
          expect(Math.sign(inStation(s, x, y)[1]), name).toBe(Math.sign(b));
          expect(
            world.choices().map((c) => c.label),
            name,
          ).toContain(getOn(next.title, next.towards));
          return true;
        });
        if (own.length === 0) continue;
        // The other side only has those that come in.
        expect(new Set(own.map(Math.sign)).size, name).toBe(1);
        seen.add(line.system);
      }
    }
    expect([...seen].sort()).toEqual(expect.arrayContaining(["express", "train", "tram"]));
  });

  for (const system of ["metro", "express"] as System[]) {
    test(`a ride with the ${system}, from one platform to another`, () => {
      const { world, run, choose, onPlatform } = start();
      const { floors } = onPlatform(system);
      // At the end of a line it leaves from one of the two.
      if (world.board()?.ends) {
        const other = [...floors.keys()].filter((k) => floors[k]?.kind === "platform").pop();
        onPlatform(system, undefined, other);
      }
      const from = { ...world.hero };
      expect(world.choices().every((c) => c.label.startsWith("Get on"))).toBe(true);
      choose("Get on");
      expect(world.travels?.now?.kind).toBe("ride");
      // At the end of the line it can turn round first.
      for (let t = 0; t < 400; t++) {
        run(1);
        const far = Math.hypot(world.hero.x - from.x, world.hero.y - from.y);
        if (far > 260 && world.choices().length > 0) break;
      }
      choose("Get off", 1);
      const now = world.travels?.now;
      if (now?.kind !== "station" || now.at.on.kind !== "floor")
        throw new Error("Not in a station");
      expect(now.at.on.station.floors[now.at.on.floor]?.kind).toBe("platform");
      const { x, y } = world.hero;
      expect(Math.hypot(x - from.x, y - from.y)).toBeGreaterThan(150);
    });
  }

  test("you walk down the stairs of the metro bit by bit, and up them again", () => {
    const { world, run } = start();
    const { hero } = world;
    const { transit } = hub;
    let count = 0;
    for (const s of transit.stations) {
      if (transit.lines[s.line]?.system !== "metro") continue;
      for (const w of s.ways) {
        if (w.kind !== "shaft" || w.kerb === undefined) continue;
        const [x, y] = onMap(s, w.from[0], w.from[1]);
        const [ex, ey] = onMap(s, w.to[0], w.to[1]);
        const long = Math.hypot(ex - x, ey - y);
        const [ux, uy] = [(ex - x) / long, (ey - y) / long];
        Object.assign(hero, { x: x - ux * 1.2, y: y - uy * 1.2, v: 0, down: 0, z: 0, vz: 0 });
        const down = Math.atan2(uy, ux);
        const deep = () => world.travels?.level?.high ?? s.ground + w.from[2];
        let [last, most, lx, ly] = [deep(), 0, hero.x, hero.y];
        const watch = () => {
          most = Math.max(most, Math.abs(deep() - last));
          expect(Math.hypot(hero.x - lx, hero.y - ly)).toBeLessThan(0.36);
          [last, lx, ly] = [deep(), hero.x, hero.y];
        };
        for (let t = 0; t < (long + 1) / 4 - 0.1; t += STEP) {
          run(STEP / 2, { toward: down, push: 0.9 });
          watch();
        }
        if (world.travels?.now?.kind !== "station") continue;
        count++;
        expect(deep(), "down in the hall").toBeLessThan(s.ground + w.from[2] - 2.5);
        for (let t = 0; t < (long + 4) / 4 && world.travels.now; t += STEP) {
          run(STEP / 2, { toward: down + Math.PI, push: 0.9 });
          watch();
        }
        expect(world.travels.now, "out on the street").toBeNull();
        // Never more than a step at a time.
        expect(most).toBeLessThan(0.35);
      }
    }
    expect(count).toBeGreaterThan(10);
  });

  test("on a platform with trains on one side the board shows only those", () => {
    const { world, onPlatform } = start();
    let both = 0;
    for (let which = 0; which < 6; which++) {
      const s = onPlatform("metro", "sides", undefined, which);
      const here = world.board()?.list.map((d) => `${d.title} ${d.towards}`) ?? [];
      const other = s.floors.map((f) => f.kind).lastIndexOf("platform");
      onPlatform("metro", "sides", other, which);
      const there = world.board()?.list.map((d) => `${d.title} ${d.towards}`) ?? [];
      // At the end of a line nothing goes on from the other side.
      if (here.length === 0 || there.length === 0) continue;
      both++;
      for (const d of here) expect(there).not.toContain(d);
    }
    expect(both).toBeGreaterThan(0);
  });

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

  test("a tap gets you on the bus that stands there, but a car right beside you comes first", () => {
    const { world, run } = start();
    const { hero, town } = world;
    expect(visitStop(world, "bus")).toBe(true);
    for (let t = 0; t < 900 && !world.choices()[0]?.bus; t += 0.25) run(0.25);
    expect(world.choices()[0]?.bus).toBe(true);
    // Also when the bus itself is the closest thing to steal.
    const tap = () => wanted(actionsOf(world));
    expect(tap()).toMatchObject({ place: "transit", key: "use" });
    const long = Math.atan2(hero.dy, hero.dx);
    const car = town.free(vehicleOf("merrow"), [9, 9, 9], 0.4, hero.x, hero.y, long);
    Object.assign(car, { driven: false, h: hero.h });
    hero.x -= Math.sin(long) * (car.wide / 2 + 0.4);
    hero.y += Math.cos(long) * (car.wide / 2 + 0.4);
    expect(world.choices()).toHaveLength(1);
    expect(tap()).toMatchObject({ label: "Steal Merrow", key: "use" });
    // The bus is still on the wheel.
    expect(actionsOf(world).find((a) => a.place === "transit")?.key).toBeUndefined();
    expect(world.use()).toBe(true);
    expect(hero.car).toBe(car);
  });

  test("on the rails a train throws you back onto the platform", () => {
    const { world, run, onPlatform } = start();
    const station = onPlatform("metro", "sides");
    const high = world.travels?.level?.high ?? 0;
    // Down onto the rails, straight off the edge.
    const now = world.travels?.now;
    if (now?.kind !== "station" || now.at.on.kind !== "floor") throw new Error("Not on a platform");
    const side = Math.sign(station.floors[now.at.on.floor]?.b[0] ?? 0) || 1;
    const off = Math.atan2(-station.dx * side, station.dy * side);
    for (let t = 0; t < 6 && (world.travels?.level?.high ?? 0) > high - 0.5; t += 0.05) {
      run(0.05, { toward: off, push: 0.8 });
    }
    run(0.4, { toward: off, push: 0.8 });
    expect(world.travels?.level?.high).toBeLessThan(high - 0.5);
    let [thrown, highest] = [false, 0];
    for (let t = 0; t < 400 && !(thrown && world.hero.down <= 0); t += 0.05) {
      run(0.05);
      highest = Math.max(highest, world.hero.z);
      if (world.hero.down > 0) thrown = true;
    }
    expect(thrown).toBe(true);
    expect(highest).toBeGreaterThan(0.4);
    const after = world.travels?.now;
    expect(after?.kind === "station" && after.at.on.kind).toBe("floor");
    expect(world.travels?.level?.high).toBeCloseTo(high);
  });

  test("off the edge of an elevated station: a fall, a few scratches, and you stand on the street", () => {
    const { world, run, onPlatform } = start();
    const { hero } = world;
    let jumped = 0;
    for (let which = 0; which < 12 && jumped < 3; which++) {
      Object.assign(hero, { down: 0, z: 0, vz: 0, vx: 0, vy: 0, h: 0, v: 0 });
      world.vitals.wake();
      const s = onPlatform("express", undefined, undefined, which % 6);
      expect(world.canLeap(), "in the middle of the platform").toBe(false);
      const high = world.travels?.level?.high ?? 0;
      // To every side until there is nothing more. Over the tracks when that is the way.
      for (const turn of [0, Math.PI]) {
        const way = Math.atan2(s.dx, -s.dy) + turn;
        for (let t = 0; t < 8 && !world.canLeap(); t += 0.1) run(0.1, { toward: way, push: 0.8 });
        if (world.canLeap()) break;
      }
      if (!world.canLeap()) continue;
      jumped++;
      // They never walk off by themselves.
      expect(world.travels?.now?.kind).toBe("station");
      const from = { x: hero.x, y: hero.y };
      expect(world.climbOver()).toBe(true);
      expect(world.travels?.now).toBeNull();
      expect(hero.z).toBeGreaterThan(4);
      let top = 0;
      for (let t = 0; t < 4; t += 0.05) {
        run(0.05);
        top = Math.max(top, hero.z);
      }
      // A hop at first, and no more than that.
      expect(top).toBeLessThan(high + 0.5);
      expect([hero.z, hero.h < 1.5]).toEqual([0, true]);
      expect(Math.hypot(hero.x - from.x, hero.y - from.y)).toBeGreaterThan(1.5);
      expect(world.vitals.condition).toBe("up");
      expect(world.vitals.health).toBeLessThan(95);
      expect(world.vitals.health).toBeGreaterThan(35);
    }
    expect(jumped).toBe(3);
  });

  test("in the metro there is nothing to jump off", () => {
    const { world, run, onPlatform } = start();
    const s = onPlatform("metro");
    for (const turn of [0, 1, 2, 3]) {
      for (let t = 0; t < 4; t += 0.2) {
        run(0.2, { toward: Math.atan2(s.dy, s.dx) + (turn * Math.PI) / 2, push: 0.8 });
        expect(world.canLeap()).toBe(false);
      }
    }
  });

  for (const system of ["tram", "bus"] as System[]) {
    test(`on the ${system} at a stop, and off at another one`, () => {
      const { world, run, choose } = start();
      expect(visitStop(world, system)).toBe(true);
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
