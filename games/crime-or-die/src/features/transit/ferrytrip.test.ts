/** The ferry in the transit app (row 495): trips that use it, what it says on the way, and the signs. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { makeCity } from "../../map/generate";
import { type Ride, Trips } from "../../map/journey";
import { ferryOf, withQuays } from "../../map/quays";
import type { Landing } from "../../map/quays/kinds";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { Guide } from "../../play/guide";
import { placesOf, spotOf } from "../../play/places";
import { World } from "../../play/world";
import { CRAFT, type FerryLine, LIES, onMapFrom } from "../../traffic/ferries";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import { Transit } from "./rules-plan";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });
const city: City = withQuays(makeCity({ ...defaults(), seed: "b" }));
const rides = Rides.of(city);
const landings = ferryOf(city)?.landings as readonly [Landing, Landing];
const gate = (n: 0 | 1) => ({ x: landings[n].gate[0], y: landings[n].gate[1] });
const islandOf = (n: 0 | 1) => city.islands[landings[n].island]?.name ?? "";

function begin(n: 0 | 1 = 0) {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const ferries = flow.ferries.lines[0] as FerryLine;
  // Somewhere in a round, and none of them lies here.
  let now = ferries.cycle * 4 + (n === 0 ? 0 : ferries.takes + LIES) - 20;
  const at = gate(n);
  const look = (x: number, y: number) => ({ x0: x - 80, y0: y - 60, x1: x + 80, y1: y + 60 });
  flow.advance(now, look(at.x, at.y));
  const world = new World(flow, at.x, at.y, parkedIn, undefined, rides);
  world.time = now;
  const guide = new Guide(world);
  const transit = new Transit(world, guide);
  const { hero } = world;
  let [looked, told] = [0, ""];
  const said: string[] = [];
  const run = (seconds: number) => {
    for (let t = 0; t < seconds - 1e-6; t += STEP) {
      now += STEP;
      flow.advance(now, look(hero.x, hero.y));
      world.time = now;
      world.step({ ...HANDS_OFF, run: false });
      if (now - looked < 0.25) continue;
      looked = now;
      guide.look(now);
      transit.look(now);
      if (transit.step.do !== told) said.push(transit.step.do);
      told = transit.step.do;
    }
  };
  /** There at once, as if they had walked: who is suddenly somewhere else begins on the ground. */
  const put = (x: number, y: number, h = 0) => {
    Object.assign(hero, { x, y, h, v: 0 });
    Object.assign(world, { was: { x, y }, stood: null });
  };
  return { flow, ferries, world, hero, guide, transit, said, run, put, now: () => now };
}
const ferryIn = (legs: readonly { kind: string }[] = []) =>
  legs.find((l): l is Ride => l.kind === "ride" && (l as Ride).system === "ferry");

describe("a trip with the ferry", () => {
  test("from the one landing to the other it is the best way, both ways, and the times are those of the ferry", () => {
    const { ferries, world } = begin();
    const { trips } = world.travels as NonNullable<World["travels"]>;
    for (const [from, to] of [
      [0, 1],
      [1, 0],
    ] as const) {
      for (let k = 0; k < 12; k++) {
        const start = ferries.cycle * 3 + (ferries.every * k) / 12;
        const j = trips.plan(gate(from), gate(to), start);
        const ride = ferryIn(j?.legs);
        expect(ride, `at ${k}`).toBeDefined();
        if (!j || !ride) continue;
        expect(j.legs.map((l) => l.kind)).toEqual(["walk", "ride", "walk"]);
        expect(ride.title).toBe("Ferry");
        expect(ride.towards).toBe(islandOf(to));
        expect(ride.from.name).toBe(`${islandOf(from)} landing`);
        expect(ride.to.name).toBe(`${islandOf(to)} landing`);
        // One really lies there when they get on, and its ramp is still down.
        const [walk] = j.legs;
        const on = start + (walk?.seconds ?? 0) + ride.wait;
        const ship = ferries.all(on - 0.5).find((s) => s.at === from);
        expect(ship, `at ${k}`).toBeDefined();
        expect(ship?.left ?? 0).toBeGreaterThan(2);
        expect(ride.seconds).toBeGreaterThan(ferries.takes);
        expect(ride.seconds).toBeLessThan(ferries.takes + 10);
        // It is drawn over the water, from front to front.
        expect(ride.paths).toHaveLength(1);
        const [path = new Float32Array()] = ride.paths;
        const nearTo = (n: 0 | 1, [x = 0, y = 0]: Float32Array) =>
          expect(Math.hypot(x - landings[n].x, y - landings[n].y)).toBeLessThan(5);
        nearTo(from, path.slice(0, 2));
        nearTo(to, path.slice(-2));
      }
    }
  });

  test("it changes between the ferry and what stops a walk away, and only when that is quicker", () => {
    // Here more than half of the trips between the two islands go by ferry.
    const other = withQuays(makeCity({ ...defaults(), seed: "g" }));
    const own = Rides.of(other);
    const trips = new Trips(other, own);
    const without = new Trips(other, Object.assign(Rides.of(other), { sails: [] }));
    const [a, b] = (ferryOf(other)?.landings ?? []).map((l) => other.islands[l.island]?.districts);
    let [changes, quicker] = [0, 0];
    for (let k = 0; k < 24; k++) {
      const [from, to] = [a?.[(k * 5) % a.length], b?.[(k * 3) % b.length]];
      if (!from || !to) continue;
      const j = trips.plan(from, to, 900 + k * 41);
      const old = without.plan(from, to, 900 + k * 41);
      if (!j) {
        expect(old).toBeNull();
        continue;
      }
      // From some places there is no other way at all.
      const before = old?.seconds ?? Infinity;
      expect(j.seconds).toBeLessThan(before + 60);
      const ferry = ferryIn(j.legs);
      if (!ferry) continue;
      if (j.seconds < before - 60) quicker++;
      for (const [i, leg] of j.legs.entries()) {
        const next = j.legs[i + 1];
        expect(leg.kind).toBe(i % 2 === 0 ? "walk" : "ride");
        if (next) expect([next.from.island, next.from.stop]).toEqual([leg.to.island, leg.to.stop]);
        if (leg.kind !== "walk" || i === 0 || !next) continue;
        if (next !== ferry && j.legs[i - 1] !== ferry) continue;
        changes++;
        // They really walk that far, and get the time for it.
        let long = 0;
        for (let n = 2; n < leg.path.length; n += 2) {
          const [x = 0, y = 0, p = 0, q = 0] = leg.path.slice(n - 2, n + 2);
          long += Math.hypot(p - x, q - y);
        }
        expect(Math.abs(long - leg.metres)).toBeLessThan(leg.metres * 0.25 + 40);
        expect(leg.seconds).toBeGreaterThan(leg.metres / 4);
      }
    }
    expect(changes).toBeGreaterThan(5);
    expect(quicker).toBeGreaterThan(5);
  });

  test("whoever does what the phone says gets there", () => {
    const { transit, said, run, put, guide, ferries, world, now } = begin();
    transit.go({ name: "The other side", ...gate(1) });
    run(0.5);
    expect(transit.step).toMatchObject({ do: "walk", to: `${islandOf(0)} landing` });
    put(guide.goal?.x ?? 0, guide.goal?.y ?? 0);
    run(1);
    // It is not there yet.
    expect(transit.step).toMatchObject({ do: "board", here: false });
    const wait = transit.step.do === "board" ? transit.step.seconds : 0;
    expect(wait).toBeGreaterThan(5);
    run(wait + 4);
    expect(transit.step).toMatchObject({ do: "board", here: true });
    // Up the ramp, to the strip for passengers.
    const ship = ferries.all(now()).find((s) => s.at === 0);
    if (!ship) throw new Error("No ferry lies here");
    put(...onMapFrom(ship, -8, 6.6), CRAFT.deck);
    run(1);
    expect(transit.step.do).toBe("sail");
    expect(world.board()).toMatchObject({ name: "On board", list: [{ towards: islandOf(1) }] });
    const left = transit.step.do === "sail" ? transit.step.seconds : 0;
    expect(left).toBeGreaterThan(ferries.takes);
    run(left - 5);
    expect(transit.step.do === "sail" && transit.step.seconds).toBeLessThan(6);
    run(9);
    expect(transit.step).toMatchObject({ do: "sail", seconds: 0 });
    put(...landings[1].stop);
    run(1);
    expect(transit.step.do).toBe("last");
    put(gate(1).x, gate(1).y);
    run(2);
    expect(transit.news?.why).toBe("there");
    expect(said).toEqual(["walk", "board", "sail", "last", "nothing"]);
  });

  test("whoever is on it by mistake hears where it goes, and what is best from there", () => {
    const { transit, run, put, ferries, now } = begin();
    const all = ferries.all(now());
    const ship = all.find((s) => s.at === null && s.to === 1) ?? ferries.at(0, now());
    put(...onMapFrom(ship, -8, 6.6), CRAFT.deck);
    run(0.2);
    transit.go({ name: "Where they were", ...gate(ship.to === 1 ? 0 : 1) });
    run(1);
    expect(transit.step).toEqual({ do: "off", at: `${islandOf(ship.to)} landing` });
    expect(transit.journey?.legs[0]?.from.island).toBe(landings[ship.to].island);
    expect(ferryIn(transit.journey?.legs)?.towards).toBe(islandOf(ship.to === 1 ? 0 : 1));
  });
});

describe("the sign at a landing", () => {
  test("says when it comes, when it leaves and where it goes, on foot and in a car", () => {
    const { world, run, put, ferries, now } = begin();
    expect(world.board()?.name).not.toBe(`${islandOf(0)} landing`);
    put(...landings[0].stop);
    run(0.1);
    const board = () => world.board();
    expect(board()).toMatchObject({
      name: `${islandOf(0)} landing`,
      list: [{ title: "Ferry", towards: islandOf(1) }],
    });
    const [first] = board()?.list ?? [];
    const comes = first?.in ?? 0;
    expect(comes).toBeGreaterThan(0);
    run(comes + 0.2);
    expect(ferries.all(now()).some((s) => s.at === 0)).toBe(true);
    expect(board()?.list[0]).toMatchObject({ in: 0, via: ["Leaves in 35 s"] });
    // With its ramp going up it is too late.
    run(LIES - 2);
    expect(board()?.list[0]?.in ?? 0).toBeGreaterThan(ferries.every - LIES);
  });
  test("the landings of all lines are in the list of places, the closest one first", () => {
    const { world } = begin(1);
    const own = placesOf(world).find((g) => g.name.startsWith("Ferry"));
    const names = own?.places.map((p) => p.name) ?? [];
    expect(names[0]).toBe(`Ferry to ${islandOf(0)}`);
    expect(names).toContain(`Ferry to ${islandOf(1)}`);
    // And of those to the islands without a bridge: from the city, and back.
    const far = city.islands.filter((i) => i.far);
    expect(far).toHaveLength(3);
    expect(names).toHaveLength(2 + far.length * 2);
    for (const { name } of far) expect(names).toContain(`Ferry to ${name}`);
    const [id = ""] = own?.places.map((p) => p.id) ?? [];
    const [x, y] = landings[1].stop;
    expect(spotOf(world, id)).toEqual({ x, y });
  });
});
