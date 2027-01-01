/** Cars of the game that take the ferry (row 496): they wait, drive on, sail along and drive off, and leave room for who plays. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { ferryOf, withQuays } from "../../map/quays";
import type { Landing } from "../../map/quays/kinds";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Loose } from "../../play/loose";
import { World } from "../../play/world";
import type { Body } from "../../traffic/body";
import { CRAFT, type FerryLine, LIES, onDeckFrom, onMapFrom } from "../../traffic/ferries";
import { atLanding, onLanding } from "../../traffic/ferrylanes";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";

vi.setConfig({ testTimeout: 240_000, hookTimeout: 60_000 });
const cities = new Map<string, City>();
const cityOf = (seed: string): City => {
  const own = cities.get(seed) ?? withQuays(makeCity({ ...defaults(), seed }));
  cities.set(seed, own);
  return own;
};

/** Beside the hall of a landing, so many seconds before a ferry comes in there. */
function begin(seed: string, e: 0 | 1, before = 40, cars = 25) {
  const city = cityOf(seed);
  const flow = new Flow(city, Rides.of(city).street());
  Object.assign(flow, { cars, walkers: 0, hour: 14 });
  const ferries = flow.ferries.lines[0] as FerryLine;
  const l = ferryOf(city)?.landings[e] as Landing;
  let now = ferries.cycle * 4 + (e === 0 ? 0 : LIES + ferries.takes) - before;
  const [x, y] = onLanding(l, -14, 20);
  const world = (() => {
    const area = { x0: x - 60, y0: y - 40, x1: x + 60, y1: y + 40 };
    flow.advance(now, area);
    return new World(flow, x, y, parkedIn);
  })();
  const { town, hero } = world;
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds - 1e-6; t += STEP) {
      now += STEP;
      const at = world.focus();
      flow.advance(now, { x0: at.x - 60, y0: at.y - 40, x1: at.x + 60, y1: at.y + 40 });
      world.step({ ...HANDS_OFF, run: false });
      each?.();
    }
  };
  const lies = () => ferries.all(now).find((s) => s.at === e);
  /** The cars that stand on a ship, in metres of its deck. */
  const deck = (n: number) => {
    const s = ferries.at(n, now);
    return town.loose
      .map((car) => ({ car, at: onDeckFrom(s, car.x, car.y) }))
      .filter(({ car, at: [a, b] }) => car.h > 1 && Math.abs(a) < 32 && Math.abs(b) < 6);
  };
  /** The traffic on the concrete, on the ramp and on deck: to the right, and from the shore. */
  const drives = () =>
    flow.bodies
      .map((b) => ({ b, at: atLanding(l, b.x, b.y) }))
      .filter(({ at: [r, d] }) => Math.abs(r) < 20 && d > -4 && d < 100);
  const put = (n: number, a: number, b: number) => {
    const [px, py] = onMapFrom(ferries.at(n, now), a, b);
    Object.assign(hero, { x: px, y: py, h: CRAFT.deck, v: 0 });
    Object.assign(world, { was: { x: px, y: py }, stood: null });
  };
  const own = { flow, town, world, hero, ferries, l };
  return { ...own, run, lies, deck, drives, put, now: () => now };
}

describe("cars that take the ferry", () => {
  test.each([
    ["b", 0],
    ["b", 1],
    ["d", 0],
    ["n", 1],
  ] as const)("city %s, landing %i: they come and go, and one lane stays free", (seed, e) => {
    const { town, flow, run, lies, deck, drives, l } = begin(seed, e);
    const seen = { off: new Set<Body>(), on: new Set<Loose>(), waits: 0 };
    let [ship, worst] = [-1, 0];
    // Two of them come and go.
    for (let k = 0; k < 2; k++) {
      for (let t = 0; t < 200 && !lies(); t++) run(1);
      const s = lies();
      expect(s).toBeDefined();
      ship = s?.n ?? 0;
      const brings = deck(ship).length;
      seen.waits = Math.max(seen.waits, town.systems.ferrycars.counts.waits[e]);
      let last = 99;
      while (lies()?.n === ship) {
        run(0.5);
        last = lies()?.left ?? 0;
        for (const { b, at } of drives()) {
          const [r, d] = at;
          // On the concrete or on the ramp, never beside it.
          if (d > 27 && d < 35) worst = Math.max(worst, Math.abs(r));
          if (d > 36) expect(b.h).toBeCloseTo(CRAFT.deck, 1);
          // The lane of who plays: on the right for who drives on, and on the way off on that side too.
          const isOff = b.dx * l.dx + b.dy * l.dy < 0;
          if (isOff) seen.off.add(b);
          if (d > 40) expect(isOff ? -r : r, `${seed} ${e} at ${last}`).toBeLessThan(1.5);
        }
      }
      run(1);
      // The ramp is up: nobody drives there any more, and whoever is on board stands still on their place.
      expect(drives().filter(({ at: [, d] }) => d > 24)).toEqual([]);
      const there = deck(ship);
      if (brings > 0) expect(there.length).toBeGreaterThan(0);
      expect(there.length).toBeLessThanOrEqual(6);
      const way = e === 0 ? 1 : -1;
      for (const { car, at } of there) {
        const [a, b] = at;
        seen.on.add(car);
        expect(way * b).toBeLessThan(1);
        expect(Math.abs(a)).toBeLessThan(28);
        expect(car.aboard.length).toBeGreaterThan(0);
      }
    }
    expect(worst).toBeLessThan(5);
    expect(seen.waits).toBeGreaterThan(1);
    // Not every road is a busy one.
    expect(seen.on.size).toBeGreaterThan(1);
    expect(seen.off.size).toBeGreaterThan(1);
    // Those that drove off are in the traffic again, or out of sight.
    const left = flow.bodies.filter((b) => seen.off.has(b));
    for (const b of left) expect(b.pieces.some((p) => p.lane)).toBe(true);
  });

  test("they stand still on deck for a whole crossing, with everybody in them, and drive off on the other side", () => {
    const { run, deck, ferries, put, now, town, lies } = begin("b", 0, 40);
    for (let t = 0; t < 200 && !lies(); t++) run(1);
    const n = lies()?.n ?? 0;
    run((lies()?.left ?? 0) + 0.3);
    put(n, 20, 3.3);
    run(1);
    const before = deck(n).map(({ car, at }) => ({ car, at, people: car.aboard.length }));
    expect(before.length).toBeGreaterThan(1);
    run(ferries.at(n, now()).left - 1);
    for (const { car, at, people } of before) {
      const is = deck(n).find((o) => o.car === car);
      expect(is).toBeDefined();
      expect(Math.hypot((is?.at[0] ?? 99) - at[0], (is?.at[1] ?? 99) - at[1])).toBeLessThan(0.05);
      expect(car.aboard.length).toBe(people);
      expect(car.damage).toBe(0);
    }
    // On the other side they all leave, before it does.
    run(LIES - 6);
    for (const { car } of before) expect(town.loose.includes(car)).toBe(false);
  });

  test("one can be stolen on deck, and then it is an ordinary car", () => {
    const { run, deck, put, world, hero, lies, town, now, flow } = begin("b", 0, 40);
    // In a city without people nobody stays on the street.
    flow.walkers = 60;
    for (let t = 0; t < 200 && !lies(); t++) run(1);
    const n = lies()?.n ?? 0;
    run((lies()?.left ?? 0) + 4);
    put(n, 20, 3.3);
    run(0.3);
    const [first] = deck(n);
    if (!first) throw new Error("Nobody is on board");
    const { at } = first;
    put(n, at[0], at[1] + 1.7);
    run(0.2);
    const people = new Map(deck(n).map(({ car }) => [car, car.aboard.length]));
    for (const car of people.keys()) expect(town.systems.ferrycars.keeps(car)).toBe(true);
    // Whoever is off because somebody hit them does not go with the ferry any more: see `play/drivers.ts`.
    const drives = vi.spyOn(town.drivers, "has").mockReturnValue(true);
    try {
      for (const car of people.keys()) expect(town.systems.ferrycars.keeps(car)).toBe(false);
    } finally {
      drives.mockRestore();
    }
    expect(world.use()).toBe(true);
    run(0.2);
    const { car } = hero;
    if (!car) throw new Error("They got into nothing");
    expect(car.aboard.length).toBeLessThan(people.get(car) ?? 0);
    expect(town.systems.ferrycars.keeps(car)).toBe(false);
    // Whoever drove it stands on the deck beside it, and not in the sea.
    const { ferries, people: folk } = flow;
    const own = folk.walkers.filter((w) => w.low > 1);
    expect(own.length).toBeGreaterThan(0);
    run(ferries.at(n, now()).left - 1);
    const s = ferries.at(n, now());
    for (const o of own) {
      const [a, b] = onDeckFrom(s, o.x, o.y);
      expect(Math.abs(a)).toBeLessThan(31);
      expect(Math.abs(b)).toBeLessThan(6);
      expect(o.low).toBeCloseTo(CRAFT.deck, 1);
    }
    // And there they walk off over the ramp.
    const l = ferryOf(cityOf("b"))?.landings[1] as Landing;
    run(LIES - 2);
    for (const o of own.filter((p) => folk.walkers.includes(p))) {
      const [r, d] = atLanding(l, o.x, o.y);
      expect(o.low).toBeLessThan(0.3);
      expect(d).toBeLessThan(28);
      expect(Math.abs(r)).toBeLessThan(40);
    }
  });

  test("somebody who is parked before them on deck does not get pushed, and they wait for it", () => {
    const { run, lies, town, ferries, now, deck } = begin("b", 0, 40);
    for (let t = 0; t < 200 && !lies(); t++) run(1);
    const s = lies();
    const n = s?.n ?? 0;
    // Right behind the gate, in the first lane they use.
    const [x, y] = onMapFrom(ferries.at(n, now()), -20, -3.3);
    const car = town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, x, y, s?.dir ?? 0);
    Object.assign(car, { h: CRAFT.deck, aboard: [], driven: false });
    run((lies()?.left ?? 0) + 1);
    const own = deck(n).find((o) => o.car === car);
    expect(Math.hypot((own?.at[0] ?? 99) + 20, (own?.at[1] ?? 99) + 3.3)).toBeLessThan(0.4);
    expect(car.damage).toBe(0);
    // The other lane was free.
    expect(deck(n).some(({ car: o, at: [, b] }) => o !== car && Math.abs(b) < 1)).toBe(true);
  });

  test("without traffic there are none", () => {
    const { run, lies, deck, town } = begin("b", 0, 10, 0);
    run(30);
    expect(town.systems.ferrycars.counts.waits).toEqual([0, 0]);
    expect(deck(lies()?.n ?? 0)).toEqual([]);
  });
});
