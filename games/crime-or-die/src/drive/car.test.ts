import { describe, expect, test } from "vitest";
import { ZONES } from "../map/settings";
import {
  type Car,
  collide,
  couples,
  drive,
  forwards,
  HANDS_OFF,
  hang,
  parked,
  STEP,
  type Steering,
  speedOf,
  turnTo,
} from "./car";
import { trafficIn, VEHICLES, vehicleOf } from "./vehicles";
import { FAMILIES } from "./vehicles/kind";

const go = (car: Car, seconds: number, input: Partial<Steering>, grip = 1) => {
  for (let t = 0; t < seconds; t += STEP) drive(car, { ...HANDS_OFF, ...input }, grip);
};
const at = (name: string) => parked(vehicleOf(name), 0, 0, 0);
/** How wide a street has to be to turn round in it at walking pace. */
function uTurn(car: Car): number {
  let [lo, hi] = [0, 0];
  for (let t = 0; t < 20; t += STEP) {
    const toward = car.dir > 3.05 ? Math.PI : car.dir + 1.5;
    drive(car, { ...HANDS_OFF, toward, push: 4 / 30 }, 1);
    for (const b of car.trailer ? [car, car.trailer] : [car]) {
      for (const i of [-0.5, 0.5]) {
        for (const j of [-0.5, 0.5]) {
          const y = b.y + Math.sin(b.dir) * i * b.long + Math.cos(b.dir) * j * b.wide;
          [lo, hi] = [Math.min(lo, y), Math.max(hi, y)];
        }
      }
    }
  }
  return hi - lo;
}

describe("driving", () => {
  // Top speed, seconds to 90% of it, and metres to stop: the table of research 28.
  test.each([
    ["tamsin", 26, 3.7, 17],
    ["merrow", 30, 4.2, 23],
    ["skarn", 38, 3.6, 30],
    ["thrumm", 36, 3.4, 38],
    ["packhorse", 25, 5.4, 22],
    ["cratewell", 22, 6.9, 22],
    ["citybus", 21, 8.5, 24],
    ["gravelgrin", 38, 3.1, 40],
  ])("%s drives as designed", (name, top, up, stop) => {
    const car = at(name);
    let t = 0;
    for (; speedOf(car) < top * 0.9 && t < 30; t += STEP) go(car, STEP / 2, { gas: 1 });
    expect(t).toBeGreaterThan(up * 0.9);
    expect(t).toBeLessThan(up * 1.1);
    go(car, 25, { gas: 1 });
    expect(speedOf(car)).toBeCloseTo(top, 0);
    const from = car.x;
    for (let k = 0; k < 2000 && forwards(car) > 0.5; k++) go(car, STEP / 2, { brake: 1 });
    expect(car.x - from).toBeGreaterThan(stop * 0.9);
    expect(car.x - from).toBeLessThan(stop * 1.1);
  });

  test("cars turn round on an avenue, a bus and a lorry with its trailer on a boulevard", () => {
    expect(uTurn(at("merrow"))).toBeLessThan(14);
    expect(uTurn(at("packhorse"))).toBeLessThan(18);
    expect(uTurn(at("citybus"))).toBeLessThan(28);
    const lorry = at("goliard");
    hang(lorry, "box", 0);
    expect(uTurn(lorry)).toBeLessThan(26);
  });

  test("a car goes where the thumb points and does not swing past it", () => {
    for (const v of VEHICLES) {
      const car = parked(v, 0, 0, 0);
      car.vx = 10;
      let past = 0;
      for (let t = 0; t < 14; t += STEP) {
        drive(car, { ...HANDS_OFF, toward: Math.PI / 2, push: 1 }, 1);
        past = Math.max(past, turnTo(Math.PI / 2, car.dir));
      }
      expect(Math.abs(turnTo(car.dir, Math.PI / 2)), v.name).toBeLessThan(0.05);
      expect(past, `${v.name} swings past`).toBeLessThan(0.12);
    }
  });

  test("it only slides when you ask for it", () => {
    const [calm, wild] = [at("skarn"), at("skarn")];
    for (const car of [calm, wild]) car.vx = 20;
    let [a, b] = [0, 0];
    for (let t = 0; t < 1.2; t += STEP) {
      drive(calm, { ...HANDS_OFF, toward: 1.6, push: 1 }, 1);
      drive(wild, { ...HANDS_OFF, toward: 1.6, push: 1, hand: true }, 1);
      [a, b] = [Math.max(a, calm.slide), Math.max(b, wild.slide)];
    }
    expect(a).toBeLessThan(0.18);
    expect(b).toBeGreaterThan(0.45);
  });

  test("backwards: only from standing still, and right is right", () => {
    const car = at("merrow");
    go(car, 1.5, { toward: Math.PI, push: 1 });
    expect(car.x).toBeLessThan(-2);
    expect(Math.abs(turnTo(car.dir, 0))).toBeLessThan(0.05);
    const keys = at("merrow");
    go(keys, 1.5, { brake: 1, turn: 1 });
    // Looking east, right is south: y goes up.
    expect(keys.y).toBeGreaterThan(0.5);
  });

  test("a trailer never folds, backs up straight, and clicks on again", () => {
    const car = at("goliard");
    hang(car, "container", -0.35);
    go(car, 20, { toward: Math.PI, push: 1 });
    expect(Math.abs(turnTo(car.trailer?.dir ?? 9, car.dir))).toBeLessThan(0.05);
    let dice = 7;
    for (let k = 0; k < 400; k++) {
      dice = (dice * 16807) % 2147483647;
      go(car, 0.3, { toward: (dice / 2147483647) * 6.28, push: 1 });
      expect(Math.abs(turnTo(car.trailer?.dir ?? 9, car.dir))).toBeLessThan(1.41);
      expect(Number.isFinite(car.x + car.y + car.dir)).toBe(true);
    }
    car.dir = 0;
    hang(car, "container", 0);
    if (!car.trailer) throw new Error("The trailer is gone");
    expect(couples(car, car.trailer)).toBe(true);
    car.x += 3;
    expect(couples(car, car.trailer)).toBe(false);
  });

  test("a car slides along a wall, and a bus shoves a hatchback", () => {
    const wall = { x: 0, y: 12, dir: 0, vx: 0, vy: 0, spin: 0, long: 400, wide: 10, mass: 0 };
    const car = at("merrow");
    const lean = (20 / 180) * Math.PI;
    Object.assign(car, { y: 4, dir: lean, vx: Math.cos(lean) * 20, vy: Math.sin(lean) * 20 });
    let hard = 0;
    for (let t = 0; t < 0.6; t += STEP) {
      drive(car, HANDS_OFF, 1);
      hard = Math.max(hard, collide(car, wall));
    }
    expect(hard).toBeGreaterThan(4);
    expect(speedOf(car)).toBeGreaterThan(14);
    expect(car.y + car.wide / 2).toBeLessThan(7.3);
    const [bus, hatch] = [at("citybus"), at("pipkin")];
    Object.assign(bus, { vx: 15 });
    hatch.x = 7.7;
    collide(bus, hatch);
    expect(bus.vx).toBeGreaterThan(13);
    expect(hatch.vx).toBeGreaterThan(15);
  });

  test("the same steering gives exactly the same drive", () => {
    const run = () => {
      const car = at("thrumm");
      for (let k = 0; k < 900; k++) {
        drive(car, { ...HANDS_OFF, toward: k / 60, push: 0.9, hand: k % 90 < 20 }, 0.9);
      }
      return [car.x, car.y, car.dir];
    };
    expect(run()).toEqual(run());
  });
});

describe("what drives where", () => {
  test("no lorries downtown, on the rich side, in the suburbs or in parks", () => {
    const seen = new Map<string, Set<string>>();
    for (const zone of [...ZONES, "highway"] as const) {
      const own = new Set<string>();
      for (let i = 0; i < 60; i++) {
        for (let k = 0; k < 12; k++) {
          for (const hour of [3, 8, 13, 19]) {
            own.add(trafficIn(zone, 17, hour, [(i + 0.5) / 60, (k + 0.5) / 12]).name);
          }
        }
      }
      seen.set(zone, own);
    }
    for (const zone of ["downtown", "rich-side", "suburbs", "parks", "leisure-coast"]) {
      expect(seen.get(zone)?.has("goliard"), zone).toBe(false);
    }
    for (const zone of ["industry", "countryside", "highway"]) {
      expect(seen.get(zone)?.has("goliard"), zone).toBe(true);
    }
    expect(seen.get("countryside")?.has("clodhopper")).toBe(true);
    expect(seen.get("downtown")?.has("clodhopper")).toBe(false);
    // On a small street nothing longer than ten metres.
    for (let i = 0; i < 100; i++) {
      const v = trafficIn("industry", 10, 12, [i / 100, 0.5]);
      expect(v.long).toBeLessThanOrEqual(10);
      expect(v.trailers).toBeUndefined();
    }
  });

  test("every vehicle has its own name, and every family has one", () => {
    expect(new Set(VEHICLES.map((v) => v.label)).size).toBe(VEHICLES.length);
    expect(VEHICLES.length).toBeGreaterThan(45);
    for (const f of FAMILIES)
      expect(
        VEHICLES.some((v) => v.family === f),
        f,
      ).toBe(true);
  });
});
