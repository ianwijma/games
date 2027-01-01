/** The people in a station: they walk, take the train and get off it, and you can fight there (feedback 199 and 200). */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City, System } from "../map/types";
import { isHall } from "../shops/company";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import type { Commuter, Concourse } from "./concourse";
import type { Wish } from "./wish";
import { World } from "./world";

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
  Object.assign(flow, { cars: 0, walkers: 0, hour: 17 });
  const world = new World(flow, hub.x, hub.y, parkedIn, undefined, rides);
  world.time = 100;
  const run = (seconds: number, wish: Partial<Wish> = {}, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      world.time += STEP;
      world.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  /** On a platform of a station, with everybody who is there. */
  const enter = (system: System, which = 0): Concourse => {
    const { travels, hero } = world;
    const found = city.islands.flatMap(({ transit: t }, island) =>
      t.stations.filter((s) => t.lines[s.line]?.system === system).map((s) => ({ island, s })),
    )[which];
    if (!travels || !found) throw new Error(`No station of the ${system}`);
    const { island, s } = found;
    const walk = travels.walkOf(island, s.stop);
    const floor = s.floors.findIndex((f) => f.kind === "platform");
    const free = walk.onPlatform(s, floor, s.x, s.y);
    Object.assign(hero, { x: free.x, y: free.y, car: null });
    travels.now = { kind: "station", island, stop: s.stop, walk, at: free.at };
    run(2);
    const { hall } = world;
    if (!hall?.ready) throw new Error("Nobody there");
    return hall;
  };
  return { world, hero: world.hero, run, enter };
}
const here = (hall: Concourse) => hall.people.filter((p) => p.job !== "gone");
/** Puts whoever plays right before somebody there. Which way that somebody is. */
function face(world: World, p: Commuter, far = 1) {
  const { hero, travels } = world;
  const now = travels?.now;
  if (now?.kind !== "station") throw new Error("not in a station");
  for (let k = 0; k < 24; k++) {
    const way = (k / 24) * Math.PI * 2;
    const [x, y] = [p.a + Math.cos(way) * far, p.b + Math.sin(way) * far];
    const at = now.walk.fits(x, y, p.at);
    if (!travels || !at || at.on.kind !== p.at.on.kind) continue;
    Object.assign(hero, { x, y, dx: -Math.cos(way), dy: -Math.sin(way) });
    travels.now = { ...now, at };
    return way + Math.PI;
  }
  throw new Error("no room");
}

describe.each(["metro", "express"] as const)("in a station of the %s", (system) => {
  test("people come in, wait, take a train and leave, and never walk through anything", () => {
    const { world, run, enter } = start();
    const hall = enter(system);
    expect(isHall(world.shop)).toBe(true);
    expect(hall.people.length).toBeGreaterThan(10);
    const jobs = new Map<string, number>();
    const walked = new Set<Commuter>();
    const was = new Map(hall.people.map((p) => [p, { job: p.job, a: p.a, b: p.b }]));
    run(150, {}, () => {
      for (const p of hall.people) {
        const old = was.get(p);
        if (!old) continue;
        if (old.job !== p.job) {
          const key = `${old.job}>${p.job}`;
          jobs.set(key, (jobs.get(key) ?? 0) + 1);
        }
        if (p.job !== "gone" && old.job !== "gone") {
          const far = Math.hypot(p.a - old.a, p.b - old.b);
          expect(far, "no jumps").toBeLessThan(0.2);
          if (far > 0.01) walked.add(p);
        }
        was.set(p, { job: p.job, a: p.a, b: p.b });
      }
    });
    expect(walked.size).toBeGreaterThan(8);
    // By the stairs, into a train, and out of one.
    expect(jobs.get("gone>comes") ?? 0).toBeGreaterThan(0);
    expect(jobs.get("comes>waits") ?? 0).toBeGreaterThan(0);
    expect(jobs.get("boards>gone") ?? 0).toBeGreaterThan(0);
    expect(jobs.get("leaves>gone") ?? 0).toBeGreaterThan(0);
    for (const p of here(hall)) {
      expect(["rails", "street"]).not.toContain(p.at.on.kind);
      expect(hall.walk.things(p.a, p.b, p.at.z, -0.05)).toEqual([]);
    }
  });

  test("a punch floors them for a moment, and a bullet for good", () => {
    const { world, hero, run, enter } = start();
    const hall = enter(system);
    const { fight } = world;
    const [p, q] = here(hall).filter((o) => o.job === "waits") as [Commuter, Commuter];
    for (let k = 0; k < 20 && p.down <= 0; k++) {
      const aim = face(world, p);
      run(0.4, { fire: true, aim, exact: true, far: 2 });
    }
    expect(p.down).toBeGreaterThan(0);
    expect(p.hurt).toBe(false);
    run(6);
    expect(p.down).toBe(0);
    // And with a gun.
    fight.give("pistol");
    fight.take(2);
    for (let k = 0; k < 20 && q.down <= 0; k++) {
      const aim = face(world, q, 1.6);
      run(0.35, { fire: true, aim, exact: true, far: 2 });
    }
    expect(q.hurt).toBe(true);
    run(20);
    expect(q.down).toBeGreaterThan(200);
    // Blood lies on that floor, not up on the street.
    expect(world.mess.stains.length).toBeGreaterThan(0);
    const deep = hero.h;
    expect(world.mess.stains.some((s) => Math.abs(s.h - deep) < 6)).toBe(true);
  });

  test("some of those who hear a shot run out, and others keep still or only look (decision 560)", () => {
    const { world, run, enter } = start();
    const hall = enter(system);
    world.fight.give("pistol");
    world.fight.take(2);
    const before_ = here(hall).length;
    run(0.4, { fire: true, aim: 0, exact: true, far: 5 });
    const ran = here(hall).filter((p) => p.rush > 0);
    expect(ran.length).toBeGreaterThan(before_ * 0.08);
    expect(ran.length).toBeLessThan(before_ * 0.75);
    const still = here(hall).filter((p) => p.still);
    expect(still.length).toBeGreaterThan(0);
    // A moment later those go on with what they did.
    run(9);
    expect(still.every((p) => !p.still)).toBe(true);
    expect(still.every((p) => p.pose !== "cower")).toBe(true);
    // From the far end of a platform it is a hundred metres to the street.
    run(15);
    expect(ran.filter((p) => p.rush > 0).length).toBeLessThan(ran.length * 0.6);
    // Later new ones come in.
    run(80);
    expect(here(hall).length).toBeGreaterThan(before_ * 0.3);
  });
});

test("nobody shoots or hits out of a train", () => {
  const { world, run, enter } = start();
  enter("metro");
  world.fight.give("pistol");
  world.fight.take(2);
  expect(world.fight.ready).toBe(true);
  for (let t = 0; t < 400 && !world.aboard; t++) {
    const on = world.choices().find((c) => c.label.startsWith("Get on"));
    if (on) on.act();
    run(0.5);
  }
  expect(world.aboard).toBe(true);
  expect(world.fight.ready).toBe(false);
  expect(world.shop).toBe(0);
});

test("a wall of the metro stops a bullet, and it goes on over the rails", () => {
  const { world, hero, enter } = start();
  const hall = enter("metro");
  hall.people.length = 0;
  const now = world.travels?.now;
  if (now?.kind !== "station" || now.at.on.kind === "street") throw new Error("not in");
  const { station } = now.at.on;
  const along = Math.atan2(station.dy, station.dx);
  const from = { x: hero.x, y: hero.y, h: hero.h };
  const ways = [along + Math.PI / 2, along - Math.PI / 2];
  const across = ways.map((dir) => hall.trace({ ...from, dir }, 60, []));
  for (const stop of across) {
    expect(stop.hard).toBe(true);
    expect(stop.far).toBeLessThan(30);
  }
  // On one side the rails begin after a few metres.
  expect(Math.max(...across.map((s) => s.far))).toBeGreaterThan(4);
});

test("your cash falls on the platform, and you can pick it up there again", () => {
  const { world, run, enter } = start();
  enter("metro");
  world.score = 400;
  expect(world.putDown()).toBe(true);
  run(0.2);
  expect(world.score).toBe(0);
  expect(world.bagHere()).not.toBeNull();
  expect(world.pickUp()).toBe(true);
  expect(world.score).toBe(400);
});
