/**
 * Several players in one city: what one of them does is true for the others. Here where they walk, and the cars that they take and hit. The
 * traffic, trams and explosions: `room-traffic.test.ts`. When a connection breaks: `room-break.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { collide, speedOf } from "../drive/car";
import type { Loose } from "../play/world";
import type { Page } from "./testroom";
import { at, beside, onOneRoad, put, steal, there } from "./testtogether";


vi.setConfig({ testTimeout: 60_000 });

const { settings, city, HERE, open } = onOneRoad();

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
