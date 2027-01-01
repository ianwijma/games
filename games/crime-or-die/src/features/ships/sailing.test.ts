/** Container ships: their round, the deck that carries people, the ladder, the wheel, and what stands in the way there. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP, speedOf } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { CREW, lookOf } from "../../people/folk";
import { carOf } from "../../play/guest";
import type { Loose } from "../../play/loose";
import { trace } from "../../play/shots";
import { testSpot } from "../../play/testspot";
import { BOX, HELM, HOUSE, halfAt, LADDER, SHIP, stacksOf, type Vessel } from "../../play/vessel";
import { World } from "../../play/world";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import type { Rounder } from "../../traffic/rounds";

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
  // Nobody of the crew is on board here: see `crew.test.ts`.
  vi.spyOn(town.systems.ships.crews, "tick").mockImplementation(() => {});
  let now = 100;
  const run = (seconds: number, wish: Partial<typeof HANDS_OFF> = {}, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look(hero.x, hero.y));
      world.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  const ships = () => flow.rounds.ships(flow.time);
  /** In the water beside the ladder of one of them. */
  const swims = (n = 0): Vessel => {
    const r = ships()[n] as Rounder;
    const at = (a: number, b: number) => ({
      x: r.x + r.dx * a - r.dy * b,
      y: r.y + r.dy * a + r.dx * b,
    });
    Object.assign(hero, { ...at(LADDER.a, SHIP.wide / 2 + 1.5), h: 0, z: 0, swims: true });
    run(0.6);
    const [ship] = town.systems.ships.all;
    if (!ship) throw new Error("no ship");
    const [x, y] = ship.toMap(LADDER.a, SHIP.wide / 2 + 1);
    Object.assign(hero, { x, y, swims: true });
    run(STEP);
    return ship;
  };
  /** On its deck. */
  const boards = (n = 0): Vessel => {
    const ship = swims(n);
    expect(world.climbAboard()).toBe(true);
    run(STEP);
    return ship;
  };
  const put = (ship: Vessel, a: number, b: number) => {
    const [x, y] = ship.toMap(a, b);
    Object.assign(hero, { x, y, h: SHIP.deck });
    // In small steps, or they count as sent somewhere else.
    (world as unknown as { was: { x: number; y: number } }).was = { x, y };
    (world as unknown as { stood: unknown }).stood = null;
  };
  return { world, town, hero, run, ships, swims, boards, put, flow };
}

describe("the plan of a ship", () => {
  test("there is always a way from the stern to the bow, on both sides", () => {
    for (let k = 0; k < 40; k++) {
      const stacks = stacksOf(k / 40);
      expect(stacks.length).toBeGreaterThan(10);
      for (const { a, b, high } of stacks) {
        expect(high).toBeGreaterThan(0);
        expect(high).toBeLessThanOrEqual(BOX.most);
        expect(a - BOX.long / 2).toBeGreaterThan(HOUSE.a1 + 3);
        expect(a + BOX.long / 2).toBeLessThan(SHIP.bow);
        // The lanes beside the middle, and the ones along the railing.
        expect(Math.abs(Math.abs(b) - 4.9) - BOX.wide / 2).toBeGreaterThan(0.7);
        expect(SHIP.wide / 2 - Math.abs(b) - BOX.wide / 2).toBeGreaterThan(1.8);
      }
    }
    expect(halfAt(0)).toBe(SHIP.wide / 2);
    expect(halfAt(SHIP.long / 2)).toBeLessThan(4);
  });
});

describe("ships that sail round the islands", () => {
  test("some of them, far apart, and never over land, a bridge or a quay", () => {
    const { ships, town, flow } = start();
    const { wet } = town.ground;
    const first = ships();
    expect(first.length).toBeGreaterThan(5);
    for (const [i, p] of first.entries()) {
      for (const q of first.slice(i + 1)) {
        expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(300);
      }
    }
    const course = flow.rounds.courseOf(first[0]?.id ?? "");
    expect(course).not.toBeNull();
    if (!course) return;
    for (let s = 0; s < course.long; s += 30) {
      const [x, y] = course.spot(s);
      const [px, py] = course.spot(s + 10);
      const [dx, dy] = [(px - x) / 10, (py - y) / 10];
      for (const b of [-20, 0, 20]) {
        expect(wet(x - dy * b, y + dx * b)).toBe(true);
        expect(flow.decks.over(x - dy * b, y + dx * b)).toBeNull();
      }
    }
  });

  test("close by one becomes real, keeps its course, and is a picture again when nobody is there", () => {
    const { swims, run, flow, town, hero, ships } = start();
    const before = ships().length;
    const ship = swims();
    expect(ships()).toHaveLength(before - 1);
    const id = (ship.car as Loose).from.replace("field:", "");
    const course = flow.rounds.courseOf(id);
    let worst = 0;
    run(60, {}, () => {
      // They stay beside it, so it stays real.
      const [x, y] = ship.toMap(0, 40);
      Object.assign(hero, { x, y });
      const [cx, cy] = course?.spot(course.at(flow.time)) ?? [0, 0];
      worst = Math.max(worst, Math.hypot(ship.car.x - cx, ship.car.y - cy));
    });
    expect(speedOf(ship.car)).toBeGreaterThan(3.8);
    expect(speedOf(ship.car)).toBeLessThan(5.4);
    expect(worst).toBeLessThan(25);
    Object.assign(hero, { x: SPOT.x, y: SPOT.y });
    run(1.5);
    expect(town.loose).not.toContain(ship.car);
    expect(ships()).toHaveLength(before);
  });
});

describe("on board", () => {
  test("up the ladder out of the water, and out of a boat", () => {
    const { world, swims, hero, town, run } = start();
    const ship = swims();
    expect(world.ladder()).not.toBeNull();
    expect(world.use()).toBe(true);
    run(0.1);
    expect(hero.h).toBe(SHIP.deck);
    expect(hero.swims).toBe(false);
    expect(ship.holds(hero.x, hero.y)).toBe(true);
    // And from a small boat alongside.
    const [x, y] = ship.toMap(LADDER.a, -SHIP.wide / 2 - 1.8);
    const boat = town.free(vehicleOf("splashback"), [1, 2, 3], 0.5, x, y, ship.car.dir);
    Object.assign(hero, { car: boat, x, y, h: 0 });
    Object.assign(boat, { vx: ship.car.vx, vy: ship.car.vy });
    run(STEP * 2);
    expect(carOf(hero)).toBe(boat);
    expect(world.use()).toBe(true);
    run(0.1);
    expect(carOf(hero)).toBeNull();
    expect(hero.h).toBe(SHIP.deck);
  });

  test("the deck takes them along, and turns with the ship", () => {
    const { boards, run, hero } = start();
    const ship = boards();
    run(1);
    const from = ship.toShip(hero.x, hero.y);
    const at = { x: ship.car.x, y: ship.car.y };
    run(30);
    expect(Math.hypot(ship.car.x - at.x, ship.car.y - at.y)).toBeGreaterThan(110);
    const now = ship.toShip(hero.x, hero.y);
    expect(Math.hypot(now[0] - from[0], now[1] - from[1])).toBeLessThan(0.05);
    expect(hero.h).toBe(SHIP.deck);
    expect(hero.down).toBe(0);
  });

  test("they walk over it as over a street, along the lanes and not through containers", () => {
    const { boards, run, hero, put } = start();
    const ship = boards();
    put(ship, HOUSE.a1 + 2, 4.9);
    const { dir } = ship.car;
    // Down the lane, all the way to the bow.
    run(22, { push: 0.9, toward: dir });
    const [a, b] = ship.toShip(hero.x, hero.y);
    expect(a).toBeGreaterThan(35);
    expect(Math.abs(b - 4.9)).toBeLessThan(3.5);
    // Straight into a container they get nowhere.
    const [stack] = ship.stacks.filter((s) => s.b === 0);
    if (!stack) throw new Error("nothing in the middle");
    put(ship, stack.a - BOX.long / 2 - 1, 0);
    run(2, { push: 0.9, toward: ship.car.dir });
    const [c] = ship.toShip(hero.x, hero.y);
    expect(c).toBeLessThan(stack.a - BOX.long / 2);
    expect(hero.h).toBe(SHIP.deck);
  });

  test("the railing holds them, and at a ladder it is open: there they fall in the water", () => {
    const { boards, run, hero, put } = start();
    const ship = boards();
    put(ship, 30, 8);
    run(3, { push: 0.9, toward: ship.car.dir + Math.PI / 2 });
    expect(hero.h).toBe(SHIP.deck);
    expect(ship.holds(hero.x, hero.y)).toBe(true);
    put(ship, LADDER.a, 8);
    run(3, { push: 0.9, toward: ship.car.dir + Math.PI / 2 });
    expect(hero.h).toBeLessThan(1);
    expect(hero.swims).toBe(true);
    expect(ship.holds(hero.x, hero.y)).toBe(false);
  });

  test("a container stops a bullet, and down a lane it flies on", () => {
    const { boards, put, hero, world, town, flow } = start();
    const ship = boards();
    const [stack] = ship.stacks.filter((s) => s.b === 0);
    if (!stack) throw new Error("nothing in the middle");
    const { near, loose } = world;
    const around = { near, loose, flow, town };
    put(ship, stack.a - BOX.long / 2 - 4, 0);
    const at = { x: hero.x, y: hero.y, h: SHIP.deck, dir: ship.car.dir };
    expect(trace(around, at, 40, []).far).toBeLessThan(4.5);
    const [x, y] = ship.toMap(HOUSE.a1 + 3, 4.9);
    expect(trace(around, { ...at, x, y }, 40, []).far).toBeGreaterThan(30);
  });

  test("somebody who does not play goes along too", () => {
    const { boards, town, run, flow } = start();
    const ship = boards();
    const [x, y] = ship.toMap(-32, 3);
    const w = flow.people.join(x, y, lookOf(CREW.courier, 4), undefined, 3000);
    if (!w) throw new Error("nobody");
    Object.assign(w, { state: "work", duty: true, hired: true, low: SHIP.deck });
    run(12);
    const [a, b] = ship.toShip(w.x, w.y);
    expect(Math.hypot(a + 32, b - 3)).toBeLessThan(0.6);
    expect(town.flow.people.walkers).toContain(w);
  });
});

describe("at the wheel", () => {
  test("whoever stands at the door of the bridge can take it, and it answers late", () => {
    const { boards, put, world, run, hero, town } = start();
    const ship = boards();
    expect(world.within()).toBeNull();
    put(ship, HELM.a, HELM.b);
    run(STEP);
    expect(world.within()?.helm).toBe(true);
    expect(world.getIn()).toBe(true);
    run(0.2);
    expect(hero.car).toBe(ship.car);
    expect(town.systems.ships.has(ship.car as Loose)).toBe(false);
    const { dir } = ship.car;
    run(1, { gas: 1, turn: 1 });
    expect(Math.abs(ship.car.dir - dir)).toBeLessThan(0.03);
    run(20, { gas: 1, turn: 1 });
    expect(ship.car.dir - dir).toBeGreaterThan(0.4);
    // Letting go is only a step on deck. Without anybody it goes on, slower and slower.
    const v = speedOf(ship.car);
    expect(world.leave()).toBe(true);
    run(5);
    expect(hero.h).toBe(SHIP.deck);
    expect(ship.holds(hero.x, hero.y)).toBe(true);
    expect(speedOf(ship.car)).toBeLessThan(v);
    expect(speedOf(ship.car)).toBeGreaterThan(v * 0.7);
  });

  test("one that somebody steered away and left is on its round again", () => {
    const { boards, put, world, run, town, hero, ships } = start();
    const before = ships().length;
    const ship = boards();
    put(ship, HELM.a, HELM.b);
    run(STEP);
    world.getIn();
    run(5, { gas: 1, turn: 1 });
    expect(town.loose).toContain(ship.car);
    expect(ships()).toHaveLength(before - 1);
    world.leave();
    run(0.1);
    Object.assign(hero, { x: SPOT.x, y: SPOT.y, h: 0 });
    run(1.5);
    expect(town.loose).not.toContain(ship.car);
    expect(ships()).toHaveLength(before);
  });

  test("no land under it: the shore stops the whole length of it", () => {
    const { boards, put, world, run, town, hero } = start();
    const ship = boards();
    put(ship, HELM.a, HELM.b);
    run(STEP);
    world.getIn();
    const { wet } = town.ground;
    // Straight to the middle of the islands.
    const [cx, cy] = [SPOT.x, SPOT.y];
    let dry = 0;
    run(260, {}, () => {
      const { car } = ship;
      const off = Math.atan2(cy - car.y, cx - car.x) - car.dir;
      const turn = Math.max(-1, Math.min(1, Math.atan2(Math.sin(off), Math.cos(off)) * 3));
      world.step({ ...HANDS_OFF, run: false, gas: 1, turn });
      for (const a of [-45, -20, 0, 20, 45]) {
        const [x, y] = ship.toMap(a, 0);
        if (!wet(x, y)) dry++;
      }
    });
    expect(dry).toBe(0);
    expect(hero.car).toBe(ship.car);
    expect(ship.car.damage).toBeLessThan(5);
  });
});
