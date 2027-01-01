/** Several players in one city with the traffic, trams and explosions around them, and what of a crowd fits on the wire. See `room.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { DrawnRides } from "../draw/rides";
import { TRAMCAR, vehicleOf } from "../drive/vehicles";
import { hashText } from "../map/num";
import { FULL } from "../people/health";
import { Body } from "../traffic/body";
import { Rides } from "../traffic/rides";
import { type Page, TestRoom } from "./testroom";
import { at, onOneRoad, put, steal, there } from "./testtogether";
import { readNear } from "./wire";


vi.setConfig({ testTimeout: 60_000 });

const { settings, city, HERE, open } = onOneRoad();

describe("a room", () => {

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
});
