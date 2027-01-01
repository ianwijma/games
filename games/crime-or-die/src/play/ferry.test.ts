/** On board of the ferry (rows 493 to 496): with a car and on foot, for a whole crossing, and off again on the other island. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, inBox, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { ferryOf, withQuays } from "../map/quays";
import type { Landing } from "../map/quays/kinds";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { CRAFT, type Ferries, LIES, onDeckFrom, onMapFrom } from "../traffic/ferries";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { LANES, planOf } from "./decks";
import { World } from "./world";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });
// One with a crossing of half a minute.
const city: City = withQuays(makeCity({ ...defaults(), seed: "b" }));
const rides = Rides.of(city);
const landings = ferryOf(city)?.landings as readonly [Landing, Landing];

/** At the first landing, so many seconds after a ferry came in there. */
function begin(after = 5) {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const { ferries } = flow;
  // The first one of the line comes in at 0.
  let now = (ferries.lines[0]?.cycle ?? 0) * 4 + after;
  const look = (x: number, y: number) => ({ x0: x - 80, y0: y - 60, x1: x + 80, y1: y + 60 });
  const [{ x, y, dx, dy }] = landings;
  const spot = { x: x - dx * 20, y: y - dy * 20 };
  flow.advance(now, look(spot.x, spot.y));
  const world = new World(flow, spot.x, spot.y, parkedIn);
  const { town, hero } = world;
  const run = (seconds: number, wish: object = {}, each?: () => void) => {
    for (let t = 0; t < seconds - 1e-6; t += STEP) {
      now += STEP;
      flow.advance(now, look(hero.x, hero.y));
      world.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  const ship = () => ferries.at(0, now);
  const onDeck = (o: { x: number; y: number }) => onDeckFrom(ship(), o.x, o.y);
  /** In a car on the concrete, right before the ramp and looking at the ship. */
  const drives = () => {
    const car = town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, spot.x, spot.y, 0);
    Object.assign(car, { dir: Math.atan2(dy, dx), aboard: [], h: 0 });
    Object.assign(hero, { car, x: car.x, y: car.y });
    run(0.2);
    return car;
  };
  /** Until it stands. Whoever brakes for longer drives back. */
  const stops = () => {
    const { car } = hero;
    const isFast = () => car !== null && Math.hypot(car.vx, car.vy) > 0.3;
    for (let k = 0; k < 300 && isFast(); k++) run(STEP, { brake: 1 });
    run(0.5);
  };
  return { flow, world, town, hero, run, ship, onDeck, drives, stops, ferries, now: () => now };
}
/** Seconds until the one that lies here now leaves, and until it is at the other side. */
const left = (f: Ferries, now: number) => f.at(0, now).left;

describe("with a car", () => {
  test("it drives on over the ramp, stays on its spot of the deck for the whole crossing, and drives off", () => {
    const { run, ship, onDeck, drives, stops, ferries, now, hero } = begin();
    const car = drives();
    expect(ship().at).toBe(0);
    // Up the ramp, onto the deck, and stop there.
    run(3.4, { gas: 0.75, toward: car.dir });
    stops();
    expect(car.h).toBeCloseTo(CRAFT.deck, 1);
    const [a, b] = onDeck(car);
    expect(Math.abs(a)).toBeLessThan(CRAFT.long / 2 - 3);
    expect(Math.abs(b)).toBeLessThan(LANES.half);
    // The whole crossing, and it never slides, sinks or turns.
    run(left(ferries, now()) + 0.5);
    expect(ship().at).toBeNull();
    let [far, turned, top] = [0, 0, 0];
    const way = car.dir - ship().dir;
    run(left(ferries, now()) + 4, {}, () => {
      const [p, q] = onDeck(car);
      far = Math.max(far, Math.hypot(p - a, q - b));
      turned = Math.max(turned, Math.abs(car.dir - ship().dir - way) % (Math.PI * 2));
      top = Math.max(top, Math.abs(ship().v));
      expect(car.h).toBeCloseTo(CRAFT.deck, 1);
    });
    expect(top).toBeGreaterThan(20);
    expect(far).toBeLessThan(0.5);
    expect(turned).toBeLessThan(0.05);
    expect(car.damage).toBeLessThan(1);
    expect([hero.x, hero.y]).toEqual([car.x, car.y]);
    // And straight on, off at the other end.
    expect(ship().at).toBe(1);
    run(5, { gas: 0.8, toward: car.dir });
    const { x, y, dx, dy } = landings[1];
    expect((car.x - x) * dx + (car.y - y) * dy).toBeLessThan(-5);
    expect(car.h).toBeLessThan(0.2);
  });

  test("the gate stops it at sea", () => {
    const { run, ship, onDeck, drives, stops, ferries, now } = begin();
    const car = drives();
    run(3.4, { gas: 0.75, toward: car.dir });
    stops();
    run(left(ferries, now()) + 12);
    expect(ship().at).toBeNull();
    run(6, { gas: 1, toward: car.dir });
    const [a] = onDeck(car);
    expect(Math.abs(a)).toBeLessThan(CRAFT.long / 2);
    expect(car.h).toBeCloseTo(CRAFT.deck, 1);
  });

  test("one that nobody sits in goes along too", () => {
    const { run, ship, onDeck, drives, stops, ferries, now, town, world } = begin();
    const car = drives();
    run(3.4, { gas: 0.75, toward: car.dir });
    stops();
    expect(world.use()).toBe(true);
    run(0.3);
    const [a, b] = onDeck(car);
    expect(town.driverOf(car)).toBeNull();
    run(left(ferries, now()) + 14);
    expect(ship().at).toBeNull();
    const [p, q] = onDeck(car);
    expect(Math.hypot(p - a, q - b)).toBeLessThan(0.4);
    expect(car.h).toBeCloseTo(CRAFT.deck, 1);
  });
});

describe("on foot", () => {
  test("you walk on, all over the deck, and off again on the other island", () => {
    const { run, ship, onDeck, ferries, now, hero } = begin();
    const { x, y, dx, dy } = landings[0];
    // In line with the strip on the side of the wheelhouse, and with the way past that.
    Object.assign(hero, { x: x - dx * 10 - dy * 6, y: y - dy * 10 + dx * 6, h: 0 });
    run(0.2);
    const out = Math.atan2(dy, dx);
    run(8, { push: 0.9, toward: out });
    expect(hero.h).toBeCloseTo(CRAFT.deck, 1);
    const [a, b] = onDeck(hero);
    expect(Math.abs(b)).toBeGreaterThan(LANES.half);
    run(left(ferries, now()) + 10);
    expect(ship().at).toBeNull();
    const [p, q] = onDeck(hero);
    expect(Math.hypot(p - a, q - b)).toBeLessThan(0.3);
    expect(hero.swims).toBe(false);
    run(left(ferries, now()) + 4);
    expect(ship().at).toBe(1);
    run(20, { push: 1, toward: ship().dir });
    const end = landings[1];
    expect((hero.x - end.x) * end.dx + (hero.y - end.y) * end.dy).toBeLessThan(-3);
    expect(hero.swims).toBe(false);
    expect(hero.h).toBeLessThan(0.2);
  });
});

describe("its plan", () => {
  const plan = planOf(vehicleOf(CRAFT.name));
  test("has room for 27 cars, and none of them stands in a bench, the wheelhouse or a railing", () => {
    if (!plan) throw new Error("no plan");
    let places = 0;
    for (const b of LANES.at) {
      for (let k = 0; k < LANES.many; k++) {
        const a = (k - (LANES.many - 1) / 2) * LANES.place;
        places++;
        for (const s of [...plan.solid, ...plan.rails]) {
          const box = { ...s, x: s.a, y: s.b, dir: s.turn } as never;
          for (const p of [-2.4, 0, 2.4]) {
            for (const q of [-1, 0, 1]) expect(inBox(box, a + p, b + q, 0.1)).toBe(false);
          }
        }
        expect(Math.abs(a) + 2.4).toBeLessThan(CRAFT.long / 2 - 1);
      }
    }
    expect(places).toBe(27);
  });
  test("is the same size as the ship of the timetable", () => {
    expect([plan?.long, plan?.wide, plan?.deck]).toEqual([CRAFT.long, CRAFT.wide, CRAFT.deck]);
    expect(LIES).toBeGreaterThan(20);
    expect(onMapFrom({ x: 1, y: 2, dir: 0 }, 3, 4)).toEqual([4, 6]);
  });
});
