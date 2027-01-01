/** Transit on the phone: whoever does what it says gets there, and whoever does not gets another plan. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { titleOf } from "../../map/board";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { onMap } from "../../map/stations";
import type { City } from "../../map/types";
import type { Friend } from "../../people/health";
import { Guide } from "../../play/guide";
import { testSpot } from "../../play/testspot";
import { World } from "../../play/world";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import { getOn } from "./rules";
import { type Step, Transit } from "./rules-plan";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity(defaults());
const rides = Rides.of(city);
const flow = new Flow(city);
const begin = testSpot(city);
/** Somewhere in every district of the city. Nothing goes to an islet, and it has no bridge. */
const districts = city.islands
  .filter((i) => i.transit.stops.length > 0)
  .flatMap((i) => i.districts)
  .map(({ x, y, name }) => ({ x, y, name }));

function start() {
  const world = new World(flow, begin.x, begin.y, parkedIn, undefined, rides);
  const guide = new Guide(world);
  const transit = new Transit(world, guide);
  const { hero, travels } = world;
  if (!travels) throw new Error("Nothing drives here");
  let now = 200;
  const pass = (seconds: number) => {
    now += seconds;
    world.time = now;
    // On board they go along with it.
    if (travels.now?.kind === "ride") world.step({ ...HANDS_OFF, run: false });
    guide.look(now);
    transit.look(now);
  };
  /** Onto the platform or the side of the road where it stops. */
  const toStop = (ride: Extract<Step, { do: "wait" }>["ride"]): boolean => {
    const { island, stop } = ride.from;
    const { stations, kerbs, stops, lines } = (city.islands[island] as City["islands"][0]).transit;
    const line = lines[ride.line];
    const right = () => {
      transit.look(now);
      return transit.step.do === "wait" && !transit.step.over;
    };
    if (["metro", "express", "train"].includes(line?.system ?? "")) {
      const own = stations.filter((s) => s.stop === stop && s.line === ride.line);
      const walk = travels.walkOf(island, stop);
      for (const s of own) {
        for (const [n, f] of s.floors.entries()) {
          if (f.kind !== "platform") continue;
          // A platform between two tracks has another direction on every side.
          for (const b of [f.b[0] + 0.8, f.b[1] - 0.8]) {
            const free = walk.onPlatform(s, n, ...onMap(s, 0, b));
            [hero.x, hero.y] = [free.x, free.y];
            travels.now = { kind: "station", island, stop, walk, at: free.at };
            if (right()) return true;
          }
        }
      }
      return false;
    }
    const s = stops[stop] as (typeof stops)[0];
    if (line?.system === "tram") {
      // On the platform, and on no other one.
      const { step } = transit;
      const towards = "towards" in step ? step.towards : "";
      const spot = travels.tramSpot(island, stop, titleOf(line), towards, now);
      if (spot) Object.assign(hero, spot);
      return spot !== null && right();
    }
    const sides = kerbs.filter((k) => k.stop === stop && k.system === line?.system);
    const all = [
      ...sides.map((k) => ({ x: k.x - k.dy * 1.6, y: k.y + k.dx * 1.6 })),
      ...[1, -1].map((k) => ({ x: s.x - s.dy * k * s.half, y: s.y + s.dx * k * s.half })),
    ];
    for (const spot of all) {
      Object.assign(hero, spot);
      if (right()) return true;
    }
    return false;
  };
  /** Does what the phone says until they are there. Gives back what it said, once for every change. */
  const obey = (most = 4000): string[] => {
    const said: string[] = [];
    let wrong = 0;
    const end = now + most;
    while (now < end && transit.goal) {
      const { step } = transit;
      if (said[said.length - 1] !== step.do) said.push(step.do);
      if (step.do === "walk" || step.do === "last") {
        // There at once: how you walk there is the work of the guide.
        const { goal } = guide;
        if (travels.now?.kind === "station") travels.now = null;
        if (goal) Object.assign(hero, { x: goal.x, y: goal.y });
      } else if (step.do === "platform") {
        if (!toStop(step.ride)) wrong++;
        if (wrong > 5) throw new Error(`No platform at ${step.ride.from.name}`);
      } else if (step.do === "wait") {
        if (!toStop(step.ride)) wrong++;
        if (wrong > 5) throw new Error(`No way on at ${step.ride.from.name}`);
        const line = city.islands[step.ride.island]?.transit.lines[step.ride.line];
        const label = getOn(line ? titleOf(line) : "", step.towards);
        if (step.seconds === 0) {
          world
            .choices()
            .find((c) => c.label === label)
            ?.act();
        }
      } else if (step.do === "off" || (step.do === "ride" && step.stops === 0)) {
        world
          .choices()
          .find((c) => c.label === "Get off")
          ?.act();
      }
      pass(1);
    }
    return said;
  };
  return { world, guide, transit, travels, hero, pass, obey, clock: () => now };
}
const far = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

describe("whoever does what the phone says", () => {
  test("gets there, by every kind of transport", () => {
    const systems = new Set<string>();
    let changes = 0;
    // From everywhere to somewhere else, the same trips every time.
    for (let n = 0; n < 24; n++) {
      const to = districts[(n * 7 + 3) % districts.length] as (typeof districts)[0];
      const from = districts[(n * 5) % districts.length] as (typeof districts)[0];
      const { transit, guide, hero, pass, obey } = start();
      Object.assign(hero, { x: from.x, y: from.y });
      transit.go(to);
      pass(1);
      const legs = transit.journey?.legs ?? [];
      const on = legs.filter((l) => l.kind === "ride");
      for (const r of on) {
        systems.add(city.islands[r.island]?.transit.lines[r.line]?.system ?? "?");
      }
      if (on.length > 1) changes++;
      const said = obey();
      const name = `${from.name} to ${to.name}: ${said.join(", ")}`;
      expect(transit.news, name).toEqual({ name: to.name, why: "there" });
      expect(guide.goal, name).toBe(null);
      // It never sends them onto the wrong one. They walk in no time, so they can get one that is sooner.
      expect(said, name).not.toContain("off");
      const taken = said.filter((s) => s === "ride").length;
      expect(taken, name).toBeLessThanOrEqual(on.length + 1);
      if (on.length > 0) expect(taken, name).toBeGreaterThan(0);
    }
    expect([...systems].sort()).toEqual(expect.arrayContaining(["metro", "tram"]));
    expect(changes).toBeGreaterThan(2);
  });
});

const isSame = (a: Step, b: Step) =>
  a.do === "ride" && b.do === "ride" && a.stops === b.stops && a.ride.to.name === b.ride.to.name;
/** A trip with a ride of at least three stops. */
function onBoard() {
  for (const to of districts) {
    const all = start();
    all.transit.go(to);
    all.pass(1);
    const ride = all.transit.journey?.legs[1];
    if (ride?.kind !== "ride" || ride.stops < 3 || ride.to.island !== 0) continue;
    for (let t = 0; t < 900 && all.transit.step.do !== "ride"; t++) all.obey(1);
    if (all.transit.step.do === "ride") return { ...all, to, ride };
  }
  throw new Error("No such trip");
}

test("whoever waits at the stop is told to wait, until it is there", () => {
  let seen = 0;
  for (const to of districts) {
    const { transit, pass, obey } = start();
    transit.go(to);
    pass(1);
    if (transit.journey?.legs[1]?.kind !== "ride") continue;
    for (let t = 0; t < 5 && transit.step.do !== "wait"; t++) obey(1);
    // Once more, so they stand on the right side.
    obey(1);
    const { journey, step } = transit;
    if (step.do !== "wait" || step.over) continue;
    seen++;
    let least = Infinity;
    for (let t = 0; t < step.ride.every + 5; t += 0.5) {
      pass(0.5);
      expect(transit.journey, `${to.name}, after ${t} s`).toBe(journey);
      expect(transit.step.do, `${to.name}, after ${t} s`).toBe("wait");
      if (transit.step.do === "wait") least = Math.min(least, transit.step.seconds);
    }
    // And it says so when it comes.
    expect(least, to.name).toBe(0);
    if (seen >= 6) break;
  }
  expect(seen).toBeGreaterThan(3);
});

describe("whoever does something else", () => {
  test("rides on past their stop, and gets another plan from the next one", () => {
    const { transit, travels, pass, obey, to, ride } = onBoard();
    const counts: number[] = [];
    for (let t = 0; t < 900 && transit.step.do === "ride"; t++) {
      if (counts[counts.length - 1] !== transit.step.stops) counts.push(transit.step.stops);
      if (transit.step.stops === 0) break;
      pass(1);
    }
    // It counts down to their stop, one by one.
    expect(counts).toEqual(Array.from({ length: counts.length }, (_, k) => counts.length - 1 - k));
    expect(counts.length).toBeGreaterThan(2);
    // They stay on.
    const { step } = transit;
    for (let t = 0; t < 200 && isSame(transit.step, step); t++) pass(1);
    expect(travels.now?.kind).toBe("ride");
    // Off at the next one, or on to another stop that is good too. Never back to the one they missed.
    expect(["off", "ride"]).toContain(transit.step.do);
    if (transit.step.do === "off") expect(transit.step.at).not.toBe(ride.to.name);
    obey();
    expect(transit.news).toEqual({ name: to.name, why: "there" });
  });

  test("gets off too early, and is led on from there", () => {
    const { transit, world, pass, obey, to, ride } = onBoard();
    let off = false;
    for (let t = 0; t < 900 && !off; t++) {
      pass(1);
      const get = world.choices().find((c) => c.label === "Get off");
      if (transit.step.do === "ride" && transit.step.stops < ride.stops && get) {
        get.act();
        off = true;
      }
    }
    expect(off).toBe(true);
    for (let k = 0; k < 4; k++) pass(1);
    expect(["walk", "wait", "last"]).toContain(transit.step.do);
    obey();
    expect(transit.news).toEqual({ name: to.name, why: "there" });
  });
});

test("a friend who goes to another part of the city gets them another trip, and one who leaves ends it", () => {
  const { transit, world, pass } = start();
  const [one, two] = [...districts].sort((a, b) => far(b, begin) - far(a, begin)) as [
    (typeof districts)[0],
    (typeof districts)[0],
  ];
  const bo: Friend = { id: "b", name: "Bo", x: one.x, y: one.y, h: 0, shop: 0, state: "walk" };
  world.friends = [bo];
  transit.go({ name: "Bo", friend: "b", x: one.x, y: one.y });
  pass(1);
  const end = () => transit.journey?.legs[transit.journey.legs.length - 1]?.to;
  expect(far(end() as { x: number; y: number }, one)).toBeLessThan(5);
  // A few streets further is still that part of the city.
  bo.x += 90;
  for (let k = 0; k < 4; k++) pass(3);
  expect(far(end() as { x: number; y: number }, one)).toBeLessThan(100);
  Object.assign(bo, { x: two.x, y: two.y });
  for (let k = 0; k < 4; k++) pass(3);
  expect(far(end() as { x: number; y: number }, two)).toBeLessThan(5);
  world.friends = [];
  pass(1);
  expect(transit.goal).toBe(null);
  expect(transit.news).toEqual({ name: "Bo", why: "gone" });
});
