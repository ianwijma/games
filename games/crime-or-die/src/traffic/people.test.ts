/** People on foot and a car that comes at them: most get away, and who is slow gets away less often. */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { LOUD, PANIC } from "../people/arms";
import { FOLK, lookOf } from "../people/folk";
import type { Kind } from "../people/look";
import { PLAIN, testSpot } from "../play/testspot";
import { Body } from "./body";
import { Flow } from "./flow";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity({ ...defaults(), ...PLAIN });
const { x, y } = testSpot(city);
const kindOf = (name: string) => FOLK.find((k) => k.name === name) as Kind;
const [LONG, WIDE] = [4.5, 1.9];

/** The part of these people that a car hits when it drives straight at where they stand. */
function hits(name: string, v: number, count = 400): number {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  flow.advance(100, { x0: x - 40, y0: y - 30, x1: x + 40, y1: y + 30 });
  flow.walkers = 1;
  const { people } = flow;
  const car = new Body(-1e9, "car", LONG, WIDE, 0);
  [car.v, car.dx, car.dy] = [v, 1, 0];
  let struck = 0;
  for (let i = 0; i < count; i++) {
    people.walkers = [];
    // Not all of them stand in the middle of its way.
    const w = people.join(x, y + ((i % 20) / 19 - 0.5) * WIDE, lookOf(kindOf(name), i * 7919), i);
    if (!w) throw new Error("No pavement here");
    Object.assign(w, { state: "stand", left: 60 });
    for (let at = -40; at < 6; at += v * 0.1) {
      flow.others = [-1.3, 0, 1.3].map((a) => ({ x: x + at + a, y, r: WIDE / 2, who: car }));
      people.step();
      const near = Math.abs(w.x - x - at) < LONG / 2 + v * 0.05;
      if (!near || Math.abs(w.y - y) > WIDE / 2 + 0.2) continue;
      struck++;
      break;
    }
  }
  return struck / count;
}

describe("a shot in the street", () => {
  test("they run for seconds, further than a car length, and round the corner of the block", () => {
    const flow = new Flow(city);
    Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
    flow.advance(100, { x0: x - 40, y0: y - 30, x1: x + 40, y1: y + 30 });
    flow.walkers = 1;
    const { people } = flow;
    people.walkers = [];
    const crowd = Array.from({ length: 24 }, (_, i) => {
      const w = people.join(x, y, lookOf(kindOf("walker"), i * 7919), i);
      if (!w) throw new Error("No pavement here");
      const { line } = w.ring;
      const spot = { x: 0, y: 0 };
      line.locate((w.s + (i - 12) * 1.7 + line.long) % line.long, spot);
      return Object.assign(w, { ...spot, state: "stand", left: 60 });
    });
    const from = crowd.map((w) => ({ x: w.x, y: w.y }));
    people.alarm(x, y, LOUD, PANIC);
    const near = crowd.filter((w) => w.state === "flee");
    expect(near.length).toBeGreaterThan(12);
    for (let t = 0; t < 4; t += 0.1) people.step();
    expect(near.every((w) => w.state === "flee")).toBe(true);
    near.forEach((w) => {
      const at = from[crowd.indexOf(w)] as { x: number; y: number };
      expect(Math.hypot(w.x - at.x, w.y - at.y)).toBeGreaterThan(7);
      // Never into a wall or onto the road: they stay on the pavement of their block.
      expect(w.ring.line.nearest(w.x, w.y).off).toBeLessThan(2);
    });
    for (let t = 0; t < 6; t += 0.1) people.step();
    expect(near.some((w) => w.state === "flee")).toBe(false);
  });
});

describe("a car that drives at people", () => {
  test("most of them jump aside in time, but not everybody", () => {
    for (const v of [8, 15, 25]) {
      const part = hits("walker", v);
      expect(part, `${v} m/s`).toBeGreaterThan(0.2);
      expect(part, `${v} m/s`).toBeLessThan(0.45);
    }
  });

  test("a wheelchair, a white cane, a stick or a beam makes them slower", () => {
    const most = hits("walker", 15);
    for (const name of ["wheelchair", "cane", "older", "builder"]) {
      const part = hits(name, 15);
      expect(part, name).toBeGreaterThan(most + 0.1);
      expect(part, name).toBeLessThan(0.9);
    }
  });

  test("a pram always gets away", () => {
    expect(hits("pram", 15)).toBe(0);
  });

  test("a wheelchair and a white cane go slower than a passer-by", () => {
    for (const name of ["wheelchair", "cane"]) {
      expect(kindOf(name).pace, name).toBeLessThan(kindOf("walker").pace * 0.7);
    }
  });
});
