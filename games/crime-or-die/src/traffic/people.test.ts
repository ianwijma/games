/** People on foot and a car that comes at them: most get away, and who is slow gets away less often. */
import { describe, expect, test, vi } from "vitest";
import { type City, defaults, makeCity } from "../map/index";
import { PLAIN, testSpot } from "../play/testspot";
import { Body, Flow } from "./flow";
import { FOLK, type Kind, lookOf } from "./folk";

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
