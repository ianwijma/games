/** What is left of a pier once it is loose from the land: it floats away whole, with who stands on it, and without the boats (feedback 305 and 306). */
import { beforeAll, describe, expect, test, vi } from "vitest";
import { type Box, HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { isBoat } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import type { Poly } from "../../map/poly";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { carOf } from "../../play/guest";
import type { Loose } from "../../play/loose";
import { boxOfKerb } from "../../play/nearby";
import { testSpot } from "../../play/testspot";
import type { Town } from "../../play/town";
import { World } from "../../play/world";
import { visitBoat } from "../../play/world/visits";
import { Flow } from "../../traffic/flow";
import { type Plank, Planks } from "../../traffic/planks";
import { Rides } from "../../traffic/rides";
import { Rafts } from "./rules";
import { hangsOn } from "./rules-raft";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const EMPTY = { islands: [] } as unknown as City;
const box = (x0: number, y0: number, x1: number, y1: number): Poly => ({
  x: [x0, x1, x1, x0],
  y: [y0, y0, y1, y1],
  tag: [0, 0, 0, 0],
});
const still = { vx: 0, vy: 0, spin: 0 };

describe("one raft", () => {
  /** Ten pieces in a row, from x = 0 to x = 30. */
  const row = () => {
    const planks = new Planks(EMPTY, () => true, [["r", box(0, 0, 30, 3)]]);
    const rafts = new Rafts({} as Town);
    return { rafts, raft: rafts.launch([...planks.all]) };
  };
  const step = (rafts: Rafts, seconds: number, wind: [number, number], wet = () => true) => {
    for (let t = 0; t < seconds; t += STEP) rafts.drift(wet, () => wind, []);
  };

  test("lies where the pier was, and goes slowly with the wind", () => {
    const { rafts, raft } = row();
    expect(raft.at(1, 1)).not.toBeNull();
    expect(raft.at(29, 1)).not.toBeNull();
    expect(raft.at(31, 1)).toBeNull();
    step(rafts, 60, [4, 0]);
    // About two percent of the wind.
    expect(raft.x - 15).toBeGreaterThan(3);
    expect(raft.x - 15).toBeLessThan(5.5);
    expect(Math.abs(raft.y - 1.5)).toBeLessThan(1);
    expect(raft.planks.size).toBe(10);
    // From the pier to the map and back.
    const [x, y] = raft.toMap(3, 2);
    const [a, b] = raft.toOwn(x, y);
    expect([a, b]).toEqual([expect.closeTo(3), expect.closeTo(2)]);
  });

  test("falls apart in two when a piece in the middle breaks, and the biggest one keeps its number", () => {
    const { rafts, raft } = row();
    step(rafts, 30, [4, 2]);
    const hit = raft.at(...raft.toMap(10, 1)) as Plank;
    const before = [...raft.planks.values()].map((p) => ({ p, at: raft.toMap(p.x, p.y) }));
    const parts = rafts.loses(hit.key);
    expect(parts.map((r) => r.planks.size)).toEqual([6, 3]);
    expect(parts[0]?.id).toBe(raft.id);
    expect(new Set(rafts.all.map((r) => r.stamp)).size).toBe(2);
    expect(rafts.all).toHaveLength(2);
    // Nothing jumps.
    for (const { p, at } of before) {
      if (p === hit) continue;
      const own = rafts.of(p.key);
      const [x, y] = own?.toMap(p.x, p.y) ?? [];
      expect(x).toBeCloseTo(at[0]);
      expect(y).toBeCloseTo(at[1]);
    }
    expect(rafts.of(hit.key)).toBeNull();
    expect(rafts.floated.has(hit.key)).toBe(true);
  });

  test("the shore stops it, and a boat pushes it aside", () => {
    const { rafts, raft } = row();
    const wet = (x: number) => x < 34;
    for (let t = 0; t < 400; t += STEP) rafts.drift(wet, () => [6, 0], []);
    const right = Math.max(...[...raft.planks.values()].map((p) => raft.toMap(p.x, p.y)[0]));
    expect(right).toBeGreaterThan(29);
    expect(right).toBeLessThan(34);
    const { y } = raft;
    const tug: Box = { x: raft.x, y: y - 8, dir: 1.57, long: 10, wide: 4, ...still, mass: 40_000 };
    tug.vy = 3;
    let hard = 0;
    for (let t = 0; t < 3; t += STEP) {
      tug.y += tug.vy * STEP;
      hard = Math.max(hard, raft.meets(tug));
      rafts.drift(wet, () => [0, 0], []);
    }
    expect(hard).toBeGreaterThan(2);
    expect(raft.y).toBeGreaterThan(y + 1);
    expect(tug.vy).toBeLessThan(3);
    expect(tug.vy).toBeGreaterThan(1);
  });
});

describe("a pier of the city", () => {
  let city: City;
  let rides: Rides;
  beforeAll(() => {
    city = makeCity(defaults());
    rides = Rides.of(city);
  });
  /** The piece of a pier that takes boats along when it breaks: at least so many. */
  function start(least = 2) {
    const flow = new Flow(city, rides.street());
    Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
    const look = (x: number, y: number) => ({ x0: x - 80, y0: y - 60, x1: x + 80, y1: y + 60 });
    const spot = testSpot(city);
    flow.advance(100, look(spot.x, spot.y));
    const world = new World(flow, spot.x, spot.y, parkedIn);
    const { town, hero } = world;
    const { ground, stands } = town;
    const { planks } = ground;
    let now = 100;
    const run = (seconds: number, wish: Partial<typeof HANDS_OFF> & { run?: boolean } = {}) => {
      for (let t = 0; t < seconds; t += STEP) {
        now += STEP;
        flow.advance(now, look(hero.x, hero.y));
        world.step({ ...HANDS_OFF, run: false, ...wish });
      }
    };
    const feet = town.systems.dealers.all.flatMap((d) =>
      d.what === "dock" && d.foot ? [d.foot] : [],
    );
    const stays = [...town.waterDoors, ...feet];
    for (const p of planks.all) {
      if (planks.isAshore(p) || p.joins.length < 2) continue;
      planks.tell(p.key, true);
      const parts = planks.loosenedBy(p);
      planks.tell(p.key, false);
      const [part] = parts;
      if (parts.length !== 1 || !part || part.length < 5) continue;
      if (stays.some((o) => [...part, p].some((q) => Math.hypot(q.x - o.x, q.y - o.y) < 5)))
        continue;
      const wet = (x: number, y: number) =>
        ground.wet(x, y) || part.some((q) => Math.hypot(q.x - x, q.y - y) < 2);
      const tied = stands.moored.filter((k) => {
        if (Math.hypot(k.x - p.x, k.y - p.y) > 60) return false;
        return hangsOn(boxOfKerb(k, stands.vehicleAt(k)), part, (x, y) => !wet(x, y));
      });
      if (tied.length >= least)
        return { world, town, hero, planks, ground, stands, run, p, part, tied };
    }
    throw new Error("no pier with boats");
  }

  test("floats away whole, with whoever stands on it", () => {
    const { town, hero, run, p, part, ground } = start();
    const at = part[part.length - 1] as Plank;
    Object.assign(hero, { car: null, x: at.x, y: at.y, swims: false, h: 0, z: 0 });
    run(0.2);
    town.sea.wind = [8, 5];
    town.systems.rafts.splinter(p, 0, 0, null);
    expect(town.systems.rafts.all).toHaveLength(1);
    const [raft] = town.systems.rafts.all;
    expect(raft?.planks.size).toBe(part.length);
    run(45);
    expect(raft?.planks.size).toBe(part.length);
    // They stand on the same piece as before, a bit further on.
    expect(hero.swims).toBe(false);
    expect(raft?.at(hero.x, hero.y)).toBe(at);
    expect(Math.hypot(hero.x - at.x, hero.y - at.y)).toBeGreaterThan(0.3);
    // A boat could sail where the pier was.
    expect(ground.wet(at.x, at.y)).toBe(true);
  });

  test("leaves its boats behind: they float freely, and drift away from it", () => {
    const { town, hero, run, p, part, stands, tied } = start(3);
    Object.assign(hero, { car: null, x: p.x, y: p.y });
    run(0.2);
    // One that a player tied up there as well.
    const [first, ...others] = tied;
    if (!first) throw new Error("no boat");
    const own = town.unpark(first);
    town.moors(town.guests[0] as World, own, { x: own.x, y: own.y, rope: 0 });
    town.sea.wind = [8, 5];
    town.systems.rafts.splinter(p, 0, 0, null);
    expect(own.moor).toBeNull();
    for (const k of others) expect(stands.taken.has(k.key), k.key).toBe(true);
    const boats = town.loose.filter((c) => isBoat(c));
    expect(boats.length).toBeGreaterThanOrEqual(tied.length);
    const was = boats.map(({ x, y }) => ({ x, y }));
    run(30);
    const moved = boats.filter(
      (c, k) => Math.hypot(c.x - (was[k]?.x ?? 0), c.y - (was[k]?.y ?? 0)) > 1,
    );
    expect(moved.length).toBeGreaterThan(0);
    expect(part.length).toBeGreaterThan(0);
  });

  test("whoever swims to it can climb on, and a boat cannot be tied to it", () => {
    const { world, town, hero, run, p } = start();
    town.systems.rafts.splinter(p, 0, 0, null);
    const [raft] = town.systems.rafts.all;
    if (!raft) throw new Error("no raft");
    // Out on open water.
    const { wet } = town.ground;
    const open = Array.from({ length: 400 }, (_, k) => {
      const [far, way] = [200 + (k >> 4) * 40, ((k % 16) / 16) * Math.PI * 2];
      return [p.x + Math.cos(way) * far, p.y + Math.sin(way) * far] as const;
    }).find(([x, y]) => {
      for (let a = -70; a <= 70; a += 10) {
        for (let b = -70; b <= 70; b += 10) if (!wet(x + a, y + b)) return false;
      }
      return true;
    });
    if (!open) throw new Error("no sea");
    raft.place({ x: open[0], y: open[1], dir: 0 });
    Object.assign(raft, still);
    const [end] = [...raft.planks.values()]
      .map((o) => raft.toMap(o.x, o.y))
      .sort((a, b) => a[0] - b[0]);
    if (!end) throw new Error("no end");
    Object.assign(hero, { car: null, x: end[0] - 6, y: end[1], swims: true, h: 0, z: 0 });
    run(0.2);
    expect(hero.swims).toBe(true);
    for (let k = 0; k < 40 && hero.swims; k++) run(0.2, { push: 1, toward: 0 });
    run(0.2);
    expect(hero.swims).toBe(false);
    expect(raft.at(hero.x, hero.y)).not.toBeNull();
    const [berth] = world.boats(1);
    visitBoat(world, berth?.key ?? "");
    run(0.1);
    world.getIn();
    const car = carOf(hero) as Loose;
    Object.assign(car, { x: end[0] - car.long / 2 - 2.4, y: end[1], dir: 0, ...still });
    run(0.05);
    expect(world.canMoor()?.does).toBe("anchor");
  });
});
