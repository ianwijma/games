import { describe, expect, test, vi } from "vitest";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ALLEY_ROUND, Alleys, alleysOf } from "./alleys";
import { Flow } from "./flow";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity(defaults());
const { items, people } = alleysOf(city);

describe("alleys", () => {
  test("are full of things and people, and the same every time", () => {
    expect(items.length).toBeGreaterThan(3000);
    expect(people.length).toBeGreaterThan(400);
    expect(new Set(items.map((i) => i.what)).size).toBe(11);
    expect(new Set(people.map((p) => p.who)).size).toBe(4);
    expect(new Set(people.map((p) => p.id)).size).toBe(people.length);
    expect(new Alleys(city).items).toEqual(items);
  });

  test("are the same, and in the same order, wherever somebody came first", () => {
    const spots = items.filter((_, k) => k % 400 === 0);
    const look = (list: typeof spots) => {
      // They get their things only when somebody comes near.
      const own = new Alleys(city);
      const seen = new Map(
        list.map((i) => [i.key, own.near(i.x - 70, i.y - 45, i.x + 70, i.y + 45)]),
      );
      return spots.map((i) => seen.get(i.key));
    };
    const there = look(spots);
    expect(there.every((s) => s && s.items.length > 0)).toBe(true);
    expect(look([...spots].reverse())).toEqual(there);
  });

  test("leave room to walk through, and stand in no building", () => {
    const finder = new Finder(city);
    let inside = 0;
    for (const i of items) {
      const round = ALLEY_ROUND[i.what] ?? 0;
      // From its edge to the other wall: a person is 0.7 m wide.
      expect(i.wide - 0.6 - round, i.what).toBeGreaterThan(1.2);
      for (const h of finder.housesIn(i.x, i.y, i.x, i.y)) {
        const [dx, dy] = [i.x - h.x, i.y - h.y];
        const [a, b] = [dx * h.ux + dy * h.uy, dy * h.ux - dx * h.uy];
        if (Math.abs(a) < h.width / 2 - 0.1 && Math.abs(b) < h.depth / 2 - 0.1) inside++;
      }
    }
    expect(inside / items.length).toBeLessThan(0.01);
  });

  test("whoever hangs about there is a real person, who runs from danger", () => {
    const p = people.find((o) => o.who === "warmer");
    if (!p) throw new Error("Nobody at a fire");
    const flow = new Flow(city);
    Object.assign(flow, { cars: 0, walkers: 40, hour: 2 });
    const view = { x0: p.x - 30, y0: p.y - 20, x1: p.x + 30, y1: p.y + 20 };
    flow.advance(100, view);
    const w = flow.people.walkers.find((o) => o.id === p.id);
    if (!w) throw new Error("Not there");
    for (let t = 0; t < 5; t += 0.1) flow.advance(100 + t, view);
    expect(Math.hypot(w.x - p.x, w.y - p.y)).toBeLessThan(0.1);
    flow.people.alarm(p.x + 1, p.y, 10);
    for (let t = 5; t < 8; t += 0.1) flow.advance(100 + t, view);
    expect(Math.hypot(w.x - p.x, w.y - p.y)).toBeGreaterThan(2);
  });
});
