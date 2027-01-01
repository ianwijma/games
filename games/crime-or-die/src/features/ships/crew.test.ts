/** The sailors of a container ship (feedback 338 to 340): calm until you climb on board, never more than there were, and off it when it burns. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Effect } from "../../play/effects";
import type { Loose } from "../../play/loose";
import { shipsOf, teleport } from "../../play/places";
import { isClear } from "../../play/shipdeck";
import { testSpot } from "../../play/testspot";
import { BOX, HELM, HOUSE, halfAt, LADDER, SHIP, stacksOf, type Vessel } from "../../play/vessel";
import { World } from "../../play/world";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import type { Walker } from "../../traffic/walker";
import { ARMED, PLAIN, toSide, wayTo } from "./rules-crew";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });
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
  const effects: Effect[] = [];
  const run = (seconds: number, wish: Partial<typeof HANDS_OFF> = {}, each?: () => void) => {
    for (let t = 0; t < seconds - 1e-6; t += STEP) {
      now += STEP;
      flow.advance(now, look(hero.x, hero.y));
      world.step({ ...HANDS_OFF, run: false, ...wish });
      for (const e of town.effects) if (!effects.includes(e)) effects.push(e);
      each?.();
    }
  };
  const go = (x: number, y: number, h: number) => {
    Object.assign(hero, { x, y, h, v: 0, z: 0, swims: h === 0 });
    Object.assign(world, { was: { x, y }, stood: null });
  };
  /** Close to the closest ship, in the water beside it. */
  const near = (): Vessel => {
    const [r] = world.cargoShips;
    if (!r) throw new Error("No ship");
    go(r.x + 60, r.y + 60, 0);
    run(1);
    const [ship] = town.systems.ships.all;
    if (!ship) throw new Error("It is not a real one");
    return ship;
  };
  const put = (ship: Vessel, a: number, b: number) => go(...ship.toMap(a, b), SHIP.deck);
  const crew = (ship: Vessel) => town.systems.ships.crews.on(ship.car as Loose);
  return { world, town, hero, run, near, put, go, crew, effects };
}
const kill = (w: Walker) => Object.assign(w, { state: "lie", hurt: true });

describe("a crew on every container ship", () => {
  test("six to ten have a gun, a few have none, and all of them stand on deck and not in a container", () => {
    const { near, crew, run, town } = start();
    const ship = near();
    const { armed, plain } = crew(ship);
    expect(armed.length).toBeGreaterThanOrEqual(ARMED[0]);
    expect(armed.length).toBeLessThanOrEqual(ARMED[1]);
    expect(plain.length).toBeGreaterThanOrEqual(PLAIN[0]);
    expect(plain.length).toBeLessThanOrEqual(PLAIN[1]);
    let walked = 0;
    run(25, {}, () => {
      for (const w of [...armed, ...plain]) {
        const [a, b] = ship.toShip(w.x, w.y);
        expect(Math.abs(b)).toBeLessThan(halfAt(a) - 0.3);
        expect(w.low).toBeCloseTo(SHIP.deck, 1);
        const inOne = ship.stacks.some(
          (s) => Math.abs(s.a - a) < BOX.long / 2 && Math.abs(s.b - b) < BOX.wide / 2,
        );
        expect(inOne).toBe(false);
      }
      walked = Math.max(walked, ...plain.map((w) => w.v));
    });
    // Those without a gun walk up and down.
    expect(walked).toBeGreaterThan(1);
    expect(town.flow.people.walkers.length).toBe(armed.length + plain.length);
  });

  test("nobody of them ever comes on the ship of a job, not even for a moment: that has guards of its own", () => {
    const { near, crew, town } = start();
    const keeps = vi.spyOn(town.systems.jobs, "keeps").mockReturnValue(true);
    const comes = vi.spyOn(town.flow.people, "join");
    const ship = near();
    expect(keeps).toHaveBeenCalledWith(ship.car);
    expect(comes).not.toHaveBeenCalled();
    expect(crew(ship)).toEqual({ armed: [], plain: [] });
  });

  test("they do nothing to somebody beside the ship, also when that one shoots", () => {
    const { near, crew, run, town, world } = start();
    const ship = near();
    const shots = vi.spyOn(town, "shootsAt");
    run(6);
    town.bang(world.hero.x, world.hero.y, world);
    run(6);
    expect(shots).not.toHaveBeenCalled();
    expect(crew(ship).armed.every((w) => w.state === "work")).toBe(true);
  });

  test("they shoot as soon as somebody is on board, and calm down after they left", () => {
    const { near, run, put, town, world, go, crew } = start();
    const ship = near();
    const shots = vi.spyOn(town, "shootsAt");
    // Where somebody comes up the ladder. Nobody sees them there at first.
    put(ship, LADDER.a, 9);
    let seconds = 0;
    for (; seconds < 12 && shots.mock.calls.length === 0; seconds += 0.5) run(0.5);
    expect(seconds).toBeLessThan(12);
    expect(seconds).toBeGreaterThan(0.4);
    // Never more than two at the same time.
    expect(crew(ship).armed.filter((w) => w.state === "fight").length).toBeLessThanOrEqual(2);
    // Off again: it is over after a while.
    const [x, y] = ship.toMap(0, 60);
    go(x, y, 0);
    Object.assign(world.vitals, { health: 100 });
    run(20);
    shots.mockClear();
    run(5);
    expect(shots).not.toHaveBeenCalled();
  });

  test("they hit whoever stands at the wheel too, and not the ship", () => {
    const { near, run, put, world, town } = start();
    const ship = near();
    put(ship, HELM.a, HELM.b);
    run(0.1);
    expect(world.use()).toBe(true);
    expect(world.hero.car).toBe(ship.car);
    const hit = vi.spyOn(world, "mugged");
    for (let k = 0; k < 40 && hit.mock.calls.length === 0; k++) run(0.5);
    expect(hit).toHaveBeenCalled();
    expect(ship.car.damage).toBe(0);
    expect(town.loose).toContain(ship.car);
  });

  test("from every spot on deck they find a way to every other one, round the containers", () => {
    const { near } = start();
    const ship = near();
    const spots = [
      ...[-50, -31, -8, 6, 20, 44].flatMap((a) => [-1, 1].map((s) => ({ a, b: s * 7 }))),
      ...[-23, -8.6, 5.8, 20.2].flatMap((a) => [-1, 1].map((s) => ({ a, b: s * 4.9 }))),
    ].filter(({ a, b }) => {
      return !ship.stacks.some((s) => Math.abs(s.a - a) < 6.6 && Math.abs(s.b - b) < 1.7);
    });
    expect(spots.length).toBeGreaterThan(10);
    for (const from of spots) {
      for (const to of spots) {
        let at = from;
        for (let n = 0; n < 900 && Math.hypot(to.a - at.a, to.b - at.b) > 0.3; n++) {
          const [a, b] = wayTo(ship, at, to);
          const far = Math.hypot(a - at.a, b - at.b) || 1;
          const step = Math.min(far, 0.3);
          at = { a: at.a + ((a - at.a) / far) * step, b: at.b + ((b - at.b) / far) * step };
          const isIn = ship.stacks.some(
            (s) => Math.abs(s.a - at.a) < BOX.long / 2 && Math.abs(s.b - at.b) < BOX.wide / 2,
          );
          expect(isIn).toBe(false);
        }
        expect(Math.hypot(to.a - at.a, to.b - at.b), JSON.stringify([from, to])).toBeLessThan(0.4);
      }
    }
  });

  test("those without a gun run to the far end when somebody is there", () => {
    const { near, run, put, crew } = start();
    const ship = near();
    put(ship, LADDER.a, 9);
    run(20);
    for (const w of crew(ship).plain) {
      const [a] = ship.toShip(w.x, w.y);
      expect(a).toBeGreaterThan(38);
    }
  });

  test("whoever is dead stays dead, also after everybody was away", () => {
    const { near, run, crew, go, town } = start();
    const ship = near();
    const { armed, plain } = crew(ship);
    const { from } = ship.car as Loose;
    for (const w of armed) kill(w);
    run(0.5);
    expect(crew(ship).armed).toEqual([]);
    expect(crew(ship).plain).toHaveLength(plain.length);
    // Away, until it is only a picture on its round again.
    go(SPOT.x, SPOT.y, 0);
    run(2);
    expect(town.systems.ships.all).toEqual([]);
    expect(town.flow.people.walkers.filter((w) => w.duty)).toEqual([]);
    const back = near();
    expect((back.car as Loose).from).toBe(from);
    expect(crew(back).armed).toEqual([]);
    expect(crew(back).plain).toHaveLength(plain.length);
    // Only after a ship was lost there is a new one, with a new crew.
    town.systems.ships.crews.renews(from, ship.car);
    go(SPOT.x, SPOT.y, 0);
    run(2);
    expect(crew(near()).armed).toHaveLength(armed.length);
  });
});

describe("a ship that burns", () => {
  test("everybody runs to the side and jumps into the water, before it explodes", () => {
    const { near, run, crew, town, effects } = start();
    const ship = near();
    const car = ship.car as Loose;
    const { armed, plain } = crew(ship);
    const all = armed.length + plain.length;
    Object.assign(car, { damage: 95, fuse: 25 });
    let first = 0;
    for (let t = 0; t < 22; t += 0.5) {
      run(0.5);
      const { armed: a, plain: p } = crew(ship);
      if (first === 0 && a.length + p.length < all) first = t;
    }
    expect(first).toBeGreaterThan(0.4);
    expect(town.flow.people.walkers.filter((w) => w.duty)).toEqual([]);
    const jumps = effects.filter((e) => e.kind === "plunge");
    expect(jumps.length).toBe(all);
    for (const j of jumps) expect(town.ground.wet(j.x, j.y)).toBe(true);
    expect(car.damage).toBeLessThan(100);
  });
  test("from everywhere on deck there is a way to the railing", () => {
    for (let k = 0; k < 12; k++) {
      const stacks = stacksOf(k / 12);
      for (let a = -52; a <= 50; a += 1.5) {
        for (const b of [-9.5, -4.9, -1, 1, 4.9, 9.5]) {
          const inHouse = a > HOUSE.a0 - 0.5 && a < HOUSE.a1 + 0.5 && Math.abs(b) < 8.5;
          const inBox = stacks.some((s) => Math.abs(s.a - a) < 6.5 && Math.abs(s.b - b) < 1.6);
          if (inHouse || inBox || Math.abs(b) > halfAt(a) - 0.6) continue;
          let [p, q] = [a, b];
          for (let n = 0; n < 3; n++) [p, q] = toSide(p, q);
          expect(Math.abs(q), `${a},${b}`).toBeGreaterThan(Math.min(9.4, halfAt(p) - 1.1));
        }
      }
    }
  });
});

describe("the teleport onto a ship", () => {
  test("the cheat puts them on its deck, at the top of the ladder", () => {
    const { world, run, town, hero } = start();
    const { places } = shipsOf(world);
    expect(places).toHaveLength(3);
    expect(places[0]?.name).toBe("Container ship 1, on deck");
    for (const p of [places[2], places[0]]) {
      expect(teleport(world, p?.id ?? "")).toBe(true);
      run(2);
      const ship = town.systems.ships.under(hero.x, hero.y, hero.h);
      expect(ship).not.toBeNull();
      expect(hero.h).toBeCloseTo(SHIP.deck, 1);
      expect(hero.swims).toBe(false);
      const [a] = ship?.toShip(hero.x, hero.y) ?? [0];
      expect(Math.abs(a - LADDER.a)).toBeLessThan(3);
    }
    expect(teleport(world, "ship-nothing")).toBe(false);
  });
  test("two on the same side of a container see each other, and two around it do not", () => {
    const { near } = start();
    const ship = near();
    const [stack] = ship.stacks;
    if (!stack) throw new Error("No containers");
    const at = (a: number, b: number) => {
      const [x, y] = ship.toMap(a, b);
      return { x, y };
    };
    expect(isClear(ship, at(-20, 9.6), at(20, 9.6))).toBe(true);
    const { a, b } = stack;
    expect(isClear(ship, at(a, b - 2), at(a, b + 2))).toBe(false);
  });
});
