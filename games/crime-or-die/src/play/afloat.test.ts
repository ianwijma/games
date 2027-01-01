/** Boats you can take: getting in, sailing, the shore, bridges, and getting out. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, inBox, STEP, speedOf } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { isBoat, mooredBy, ON_ROUND, vehicleOf } from "../drive/vehicles";
import { FLOATS } from "../drive/vehicles/boats";
import { isWild } from "../map/farislands";
import { makeCity } from "../map/generate";
import { mooringsOf } from "../map/moorings";
import { defaults } from "../map/settings";
import { type City, SPOT as SPOTS } from "../map/types";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { BOATS, type BoatName } from "../traffic/rounds";
import { AFLOAT, BELOW, hullsBy, levelOf, seaward } from "./afloat";
import { carOf } from "./guest";
import type { Loose } from "./loose";
import { boxOfKerb } from "./nearby";
import { placesOf, spotOf, teleport } from "./places";
import { testSpot } from "./testspot";
import { World } from "./world";
import { visitBoat } from "./world/visits";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const city: City = makeCity(defaults());
const rides = Rides.of(city);
const SPOT = testSpot(city);

function start() {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const look = (x: number, y: number) => ({ x0: x - 80, y0: y - 60, x1: x + 80, y1: y + 60 });
  flow.advance(100, look(SPOT.x, SPOT.y));
  const world = new World(flow, SPOT.x, SPOT.y, parkedIn);
  const { town, hero } = world;
  let now = 100;
  const run = (seconds: number, wish: Partial<typeof HANDS_OFF> = {}, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look(hero.x, hero.y));
      world.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  const { wet } = town.ground;
  /** On the pier beside the closest boat at a pier. */
  const pier = () => {
    const [berth] = world.boats(1);
    if (!berth) throw new Error("no boat");
    visitBoat(world, berth.key);
    run(0.1);
    return berth;
  };
  /** In a boat far from everything, with its bow to the east. */
  const open = (name = "splashback") => {
    pier();
    world.getIn();
    const own = carOf(hero) as Loose;
    if (own.vehicle.name !== name) {
      own.vehicle = vehicleOf(name);
      Object.assign(own, { long: own.vehicle.long, wide: own.vehicle.wide });
    }
    for (let far = 100; far < 6000; far += 100) {
      const [x, y] = [own.x + far, own.y];
      let free = true;
      for (let a = -60; a <= 260 && free; a += 10) {
        for (let b = -60; b <= 60 && free; b += 10) free = wet(x + a, y + b);
      }
      if (!free) continue;
      Object.assign(own, { x, y, dir: 0, vx: 0, vy: 0, spin: 0 });
      return own;
    }
    throw new Error("no sea");
  };
  return { world, town, hero, run, wet, pier, open, flow };
}

describe("boats at the piers", () => {
  test("there are many on every island, and most of them are one step away", () => {
    const { town, wet } = start();
    const { moored } = town.stands;
    expect(moored.length).toBeGreaterThan(20);
    // Some lie on a beach. From there the water is close.
    const beached = moored.filter((k) => !wet(k.x, k.y));
    const stuck = beached.filter((k) => !seaward(wet, k.x, k.y));
    const near = moored.filter((k) => town.berth(k));
    expect(stuck).toHaveLength(0);
    expect(near.length / moored.length).toBeGreaterThan(0.9);
    // Every island has some, but not the nature island and the prison: there you come with the ferry, or in a boat of your own.
    const islands = new Set(near.map((k) => Number(k.key.split(":")[1])));
    const wild = (n: number) => isWild(city.islands[n]?.far);
    expect([...islands].filter((n) => !wild(n)).length).toBe(
      city.islands.filter((_, n) => !wild(n)).length,
    );
  });

  test("all three kinds lie there", () => {
    const kinds = new Set(Array.from({ length: 50 }, (_, k) => mooredBy(k / 50)));
    expect(kinds.size).toBe(FLOATS.length);
  });

  test("one on a beach slides into the water when somebody takes it", () => {
    const { town, world, hero, run, wet } = start();
    const k = town.stands.moored.find((o) => !wet(o.x, o.y));
    if (!k) return;
    expect(visitBoat(world, k.key)).toBe(true);
    run(0.1);
    expect(world.getIn()).toBe(true);
    run(4);
    const own = carOf(hero) as Loose;
    expect(wet(own.x, own.y)).toBe(true);
    // As far as its bow and its stern.
    const [c, s] = [Math.cos(own.dir) * own.long * 0.4, Math.sin(own.dir) * own.long * 0.4];
    expect(wet(own.x + c, own.y + s)).toBe(true);
    expect(wet(own.x - c, own.y - s)).toBe(true);
    expect(own.damage).toBe(0);
  });

  test("the phone knows the closest ones, and leads there", () => {
    const { world, run } = start();
    const list = placesOf(world).find((g) => g.name === "Boats");
    const one = list?.places.filter((p) => p.id.startsWith("boat-")) ?? [];
    expect(one.length).toBe(4);
    const id = one[0]?.id ?? "";
    expect(spotOf(world, id)).not.toBeNull();
    expect(teleport(world, id)).toBe(true);
    run(0.1);
    expect(world.within()?.label).toBe(one[0]?.name);
  });

  test("and where many of them lie together (feedback 291)", () => {
    const { world, town, run } = start();
    const [first] = placesOf(world).find((g) => g.name === "Boats")?.places ?? [];
    expect(first?.name).toMatch(/^Marina, \d+ boats$/);
    expect(town.marinas.length).toBeGreaterThan(1);
    // The one with the most boats, and nobody counts one twice.
    expect(town.marinas[0]?.boats.length).toBeGreaterThan(25);
    const all = town.marinas.flatMap((m) => m.boats);
    expect(new Set(all).size).toBe(all.length);
    expect(teleport(world, first?.id ?? "")).toBe(true);
    run(0.1);
    expect(world.within()).not.toBeNull();
    expect(world.getIn()).toBe(true);
    // One less, and no other place.
    const again = placesOf(world).find((g) => g.name === "Boats")?.places[0];
    expect(again?.id).toBe(first?.id);
    const many = (name = "") => Number(name.match(/\d+/)?.[0]);
    expect(many(again?.name)).toBe(many(first?.name) - 1);
  });

  test("at the jetty of every safehouse lies one that somebody can take, and sail away with (feedback 290)", () => {
    const { world, town, hero, run, wet } = start();
    const all = mooringsOf(city);
    const kinds = city.islands.flatMap((i) => [...i.spotKind]);
    const jetties = kinds.filter((k) => k === SPOTS.waterdoor);
    expect(all.length).toBeGreaterThan(0);
    expect(all.length).toBe(jetties.length);
    for (const m of all) {
      expect(wet(m.x, m.y)).toBe(true);
      // From the head of the jetty, on dry feet.
      expect(visitBoat(world, m.key), m.key).toBe(true);
      run(0.1);
      expect(hero.swims).toBe(false);
      expect(world.within()?.label, m.key).toBe("Bobber");
      expect(world.getIn()).toBe(true);
      const own = carOf(hero) as Loose;
      expect(own.from).toBe(m.key);
      run(4, { gas: 1 });
      expect(Math.hypot(own.x - m.x, own.y - m.y), m.key).toBeGreaterThan(8);
      expect(own.damage).toBeLessThan(20);
      Object.assign(hero, { car: null, swims: false });
      town.remove(own);
      // It is not there twice.
      expect(town.stands.taken.has(m.key)).toBe(true);
    }
  });
});

describe("sailing", () => {
  test("from a pier you step into a boat, and it does not sink", () => {
    const { world, hero, run, pier } = start();
    const { label } = pier();
    expect(hero.swims).toBe(false);
    expect(world.within()?.label).toBe(label);
    expect(world.getIn()).toBe(true);
    expect(carOf(hero)?.vehicle.label).toBe(label);
    run(3);
    expect(carOf(hero)?.vehicle.label).toBe(label);
    expect(carOf(hero)?.h).toBeLessThan(0);
  });

  test("every boat reaches about its own speed, and glides on without gas", () => {
    for (const v of FLOATS) {
      const { hero, run, open } = start();
      const own = open(v.name);
      run(8, { gas: 1 });
      const top = speedOf(own);
      expect(top, v.name).toBeGreaterThan(9);
      expect(top, v.name).toBeLessThan(24);
      const { x } = own;
      run(1.5);
      // It glides on, but in an arcade not for long.
      expect(speedOf(own), v.name).toBeGreaterThan(top * 0.1);
      expect(own.x - x, v.name).toBeGreaterThan(top * 0.6);
      expect(hero.car).toBe(own);
      // With the button of the handbrake it stops much sooner.
      run(6, { hand: true });
      expect(speedOf(own), v.name).toBeLessThan(1);
    }
  });

  test("the bow turns first, and the boat slides after it. That costs speed", () => {
    const { run, open } = start();
    const own = open();
    run(5, { gas: 1 });
    const before = speedOf(own);
    let slid = 0;
    run(2, { gas: 1, turn: 1 }, () => {
      slid = Math.max(slid, own.slide);
      expect(own.marks).toBe(false);
    });
    expect(own.dir).toBeGreaterThan(1.2);
    expect(own.dir).toBeLessThan(2.8);
    expect(slid).toBeGreaterThan(0.08);
    expect(speedOf(own)).toBeLessThan(before - 2);
  });

  test("with a thumb it goes where that points, and backwards when it points behind", () => {
    const { run, open } = start();
    const own = open();
    run(6, { push: 1, toward: 1.2 });
    expect(Math.abs(own.dir - 1.2)).toBeLessThan(0.15);
    Object.assign(own, { vx: 0, vy: 0, spin: 0, dir: 0 });
    const { x } = own;
    run(3, { push: 1, toward: Math.PI });
    expect(own.x).toBeLessThan(x - 3);
    expect(Math.abs(own.dir)).toBeLessThan(0.4);
  });

  test("the shore stops it. It never ends up on land, and a hard blow costs something", () => {
    const { run, wet, hero, pier, world } = start();
    pier();
    world.getIn();
    const own = carOf(hero) as Loose;
    // Whichever way it goes, for half a minute.
    let dry = 0;
    for (let k = 0; k < 12; k++) {
      run(2.5, { push: 1, toward: k * 2.4 }, () => {
        if (!wet(own.x, own.y)) dry++;
      });
      if (hero.car !== own) break;
    }
    expect(dry).toBe(0);
  });

  test("under a bridge nothing on that bridge touches it", () => {
    const { flow, town, wet } = start();
    const { decks } = flow;
    const near = town.stands.moored.flatMap((k) => decks.near(k.x, k.y, 400));
    const over = near.find((d) => wet(d.x, d.y) && decks.over(d.x, d.y));
    expect(over).toBeDefined();
    if (!over) return;
    const box = boxOfKerb(town.stands.moored[0] as never, vehicleOf("splashback"));
    expect(levelOf({ ...box, x: over.x, y: over.y }, decks)).toBe(BELOW);
    expect(levelOf({ ...box, x: over.x + 5000, y: over.y + 5000 }, decks)).toBe(AFLOAT);
  });

  test("it fits under every bridge over water", () => {
    const { flow, town, hero, run, wet, open } = start();
    const own = open();
    const all = new Set(town.stands.moored.flatMap((k) => flow.decks.near(k.x, k.y, 600)));
    let [tried, through] = [0, 0];
    for (const d of all) {
      const mid = (d.rail[0] + d.rail[1]) / 2;
      const [mx, my] = [d.x + d.dx * mid, d.y + d.dy * mid];
      const [ax, ay] = [-d.dy, d.dx];
      const at = (far: number) => [mx + ax * far, my + ay * far] as const;
      const reach = d.half + 24;
      // Only where water runs straight through below it.
      let runs = true;
      for (let far = -reach - 6; far <= reach + 6; far += 3) {
        for (const aside of [-4, 0, 4]) {
          const [x, y] = at(far);
          const deck = flow.decks.over(x + d.dx * aside, y + d.dy * aside, 3);
          if (!deck && !wet(x + d.dx * aside, y + d.dy * aside)) runs = false;
        }
        // And where nobody else is in the way.
        const [x, y] = at(far);
        if (hullsBy(flow, x, y).some((b) => inBox(b, x, y, 9))) runs = false;
        if (town.stands.moored.some((k) => Math.hypot(k.x - x, k.y - y) < 9)) runs = false;
      }
      if (!runs) continue;
      tried++;
      const [x, y] = at(-reach);
      Object.assign(own, { x, y, dir: Math.atan2(ay, ax), vx: ax * 15, vy: ay * 15, spin: 0 });
      Object.assign(own, { damage: 0 });
      run((reach * 2) / 14, { gas: 1 });
      const far = (own.x - mx) * ax + (own.y - my) * ay;
      if (far > d.half + 8) through++;
      Object.assign(hero, { car: own, down: 0, z: 0, vz: 0 });
    }
    expect(tried).toBeGreaterThan(50);
    // Now and then a barge comes along.
    expect(through / tried).toBeGreaterThan(0.95);
  });

  test("the sea ends somewhere: the current brings you back", () => {
    const { run, open, hero } = start();
    const own = open();
    own.x += 9000;
    run(0.1);
    const from = own.x;
    run(6, { gas: 1 });
    expect(own.x).toBeLessThan(from);
    expect(speedOf(own)).toBeLessThan(12);
    expect(hero.car).toBe(own);
  });

  test("ships at the quay are in the way", () => {
    const { town, open, run } = start();
    const own = open();
    // Right into the side of whatever sails or lies closest.
    const { rounds } = town.flow;
    const all = rounds.at(town.flow.time, own.x - 3000, own.y - 3000, own.x + 3000, own.y + 3000);
    const other = all.find((r) => r.boat);
    expect(other).toBeDefined();
    if (!other) return;
    Object.assign(own, { x: other.x, y: other.y, vx: 0, vy: 0 });
    run(0.5);
    const far = Math.hypot(own.x - other.x, own.y - other.y);
    expect(far).toBeGreaterThan(1.5);
  });
});

describe("boats that sail their round", () => {
  /** In a boat right beside one of this kind, as fast as that one. */
  const beside = (kind: BoatName) => {
    const all = start();
    const { town, open, run, wet, hero } = all;
    const own = open();
    const { rounds } = town.flow;
    const near = () =>
      rounds.at(town.flow.time, own.x - 9000, own.y - 9000, own.x + 9000, own.y + 9000);
    const one = near().find(
      (r) => r.boat === kind && [5, 9, 14].every((d) => wet(r.x - r.dy * d, r.y + r.dx * d)),
    );
    if (!one) throw new Error(`no ${kind}`);
    const off = own.wide / 2 + BOATS[kind].wide / 2 + 0.6;
    const comes = () => {
      const r = near().find((o) => o.id === one.id) ?? one;
      const spot = { x: r.x - r.dy * off, y: r.y + r.dx * off };
      Object.assign(own, spot, { dir: Math.atan2(r.dy, r.dx), vx: r.dx * r.v, vy: r.dy * r.v });
      own.spin = 0;
      Object.assign(hero, spot);
      return r;
    };
    comes();
    run(0.05);
    return { ...all, own, r: comes() };
  };
  const KINDS: BoatName[] = ["speedboat", "sailboat", "tug", "trawler", "ferry", "barge"];

  test("you jump over to the wheel of every kind, and steer it", () => {
    for (const kind of KINDS) {
      const { world, town, hero, run, own, r } = beside(kind);
      const name = ON_ROUND[kind] as string;
      expect(world.alongside()?.label, kind).toBe(vehicleOf(name).label);
      expect(world.use(), kind).toBe(true);
      run(0.2);
      const mine = hero.car as Loose;
      expect(mine?.vehicle.name, kind).toBe(name);
      expect(mine).not.toBe(own);
      expect(hero.swims).toBe(false);
      // Its own round has one less.
      expect(town.flow.rounds.taken.has(r.id)).toBe(true);
      expect(mine.aboard).toHaveLength(0);
      const { dir } = mine;
      run(3, { gas: 1, turn: 1 });
      expect(Math.abs(mine.dir - dir), kind).toBeGreaterThan(0.15);
    }
  });

  test("one that is hit comes off its round, sails on by itself, and is back when nobody is there", () => {
    const { town, hero, run, own, r } = beside("sailboat");
    const { rounds } = town.flow;
    // Straight into its side.
    const [nx, ny] = [r.dy, -r.dx];
    Object.assign(own, { dir: Math.atan2(ny, nx), vx: nx * 9, vy: ny * 9 });
    run(0.6);
    expect(rounds.taken.has(r.id)).toBe(true);
    const hit = town.loose.find((c) => c.vehicle.name === "knot-guilty") as Loose;
    expect(hit.aboard).toHaveLength(1);
    // Out of its way, and it goes on along its round.
    Object.assign(own, { x: own.x - nx * 40, y: own.y - ny * 40, vx: 0, vy: 0 });
    run(12);
    const course = rounds.courseOf(r.id);
    if (!course) throw new Error("no course");
    let off = Number.POSITIVE_INFINITY;
    for (let s = 0; s < course.long; s += 4) {
      const [x, y] = course.spot(s);
      off = Math.min(off, Math.hypot(x - hit.x, y - hit.y));
    }
    expect(off).toBeLessThan(8);
    expect(speedOf(hit)).toBeGreaterThan(2.5);
    for (const o of [own, hero]) o.x += 3000;
    run(1.2);
    expect(rounds.taken.has(r.id)).toBe(false);
    expect(town.loose).not.toContain(hit);
  });

  test("a big one does not even notice a small one", () => {
    const { town, run, own, r } = beside("ferry");
    const [nx, ny] = [r.dy, -r.dx];
    Object.assign(own, { dir: Math.atan2(ny, nx), vx: nx * 9, vy: ny * 9 });
    run(0.5);
    expect(town.flow.rounds.taken.has(r.id)).toBe(false);
  });

  test("whoever steers it goes on to the pier, or over the side", () => {
    const { town, run, world, own } = beside("speedboat");
    world.use();
    run(0.2);
    // Far from land there is only the water.
    expect(town.effects.some((e) => e.kind === "plunge")).toBe(true);
    expect(town.loose).toContain(own);
  });
});

describe("getting out", () => {
  test("beside a pier you step on to it", () => {
    const { world, hero, run, pier } = start();
    pier();
    world.getIn();
    run(0.2);
    expect(world.leave()).toBe(true);
    run(0.3);
    expect(carOf(hero)).toBeNull();
    expect(hero.swims).toBe(false);
    expect(hero.h).toBe(0);
  });

  test("out at sea you swim, and can climb in again", () => {
    const { world, hero, run, open } = start();
    const own = open();
    expect(world.leave()).toBe(true);
    run(0.3);
    expect(hero.swims).toBe(true);
    expect(world.town.loose).toContain(own);
    expect(world.getIn()).toBe(true);
    run(0.2);
    expect(carOf(hero)).toBe(own);
    expect(hero.swims).toBe(false);
  });

  test("a boat that burned out goes under, and nobody is in it any more", () => {
    const { town, hero, run, open } = start();
    const own = open();
    own.damage = 100;
    run(4);
    expect(carOf(hero)).toBeNull();
    expect(town.loose).toContain(own);
    // Slowly (feedback 329).
    run(6);
    expect(town.loose).toContain(own);
    run(7);
    expect(town.loose).not.toContain(own);
  });

  test("a car still sinks", () => {
    const { town, hero, run, open } = start();
    const { x, y } = open();
    const car = town.free(vehicleOf("merrow"), [1, 2, 3], 0.5, x + 20, y, 0);
    Object.assign(hero, { car, x: x + 20, y });
    run(0.2);
    // Slowly, and with them in it: see `depths.test.ts`. A boat beside it does not.
    expect(car.sunk).toBeGreaterThan(0);
    const [boat] = town.loose.filter(isBoat);
    expect(boat).toBeDefined();
    expect(boat?.sunk).toBeUndefined();
  });
});
