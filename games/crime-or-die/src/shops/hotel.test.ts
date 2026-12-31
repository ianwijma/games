import { describe, expect, it, vi } from "vitest";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { hotelFloors, hotelOf, hotelRoom } from "./hotel";
import { Inside } from "./inside";
import { floorOf, unitsOf } from "./units";

vi.setConfig({ testTimeout: 30_000 });
const city = makeCity(defaults());
const hotels = [...new Finder(city).everyHouse()].flatMap((h) => hotelOf(city, h) ?? []);
/** Two of every style, or the test takes too long. */
const some = [...new Set(hotels.map((h) => h.hotel?.site.style))].flatMap((style) =>
  hotels.filter((h) => h.hotel?.site.style === style).slice(0, 2),
);
const floors = some.map((h) => hotelFloors(h).map((unit) => ({ unit, room: hotelRoom(unit) })));

describe("hotels", () => {
  it("has every style, with two floors or more", () => {
    expect(new Set(hotels.map((h) => h.hotel?.site.style)).size).toBe(5);
    for (const h of hotels) expect(h.levels).toBeGreaterThan(1);
  });

  it("lets you reach the desk, the lift, every stairs and every door on foot", () => {
    // The floors higher up have the same plan as the second and the third.
    for (const { unit, room } of floors.flatMap((tower) => tower.slice(0, 3))) {
      const halls = room.halls;
      expect(halls).toBeDefined();
      if (!halls) continue;
      const inside = new Inside(unit, room);
      inside.people.length = 0;
      const [start] = halls.exits;
      const from = start ? { a: start.a, b: 1 } : (halls.lifts[0]?.out ?? { a: 0, b: 0 });
      const first = start
        ? from
        : { a: (halls.lifts[0]?.a ?? 0) as number, b: halls.lifts[0]?.b ?? 0 };
      // By hand, with the body that walks there: the grid is only for the guests.
      const seen = flood(inside, first);
      const near = (p: { a: number; b: number }) =>
        seen.some((q) => Math.hypot(p.a - q.a, p.b - q.b) < 0.75);
      const what = `${unit.title.name} ${unit.key}`;
      for (const l of halls.lifts) expect(near(l), `stairs of ${what}`).toBe(true);
      for (const l of halls.locks ?? []) expect(near(l.before), `${l.number}, ${what}`).toBe(true);
      for (const t of room.tills) expect(near(t.pay), `the desk of ${what}`).toBe(true);
      const c = halls.cabin;
      if (c)
        expect(near({ a: (c.a0 + c.a1) / 2, b: (c.b0 + c.b1) / 2 }), `lift, ${what}`).toBe(true);
    }
  });

  it("brings you out on the other floor beside the stairs you took", () => {
    for (const tower of floors) {
      for (const [level, { room }] of tower.entries()) {
        for (const l of room.halls?.lifts ?? []) {
          const back = tower[l.to]?.room.halls?.lifts.find((o) => o.to === level);
          expect(back, "stairs back").toBeDefined();
          expect(Math.abs((back?.a ?? 0) - l.out.a)).toBeLessThan(2);
        }
      }
    }
  });

  it("gives every room a number of its own, and locks most of them", () => {
    for (const tower of floors) {
      const locks = tower.flatMap((f) => f.room.halls?.locks ?? []);
      expect(new Set(locks.map((l) => l.number)).size).toBe(locks.length);
      if (locks.length > 20) {
        expect(locks.filter((l) => l.open).length).toBeLessThan(locks.length * 0.4);
      }
    }
  });

  it("leaves its way in free between the shops along the front", () => {
    let shops = 0;
    for (const h of hotels) {
      const site = h.hotel?.site;
      if (!site?.shops) continue;
      const mid = (site.x0 - 0.5) * h.house.width + site.wide / 2;
      for (const u of unitsOf(city, h.house)) {
        const { u0, u1, v1 } = floorOf(u);
        shops++;
        expect(u0 > mid + site.way - 0.1 || u1 < mid - site.way + 0.1).toBe(true);
        expect(v1).toBeLessThan((site.y0 - 0.5) * h.house.depth + site.shops + 0.1);
      }
    }
    expect(shops).toBeGreaterThan(20);
  });

  it("opens a door to who has the key", () => {
    const floor = floors[0]?.[1];
    if (!floor) throw new Error("No hotel");
    const { unit, room } = floor;
    const inside = new Inside(unit, room);
    inside.people.length = 0;
    const lock = room.halls?.locks?.find((l) => !l.open);
    if (!lock) throw new Error("No locked door");
    const { a, b, db } = lock.before;
    const into = { a, b: b + db * 0.75 };
    expect(inside.lockAt({ a, b: b + db * 0.3 }, 0, db)).toBe(lock);
    expect(Math.abs(inside.push(into, 0.3).b - into.b)).toBeGreaterThan(0.1);
    inside.opened.set(lock.number, "key");
    expect(inside.lockAt({ a, b: b + db * 0.3 }, 0, db)).toBeNull();
    expect(Math.abs(inside.push(into, 0.3).b - into.b)).toBeLessThan(0.1);
  });
});

/** Every spot a body of 0.3 metres gets to. */
function flood(inside: Inside, from: { a: number; b: number }) {
  // Small, or it depends on luck whether a step lands in the narrow door of a lift.
  const step = 0.25;
  const out = [from];
  const known = new Set([`0,0`]);
  const queue: [number, number][] = [[0, 0]];
  for (let k = 0; k < queue.length; k++) {
    const [i, j] = queue[k] as [number, number];
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const key = `${i + di},${j + dj}`;
      if (known.has(key)) continue;
      const p = { a: from.a + (i + di) * step, b: from.b + (j + dj) * step };
      if (!inside.holds(p)) continue;
      const q = inside.push(p, 0.3);
      if (Math.hypot(p.a - q.a, p.b - q.b) > 0.16) continue;
      known.add(key);
      queue.push([i + di, j + dj]);
      out.push(p);
    }
  }
  return out;
}
