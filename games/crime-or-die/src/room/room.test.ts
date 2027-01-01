/** Several players in one city: what one of them does is true for the others. */
import { describe, expect, test, vi } from "vitest";
import { DrawnRides } from "../draw/rides";
import { collide, hang, speedOf } from "../drive/car";
import { TRAMCAR, vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { hashText } from "../map/num";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { FULL } from "../people/health";
import { PLAIN, testSpot } from "../play/testspot";
import type { Loose } from "../play/world";
import { Body } from "../traffic/body";
import { Rides } from "../traffic/rides";
import type { SavedCar } from "./saved";
import { type Page, TestRoom } from "./testroom";
import { packSeats, parseControls, readNear } from "./wire";

vi.setConfig({ testTimeout: 60_000 });

const settings = { ...defaults(), ...PLAIN, "time-of-day": 14, "day-length": 0, weather: "clear" };
const city: City = makeCity(settings);
const HERE = testSpot(city);

/** Everybody on the road where the other tests begin, a few metres apart. `quiet`: no cars but the buses. */
function open(players: number, late = 0.05, quiet = false): TestRoom {
  const own = quiet ? { ...settings, traffic: 0 } : settings;
  const room = new TestRoom(city, own, players, late);
  room.pages.forEach(({ id }, i) => {
    const v = room.live.guests.get(id);
    if (v) Object.assign(v.hero, { x: HERE.x + i * 3, y: HERE.y - 7 });
  });
  room.run(1);
  return room;
}
/** Puts a car in the city, for everybody. */
function put(room: TestRoom, name: string, x: number, y: number, dir = 0): Loose {
  const car = room.live.town.free(vehicleOf(name), [200, 60, 60], 0.4, x, y, dir);
  car.driven = false;
  return car;
}
/** The same car on somebody's page. */
function there(page: Page, car: Loose): Loose {
  const near = page.me.loose.find((c) => Math.hypot(c.x - car.x, c.y - car.y) < 6);
  if (!near) throw new Error(`${page.id} sees no car at ${car.x}, ${car.y}`);
  return near;
}
/** Puts somebody beside a car. False when something else is in the way there, such as a bus that waits. */
function beside(room: TestRoom, page: Page, car: Loose): boolean {
  for (let k = 0; k < 40; k++) {
    const side = k % 2 ? 1 : -1;
    const off = side * (car.wide / 2 + 0.6);
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const spot = { x: car.x - s * off, y: car.y + c * off, h: 0, z: 0, down: 0, v: 0 };
    Object.assign(page.me.hero, spot);
    room.run(0.2);
    if (page.me.within()?.label === car.vehicle.label) return true;
    room.run(0.5);
  }
  return false;
}
function steal(room: TestRoom, page: Page, car: Loose): Loose {
  expect(beside(room, page, car), "beside the car").toBe(true);
  expect(page.me.use()).toBe(true);
  return page.me.hero.car as Loose;
}
const at = (o: { x: number; y: number }, p: { x: number; y: number }) =>
  Math.hypot(o.x - p.x, o.y - p.y);

describe("a room", () => {
  test("everybody sees where the others walk", () => {
    const room = open(3);
    const [a, b] = room.pages as [Page, Page, Page];
    b.wish = { toward: 0, push: 0.6 };
    room.run(2);
    b.wish = {};
    room.run(0.6);
    expect(b.me.hero.x - HERE.x).toBeGreaterThan(6);
    const seen = a.others[1];
    expect(seen && at(seen, b.me.hero)).toBeLessThan(0.3);
    const known = room.live.guests.get("p1");
    expect(known && at(known.hero, b.me.hero)).toBeLessThan(0.3);
  });

  test("the traffic and the people are the same for everybody who stands close", () => {
    const room = open(2);
    const [a, b] = room.pages as [Page, Page];
    room.run(4);
    const [ours, theirs] = [a.flow.bodies, b.flow.bodies];
    expect(ours.length).toBeGreaterThan(3);
    const same = ours.filter((o) => theirs.some((t) => t.id === o.id && t.vehicle === o.vehicle));
    expect(same.length / ours.length).toBeGreaterThan(0.7);
    const folk = a.flow.people.walkers;
    expect(folk.length).toBeGreaterThan(5);
    for (const w of folk) {
      const other = b.flow.people.walkers.find((o) => o.id === w.id);
      if (other) expect(other.look.kind.name).toBe(w.look.kind.name);
    }
  });

  test("cars move evenly on a page, and stay close to the real ones", () => {
    const room = open(2);
    const [, b] = room.pages as [Page, Page];
    room.run(2);
    const last = new Map<number, { x: number; y: number; v: number }>();
    let [jumps, steps, worst] = [0, 0, 0];
    room.run(8, () => {
      for (const o of b.flow.bodies) {
        const was = last.get(o.id);
        if (was) {
          steps++;
          const moved = at(o, was);
          // Never further than half as much again as its speed allows, and a bit.
          if (moved > (Math.max(o.v, was.v) * 1.5) / 60 + 0.12) jumps++;
          worst = Math.max(worst, moved);
        }
        last.set(o.id, { x: o.x, y: o.y, v: o.v });
      }
    });
    expect(steps).toBeGreaterThan(1500);
    expect(jumps / steps).toBeLessThan(0.01);
    expect(worst).toBeLessThan(2);
  });

  test("you steal a car, drive off, and the others see it go", () => {
    const room = open(2, 0.05, true);
    const [a, b] = room.pages as [Page, Page];
    const car = put(room, "merrow", HERE.x + 3, HERE.y - 1);
    room.run(0.6);
    steal(room, b, car);
    b.wish = { gas: 1 };
    room.run(3);
    expect(speedOf(b.me.hero.car as Loose)).toBeGreaterThan(5);
    expect(room.live.guests.get("p1")?.hero.car?.id).toBe(car.id);
    // On the owner's device it is where the driver has it, a moment later.
    expect(at(car, b.me.hero)).toBeLessThan(3);
    expect(at(there(a, car), car)).toBeLessThan(6);
    expect(a.others[1]?.state).toBe("drive");
    b.wish = { brake: 1 };
    room.run(1.2);
    b.wish = {};
    Object.assign(b.me.hero.car as Loose, { vx: 0, vy: 0 });
    expect(b.me.use()).toBe(true);
    room.run(1.5);
    expect(room.live.guests.get("p1")?.hero.car).toBeNull();
    expect(at(there(b, car), car)).toBeLessThan(0.5);
    expect(at(there(a, car), car)).toBeLessThan(0.5);
  });

  test("a car you hit flies off at once, and ends up in one place for everybody", () => {
    const room = open(2, 0.08, true);
    const [a, b] = room.pages as [Page, Page];
    const own = put(room, "merrow", HERE.x + 2, HERE.y);
    const other = put(room, "tamsin", HERE.x + 16, HERE.y);
    room.run(0.6);
    const mine = steal(room, b, own);
    room.run(0.3);
    // A bus can have pushed them a bit while they stood there.
    const start = { x: other.x, y: other.y };
    Object.assign(mine, { x: other.x - 12, y: other.y, vx: 15, vy: 0, dir: 0 });
    b.wish = { gas: 1 };
    const seen = there(b, other);
    let [first, heard] = [0, 0];
    room.run(1.4, () => {
      if (first === 0 && at(seen, start) > 0.05) first = room.local;
      if (heard === 0 && at(other, start) > 0.05) heard = room.local;
    });
    expect(first, "it moves").toBeGreaterThan(0);
    // On the page of who hit it, before the owner's device even knows.
    expect(first).toBeLessThan(heard);
    b.wish = { brake: 1 };
    room.run(2.5);
    b.wish = {};
    room.run(2);
    expect(at(other, start)).toBeGreaterThan(2);
    expect(at(there(b, other), other)).toBeLessThan(0.5);
    expect(at(there(a, other), other)).toBeLessThan(0.5);
    expect(other.damage).toBeGreaterThan(3);
    expect(room.live.guests.get("p1")?.money).toBeGreaterThan(250);
    expect(b.me.score).toBe(room.live.guests.get("p1")?.money);
  });

  test("a car you hit head-on never comes back through you", () => {
    // The town is ahead of the page: there the other one is metres further on when the news gets in.
    for (const n of [0, 1]) {
      const room = open(2, 0.08, true);
      const page = room.pages[n] as Page;
      const own = put(room, "merrow", HERE.x + 2, HERE.y);
      const other = put(room, "patrol", HERE.x + 45, HERE.y, Math.PI);
      room.run(0.6);
      const mine = steal(room, page, own);
      room.run(0.3);
      page.me.vitals.protect();
      Object.assign(other, { x: HERE.x + 45, y: HERE.y, dir: Math.PI, vx: -20, vy: 0, idle: 0 });
      room.run(0.4);
      const theirs = there(page, other);
      Object.assign(mine, { x: theirs.x - 9, y: theirs.y - 0.5, dir: 0, vx: 20, vy: 0, spin: 0 });
      page.wish = { gas: 1 };
      let [touched, deepest, apart] = [Number.POSITIVE_INFINITY, 0, 0];
      const step = page.me.step.bind(page.me);
      // Before the game pushes the two apart again: that is where the messages put it.
      page.me.step = (wish) => {
        const [p, q] = [
          { ...mine, mass: 1 },
          { ...theirs, mass: 0 },
        ];
        collide(p, q);
        const deep = at(p, mine);
        // Until then it comes at them.
        if (theirs.vx > -8 && touched === Number.POSITIVE_INFINITY) touched = room.local;
        if (room.local > touched + 0.1) deepest = Math.max(deepest, deep);
        step(wish);
      };
      room.run(1.2);
      apart = at(theirs, other);
      expect(touched, `p${n}: they hit`).toBeLessThan(room.local);
      expect(deepest, `p${n}: in each other`).toBeLessThan(0.3);
      expect(apart, `p${n}: from the one in the town`).toBeLessThan(3);
    }
  });

  test("a car out of the traffic that you hit is there once, on every page and at every moment", () => {
    const room = open(2, 0.08);
    const [a, b] = room.pages as [Page, Page];
    room.run(3);
    const own = put(room, "merrow", HERE.x + 2, HERE.y);
    room.run(0.6);
    const mine = steal(room, b, own);
    const double: string[] = [];
    let hits = 0;
    const count = () => {
      for (const p of [a, b]) {
        // What drives and what came loose from it, by the name it has in the town.
        const names = [
          ...p.flow.bodies.map((o) => hashText(`b:${o.id}`)),
          ...p.me.loose.map((c) => p.mirror.wasOf(c)).filter((n) => n !== 0),
        ];
        const more = names.length - new Set(names).size;
        if (more > 0) double.push(`${more} on the page of ${p.id}`);
      }
    };
    for (let k = 0; k < 14; k++) {
      // Right into the back of the closest one.
      const { x, y } = mine;
      const far = (o: { x: number; y: number }) => at(o, { x, y });
      const next = b.flow.bodies
        .filter((o) => o.vehicle && !o.service && !o.trailer && o.vehicle.family !== "bike")
        .sort((p, q) => far(p) - far(q))[0];
      if (!next) {
        room.run(0.5, count);
        continue;
      }
      hits++;
      const dir = Math.atan2(next.dy, next.dx);
      const v = next.v + 8;
      Object.assign(mine, { x: next.x - next.dx * 5.5, y: next.y - next.dy * 5.5, dir, spin: 0 });
      Object.assign(mine, { vx: next.dx * v, vy: next.dy * v, damage: 0 });
      b.wish = { gas: 1 };
      room.run(0.9, count);
    }
    expect(hits).toBeGreaterThan(8);
    expect([...new Set(double)]).toEqual([]);
  });

  test("two who want the same car: one gets it, and the other stands beside it", () => {
    const room = open(3, 0.05, true);
    const [, b, c] = room.pages as [Page, Page, Page];
    const car = put(room, "merrow", HERE.x + 4, HERE.y);
    room.run(0.6);
    expect(beside(room, b, car)).toBe(true);
    const { x, y } = b.me.hero;
    Object.assign(c.me.hero, { x, y });
    room.run(0.1);
    expect(b.me.use()).toBe(true);
    expect(c.me.use()).toBe(true);
    room.run(1);
    const inside = [b, c].filter((p) => p.me.hero.car !== null);
    expect(inside.length).toBe(1);
    expect(room.live.guests.get((inside[0] as Page).id)?.hero.car?.id).toBe(car.id);
  });

  test("an explosion throws everybody who stands close, and the car is a wreck for all", () => {
    const room = open(2);
    const car = put(room, "merrow", HERE.x + 5, HERE.y - 7);
    room.run(0.6);
    Object.assign(car, { damage: 100, fuse: 0.5 });
    const highest = room.pages.map(() => 0);
    room.run(2.5, () => {
      room.pages.forEach((p, i) => {
        highest[i] = Math.max(highest[i] as number, p.me.hero.z);
      });
    });
    for (const z of highest) expect(z).toBeGreaterThan(0.3);
    for (const p of room.pages) {
      expect(there(p, car).damage).toBe(100);
      expect(p.me.mess.bits.length + p.me.effects.length).toBeGreaterThan(0);
    }
  });

  test("small things you drive through are gone for the others too", () => {
    const room = open(2);
    const [a, b] = room.pages as [Page, Page];
    const lamp = b.me.near.kerbs.find((k) => k.what === "loose" && Math.abs(k.h) < 0.1);
    if (!lamp) throw new Error("Nothing on the pavement here");
    const own = put(room, "merrow", HERE.x + 4, HERE.y);
    room.run(0.5);
    const mine = steal(room, b, own);
    Object.assign(mine, { x: lamp.x - 4, y: lamp.y, dir: 0, vx: 12, vy: 0 });
    room.run(1);
    expect(b.me.taken.has(lamp.key)).toBe(true);
    expect(a.me.taken.has(lamp.key)).toBe(true);
    expect(room.live.log.some(([name]) => name === lamp.key)).toBe(true);
  });

  test("what one player hears fits on the wire, also with much around them", () => {
    const busy = { ...settings, traffic: 60, walkers: 150 };
    const room = new TestRoom(city, busy, 2);
    room.run(4);
    const bytes = room.pages.flatMap((p) => p.bytes);
    expect(Math.max(...bytes)).toBeLessThan(2900);
    expect(room.pages[0]?.flow.people.walkers.length).toBeGreaterThan(30);
  });

  test("a petrol truck in the middle of all that explodes: still nothing too big for the wire", () => {
    const busy = { ...settings, traffic: 60, walkers: 150 };
    const room = new TestRoom(city, busy, 2);
    room.run(1);
    for (const p of room.pages) p.bytes.length = 0;
    const [hero] = room.pages.map((p) => p.me.hero);
    const truck = put(room, "slosher", (hero?.x ?? 0) + 12, hero?.y ?? 0);
    Object.assign(truck, { damage: 100, fuse: 0.1 });
    let most = 0;
    room.run(6, () => {
      most = Math.max(most, room.live.town.loose.length);
    });
    expect(most).toBeGreaterThan(8);
    expect(Math.max(...room.pages.flatMap((p) => p.bytes))).toBeLessThan(2900);
  });

  test("somebody rams a tram until it burns, and everybody sees its cars explode", () => {
    // Where a tram is at the start.
    const spot = Rides.of(city)
      .street()
      .filter((s) => s.kind === "tram")
      .flatMap((s) =>
        Array.from({ length: s.count }, (_, number) => {
          const place = s.place(number, 100);
          return (place && s.legs[place.leg]?.spot(place.at)) ?? null;
        }),
      )
      .find((p) => p !== null);
    if (!spot) throw new Error("No tram");
    const [x, y] = spot as [number, number];
    const room = new TestRoom(city, { ...settings, traffic: 0 }, 2);
    const [a, b] = room.pages as [Page, Page];
    for (const { id } of room.pages) {
      const v = room.live.guests.get(id);
      if (v) Object.assign(v.hero, { x: x + 12, y: y + 12 });
    }
    room.run(1);
    const tram = room.live.flow.bodies.find((o) => o.kind === "tram");
    if (!tram?.service) throw new Error("No tram here");
    const bus = put(room, "citybus", x + 25, y + 25);
    const mine = steal(room, a, bus);
    const { town } = room.live;
    const cars = () => town.loose.filter((c) => c.vehicle.name === TRAMCAR);
    let hits = 0;
    while (cars().length === 0 && hits < 12) {
      hits++;
      const seen = a.flow.bodies.find((o) => o.kind === "tram");
      if (!seen) throw new Error("The page does not see the tram");
      const [nx, ny] = [-seen.dy, seen.dx];
      const at = { x: seen.x + nx * 9, y: seen.y + ny * 9, dir: Math.atan2(-ny, -nx), spin: 0 };
      Object.assign(mine, { ...at, vx: -nx * 20, vy: -ny * 20, damage: 0, fuse: Infinity });
      room.run(0.4);
    }
    expect(hits).toBeGreaterThan(1);
    expect(cars().length).toBe(3);
    const { service, number } = tram;
    room.run(0.3);
    for (const p of [a, b]) {
      expect(p.me.loose.filter((c) => c.vehicle.name === TRAMCAR).length, p.id).toBe(3);
      const drives = p.flow.bodies.some((o) => o.kind === "tram" && o.number === number);
      expect(drives, p.id).toBe(false);
      expect(p.flow.missing(service.id, number), p.id).toBe(true);
    }
    const money = (id: string) => room.live.guests.get(id)?.money ?? 0;
    const [before, theirs] = [money("p0"), money("p1")];
    const blasts = new Set<object>();
    room.run(7, () => {
      // They stay on their feet: whoever lies there earns nothing any more (row 330).
      a.me.vitals.protect();
      a.me.vitals.heal(FULL);
      for (const e of b.me.effects) if (e.kind === "blast") blasts.add(e);
    });
    expect(a.me.vitals.condition).toBe("up");
    expect(blasts.size).toBeGreaterThanOrEqual(3);
    // Who rammed it gets the money, not who stood by.
    expect(money("p0") - before).toBeGreaterThanOrEqual(3 * 600);
    expect(money("p1")).toBe(theirs);
  });

  test("a tram is told before the cars, and is never drawn by its timetable where somebody looks", () => {
    const line = Rides.of(city)
      .street()
      .find((s) => s.kind === "tram");
    const spot = line?.legs[0]?.spot(60);
    if (!spot) throw new Error("No tram");
    const [x, y] = spot as [number, number];
    const room = new TestRoom(city, { ...settings, traffic: 0 }, 1);
    const [a] = room.pages as [Page];
    const own = room.live.guests.get("p0");
    if (!own) throw new Error("Nobody plays");
    Object.assign(own.hero, { x, y });
    // Until one of them comes by, close enough to be on their screen.
    const here = () =>
      room.live.flow.bodies.find(
        (b) => b.kind === "tram" && Math.abs(b.x - x) < 50 && Math.abs(b.y - y) < 35,
      );
    for (let t = 0; t < 240 && !here(); t++) room.run(1);
    const tram = here();
    if (!tram) throw new Error("No tram came by");

    // More cars round them than fit in a message, all of them closer than the tram.
    const { flow } = room.live;
    const before = flow.bodies;
    const crowd = Array.from({ length: 130 }, (_, k) => {
      const car = new Body(9000 + k, "car", 4.4, 1.8, 0.5);
      return Object.assign(car, { vehicle: vehicleOf("merrow"), x: own.hero.x + k * 0.01, y });
    });
    flow.bodies = [...crowd, tram];
    const told = readNear(room.live.message("p0") as string).bodies;
    flow.bodies = before;
    expect(told.length).toBeLessThan(100);
    expect(told.filter((b) => b.line).length).toBe(1);

    room.run(0.5);
    const rides = new DrawnRides();
    for (const { transit } of city.islands) rides.add(transit, city.terrain, city.bridges);
    rides.live = a.flow;
    const { x: hx, y: hy } = a.me.hero;
    const view = { x0: hx - 60, y0: hy - 40, x1: hx + 60, y1: hy + 40 };
    const drawn = () => rides.at(a.me.time, view, (floor) => floor === 0).length;
    expect(a.flow.riders.size).toBeGreaterThan(0);
    // This page hears nothing of them, so they are not here, whatever the timetable says.
    a.flow.riders.clear();
    a.flow.view = [{ x0: hx - 120, y0: hy - 120, x1: hx + 120, y1: hy + 120 }];
    expect(drawn()).toBe(0);
    // Further away than anybody looks there is only the timetable.
    a.flow.view = [];
    expect(drawn()).toBeGreaterThan(0);
  });

  test("in a crowd everybody gets drawn, not only who was there first", () => {
    const busy = { ...settings, traffic: 60, walkers: 150 };
    const room = new TestRoom(city, busy, 1, 0);
    const [a] = room.pages as [Page];
    room.run(6);
    const told = readNear(room.live.message("p0") as string);
    const [walkers, bodies] = [a.flow.people.walkers, a.flow.bodies];
    const missing = [
      ...told.walkers.filter((w) => !walkers.some((o) => o.id === w.id)),
      ...told.bodies.filter((b) => !bodies.some((o) => o.id === b.id)),
    ];
    // Somebody who came into view just now can be on the way.
    const all = told.walkers.length + told.bodies.length;
    expect(all).toBeGreaterThan(50);
    expect(missing.length / all).toBeLessThan(0.05);
  });

  test("a car you drive that somebody else puts out stays saved", () => {
    const room = open(2, 0.08, true);
    const [, b] = room.pages as [Page, Page];
    const car = put(room, "merrow", HERE.x + 3, HERE.y - 1);
    room.run(0.6);
    const mine = steal(room, b, car);
    room.run(0.3);
    Object.assign(mine, { damage: 90 });
    room.run(0.5);
    expect(car.damage).toBeCloseTo(90, 0);
    room.live.town.mend(car);
    room.run(0.6);
    expect(car.damage).toBeLessThan(1);
    expect(mine.damage).toBeLessThan(1);
  });
});

describe("when a connection breaks", () => {
  test("what you did just before it still counts, once", () => {
    const room = open(2, 0.05, true);
    const [, b] = room.pages as [Page, Page];
    room.lose(b, 1, () => b.mirror.pay(40));
    room.run(1);
    expect(room.live.guests.get("p1")?.money).toBe(210);
    expect(b.me.score).toBe(210);
  });

  test("you still sit in the same car, and it is there only once", () => {
    const room = open(2, 0.05, true);
    const [, b] = room.pages as [Page, Page];
    const car = put(room, "merrow", HERE.x + 3, HERE.y - 1);
    room.run(0.6);
    const mine = steal(room, b, car);
    room.run(0.5);
    room.lose(b, 1);
    room.run(1);
    expect(b.me.hero.car).toBe(mine);
    expect(room.live.guests.get("p1")?.hero.car).toBe(car);
    const same = b.me.loose.filter((c) => at(c, mine) < 4);
    expect(same.length).toBe(1);
    // And they can still get out of it.
    expect(b.me.use()).toBe(true);
    room.run(0.8);
    expect(room.live.guests.get("p1")?.hero.car).toBeNull();
    expect(b.me.hero.car).toBeNull();
  });

  test("the owner's page reloads: the save is true for everybody", () => {
    const room = open(2, 0.05, true);
    const b = room.pages[1] as Page;
    const [before, after] = b.me.near.kerbs.filter((k) => k.what === "loose");
    if (!before || !after) throw new Error("Nothing on the pavement here");
    room.live.town.stands.take(before.key, before.x, before.y);
    room.run(0.6);
    const saved = room.save();
    const car = put(room, "merrow", HERE.x + 3, HERE.y - 1);
    room.run(0.6);
    steal(room, b, car);
    room.live.town.stands.take(after.key, after.x, after.y);
    room.run(2);
    for (const p of room.pages) expect(p.me.taken.has(after.key)).toBe(true);

    room.reload(saved);
    // The first car of the new city has the number that theirs had.
    const other = put(room, "tamsin", HERE.x + 14, HERE.y - 1);
    expect(other.id).toBe(car.id);
    room.run(1.5);
    for (const p of room.pages) {
      expect(p.me.taken.has(before.key)).toBe(true);
      expect(p.me.taken.has(after.key)).toBe(false);
      expect(p.me.near.kerbs.some((k) => k.key === after.key)).toBe(true);
    }
    // Their car was not in the save, so they stand on the street, and can take another one.
    expect(b.me.hero.car).toBeNull();
    expect(there(b, other).vehicle.name).toBe("tamsin");
    // The clock went back, and still everybody can move.
    const { x } = b.me.hero;
    b.wish = { toward: 0, push: 0.6 };
    room.run(1);
    b.wish = {};
    expect(b.me.hero.x - x).toBeGreaterThan(2);
    steal(room, b, other);
    room.run(0.5);
    expect(room.live.guests.get("p1")?.hero.car).toBe(other);
  });

  test("the owner's page reloads: everybody who drove a car still drives it", () => {
    const room = open(3, 0.05, true);
    const [first, b] = room.pages as [Page, Page];
    // The numbers of the reports go up before the save, so they do not fit the new city.
    for (let k = 0; k < 5; k++) b.mirror.pay(1);
    const cars = [first, b].map((p, i) => {
      const car = put(room, "merrow", HERE.x + 3 + i * 9, HERE.y - 1);
      room.run(0.6);
      steal(room, p, car);
      return car;
    });
    room.run(0.5);
    const saved = room.save();
    const mine = b.me.hero.car as Loose;
    b.wish = { gas: 1 };
    room.run(1.5);
    b.wish = {};
    const { x } = mine;
    room.reload(saved);
    room.run(1);
    // What rolls is a bit further on their own page. Standing still there is no difference.
    Object.assign(mine, { vx: 0, vy: 0 });
    room.run(0.5);
    const a = room.pages[0] as Page;
    expect(a).not.toBe(first);
    [a, b].forEach((p, i) => {
      const own = room.live.guests.get(p.id)?.hero.car;
      expect(own?.id, `${p.id} drives`).toBe(cars[i]?.id);
      expect(p.me.hero.car, `${p.id} sits in it`).not.toBeNull();
      expect(at(p.me.hero.car as Loose, own as Loose)).toBeLessThan(0.5);
    });
    // The guest never stopped: the town took over where they are now.
    expect(b.me.hero.car).toBe(mine);
    expect(mine.x).toBeGreaterThan(x - 0.5);
    // Nothing is there twice. A bus can have run into one of them.
    const same = (c: Loose) => c.vehicle.name === "merrow";
    for (const list of [room.live.town.loose, a.me.loose, b.me.loose]) {
      expect(list.filter(same).length).toBe(2);
    }
    // And they can still drive off and get out.
    a.wish = { gas: 1 };
    room.run(1);
    a.wish = { brake: 1 };
    room.run(1);
    a.wish = {};
    Object.assign(a.me.hero.car as Loose, { vx: 0, vy: 0 });
    expect(a.me.use()).toBe(true);
    room.run(0.8);
    expect(room.live.guests.get("p0")?.hero.car).toBeNull();
    expect(a.me.hero.car).toBeNull();
  });

  test("the owner's page reloads: who changed cars after the save stands on the street", () => {
    const room = open(2, 0.05, true);
    const b = room.pages[1] as Page;
    const old = put(room, "merrow", HERE.x + 3, HERE.y - 1);
    room.run(0.6);
    steal(room, b, old);
    room.run(0.5);
    const saved = room.save();
    expect(b.me.use()).toBe(true);
    room.run(0.5);
    const next = put(room, "tamsin", HERE.x + 14, HERE.y - 1);
    room.run(0.6);
    steal(room, b, next);
    room.run(0.5);
    room.reload(saved);
    room.run(1.5);
    // The town thought they still sat in the old one. Their own page knows better.
    expect(b.me.hero.car).toBeNull();
    expect(room.live.guests.get("p1")?.hero.car).toBeNull();
    const again = room.live.town.loose.find((c) => c.id === old.id) as Loose;
    expect(at(there(b, again), again)).toBeLessThan(0.5);
    steal(room, b, again);
    room.run(0.5);
    expect(room.live.guests.get("p1")?.hero.car).toBe(again);
  });

  test("the owner's page reloads: old news that comes in late does not swallow what is new", () => {
    const room = open(2, 0.05, true);
    const b = room.pages[1] as Page;
    for (let k = 0; k < 30; k++) b.mirror.pay(1);
    room.run(0.6);
    const car = put(room, "merrow", HERE.x + 3, HERE.y - 1);
    room.run(0.6);
    const saved = room.save();
    // On its way when the owner's page goes.
    b.mirror.pay(1);
    const late = parseControls(JSON.parse(JSON.stringify(b.controls())));
    room.reload(saved);
    // The new town says that it knows of nothing yet, and only then the old news comes in.
    const first = room.live.message("p1") as string;
    room.live.step([{ id: "p1", controls: late }]);
    b.hears(room.live.time, room.local, first, packSeats([]), []);
    const { money } = room.live.guests.get("p1") as { money: number };
    b.mirror.pay(50);
    room.run(0.6);
    expect(room.live.guests.get("p1")?.money).toBe(money - 50);
    const again = room.live.town.loose.find((c) => c.id === car.id) as Loose;
    steal(room, b, again);
    room.run(0.6);
    expect(room.live.guests.get("p1")?.hero.car).toBe(again);
    expect(b.me.hero.car).not.toBeNull();
  });

  test("the owner's page reloads: a stolen bus does not drive in the timetable as well", () => {
    const room = open(1, 0, true);
    const { flow, town } = room.live;
    const bus = flow.bodies.find((o) => o.service && o.vehicle);
    if (!bus?.service) throw new Error("No bus here");
    const [service, number] = [bus.service.id, bus.number];
    town.outOfTraffic(bus);
    room.run(0.5);
    expect(flow.missing(service, number)).toBe(true);
    room.reload(room.save());
    room.run(1);
    expect(room.live.flow.missing(service, number)).toBe(true);
    const twins = room.live.flow.bodies.filter(
      (o) => o.service?.id === service && o.number === number,
    );
    expect(twins).toEqual([]);
  });

  test("loose cars, wrecks and trailers come back from a save as they were", () => {
    const room = open(1, 0, true);
    const { town } = room.live;
    const parked = room.live.guests.get("p0")?.near.kerbs.find((k) => k.what === "car");
    const taken = parked && town.unpark(parked);
    const dented = put(room, "tamsin", HERE.x + 14, HERE.y - 7, 0.4);
    Object.assign(dented, { damage: 42, mends: 3 });
    const wreck = put(room, "merrow", HERE.x + 22, HERE.y - 7);
    Object.assign(wreck, { damage: 100, fuse: -2 });
    const lorry = put(room, "goliard", HERE.x + 40, HERE.y);
    hang(lorry, "tank", 0.2);
    const other = put(room, "goliard", HERE.x + 70, HERE.y);
    hang(other, "box", 0);
    expect(town.uncouple(other)).toBe(true);
    const saved = room.save();
    room.reload(saved);
    const { loose, trailers, systems, stands } = room.live.town;
    const like = ({ id, vehicle, colour, dice, damage, mends }: Loose) => ({
      ...{ id, colour, dice, damage, mends },
      name: vehicle.name,
    });
    for (const car of [taken, dented, wreck, lorry, other]) {
      if (!car) continue;
      const again = loose.find((c) => c.id === car.id) as Loose;
      expect(like(again)).toEqual(like(car));
      expect(at(again, car)).toBeLessThan(0.02);
      expect(again.dir).toBeCloseTo(car.dir, 1);
      expect(again.trailer?.kind).toBe(car.trailer?.kind);
    }
    if (taken) expect(stands.taken.has(taken.from)).toBe(true);
    expect(trailers.map((t) => t.kind)).toEqual(["box"]);
    // It still burns.
    expect(systems.fire.all.some((f) => f.car?.id === wreck.id)).toBe(true);
    // A new one never gets the number of one that is known somewhere.
    const ids = [...loose, ...trailers].map((c) => c.id);
    expect(ids).not.toContain(put(room, "merrow", HERE.x, HERE.y + 9).id);
    // Another version can have other cars. Those stay away, the rest comes.
    const [one, ...rest] = saved.cars;
    room.reload({ ...saved, cars: [{ ...(one as SavedCar), name: "hovercraft" }, ...rest] });
    expect(room.live.town.loose.length).toBe(rest.length);
  });
});
