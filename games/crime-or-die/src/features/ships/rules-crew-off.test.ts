/** The crew of a container ship without a gun, and how they get off a ship that burns. See `rules-crew.test.ts`. */
import { describe, expect, test } from "vitest";
import { hash, unit } from "../../map/num";
import type { Guest } from "../../play/guest";
import { SHIP, type Vessel } from "../../play/vessel";
import type { Walker } from "../../traffic/walker";
import { paperShips } from "./testships";


const DIR = -2.2;
const [X, Y] = [40, -30] as const;
const near = (all: readonly number[]) => all.map((n) => expect.closeTo(n, 6));
const ROUNDS = [
  [-18, 9.6],
  [4, -9.6],
  [22, 9.6],
  [-24, -9.6],
  [16, -9.6],
] as const;

/** A ship with its crew. Everywhere on its deck that containers can stand there are some. */
function start(from = "field:s1") {
  const sea = paperShips();
  const { car, vessel } = sea.ship(X, Y, DIR);
  car.from = from;
  vessel.stacks.length = 0;
  for (const a of [-23, -8.6, 5.8, 20.2]) {
    for (const b of [-7.2, -2.5, 0, 2.5, 7.2]) vessel.stacks.push({ a, b, high: 1, dice: 0 });
  }
  /** So many looks, ten in a second. */
  const ticks = (n = 1) => {
    for (let k = 0; k < n; k++) {
      sea.waits(0.1);
      sea.crews.tick();
    }
  };
  const spots = (all: readonly Walker[]) => all.map((w) => vessel.toShip(w.x, w.y));
  const aboard = (a: number, b: number, more: Partial<Guest> = {}) =>
    sea.guest(...vessel.toMap(a, b), { h: SHIP.deck }, more);
  const puts = (o: { x: number; y: number }, a: number, b: number) => {
    const [x, y] = vessel.toMap(a, b);
    Object.assign(o, { x, y });
  };
  return { sea, car, vessel, ticks, spots, aboard, puts, crew: () => sea.crews.on(car) };
}

describe("those without a gun", () => {
  /** The first of them, and nobody else. */
  const alone = () => {
    const own = start();
    const { sea, ticks, crew } = own;
    ticks();
    const [w] = crew().plain as [Walker];
    for (const o of [...sea.walkers]) if (o !== w) sea.walkers.splice(sea.walkers.indexOf(o), 1);
    return { ...own, w, at: () => own.spots([w])[0] as [number, number] };
  };

  test("walk seven metres up and down along the railing, and stand still for a moment at each end", () => {
    const { ticks, at, w } = alone();
    const [a, b] = ROUNDS[0];
    expect(at()).toEqual(near([a + 0.12, b]));
    expect([w.v, w.state]).toEqual([expect.closeTo(1.2, 6), "work"]);
    const turns: [number, number][] = [];
    let [stood, last] = [0, at()[0]];
    for (let k = 0; k < 900; k++) {
      ticks();
      const now = at()[0];
      expect(at()[1]).toBeCloseTo(b, 6);
      if (Math.abs(now - last) < 1e-9) {
        stood++;
        expect(w.v).toBe(0);
      } else if (stood > 0) {
        turns.push([Math.round((last - a) * 2) / 2, stood]);
        stood = 0;
      }
      last = now;
    }
    expect(w.v === 0 || Math.abs(w.v - 1.2) < 1e-6).toBe(true);
    expect(turns.length).toBeGreaterThan(4);
    for (const [k, [far, looks]] of turns.entries()) {
      expect(far, `${k}`).toBe(k % 2 === 0 ? 7 : -7);
      expect(looks).toBeGreaterThan(19);
      expect(looks).toBeLessThan(84);
    }
    // By the dice, so not always as long. The first time it is the first roll of this town.
    expect(new Set(turns.map(([, looks]) => looks)).size).toBeGreaterThan(2);
    const first = (2 + 6 * unit(hash(0, 31, 7, 339))) * 10;
    expect(Math.abs((turns[0]?.[1] ?? 0) - first)).toBeLessThan(2);
  });

  test("with two on board it is the closest one that they run from, and the middle of the ship is the bow side", () => {
    const goes = (from: readonly [number, number], ...guests: number[]) => {
      const { ticks, at, w, aboard, puts } = alone();
      puts(w, ...from);
      for (const a of guests) aboard(a, 9.5);
      ticks(300);
      return at().map(Math.round);
    };
    // Until halfway between those two: there the other one is closer.
    expect(goes([22, 9.5], -20, 30)[0]).toBe(5);
    expect(goes([-12, 9.5], 30, -20)[0]).toBe(5);
    expect(goes([22, 9.5], 0.5)).toEqual([-50, 9]);
    expect(goes([22, 9.5], -0.5)).toEqual([44, 7]);
    // From nearly the middle of the deck to the right.
    expect(goes([32, 0.5], -20)).toEqual([44, 7]);
    expect(goes([32, -0.5], -20)).toEqual([44, -7]);
  });

  test("run to the end of the ship that is furthest from somebody, and come back when it is over", () => {
    for (const [at_, side, end] of [
      [-30, 1, [44, 6.8]],
      [-30, -1, [44, -6.8]],
      [30, 1, [-50, 8.6]],
      [30, -1, [-50, -8.6]],
    ] as const) {
      const { sea, ticks, at, w, aboard, puts } = alone();
      puts(w, 4, side * 9.5);
      aboard(at_, 9.5);
      // Of two it is the closest one along the ship that counts.
      aboard(at_ * 1.5, 0);
      ticks();
      expect(w.v).toBeCloseTo(4, 6);
      ticks(220);
      expect(at().map((n) => Math.round(n * 2) / 2)).toEqual(end.map((n) => Math.round(n * 2) / 2));
      expect(w.v).toBe(0);
      sea.guests.length = 0;
      ticks(140);
      expect(Math.abs(at()[0])).toBeGreaterThan(40);
      ticks(700);
      expect(Math.abs(at()[0] - ROUNDS[0][0])).toBeLessThan(7.3);
    }
  });

  test("and when nobody is there any more, but it is not over, to the end that is closest", () => {
    for (const [a, end] of [
      [0.5, 44],
      [-0.5, -50],
    ] as const) {
      const { sea, ticks, at, w, aboard, puts } = alone();
      aboard(0, 9.5);
      ticks();
      sea.guests.length = 0;
      puts(w, a, 9.5);
      ticks(140);
      expect(Math.round(at()[0])).toBe(end);
    }
  });

  test("not while they lie there", () => {
    const { ticks, at, w } = alone();
    const before = at();
    w.state = "lie";
    ticks(5);
    expect([at(), w.state]).toEqual([near(before), "lie"]);
  });
});

describe("off a ship that burns", () => {
  /** One of them at a spot of the deck, while it burns. */
  const burns = (a: number, b: number) => {
    const own = start();
    const { sea, car, ticks, crew, puts } = own;
    ticks();
    const [w] = crew().armed as [Walker];
    for (const o of [...sea.walkers]) if (o !== w) sea.walkers.splice(sea.walkers.indexOf(o), 1);
    ticks();
    puts(w, a, b);
    Object.assign(car, { damage: 90, fuse: 25, vx: 2, vy: -1 });
    sea.told.length = 0;
    return { ...own, w, at: () => own.spots([w])[0] as [number, number] };
  };
  /** Until they jump. Gives back after how many looks. */
  const jumps = ({ ticks, w }: { ticks: (n?: number) => void; w: Walker }) => {
    for (let k = 1; k < 200; k++) {
      ticks();
      if (w.state === "flee") return k;
    }
    return 0;
  };

  test("each after a moment of their own, over the closest side, as fast as they run", () => {
    for (const side of [1, -1]) {
      const own = burns(-23, side * 9.6);
      const { car, w, crew } = own;
      w.v = 3;
      own.ticks();
      expect([w.v, w.state]).toEqual([0, "work"]);
      const waits = jumps(own);
      expect(waits).toBeGreaterThan(4);
      expect(waits).toBeLessThan(91);
      const [dx, dy] = [-Math.sin(DIR) * side, Math.cos(DIR) * side];
      expect(w).toMatchObject({ round: false, left: 9, z: 0.01, vz: 2.8 });
      expect([w.dx, w.dy, w.vx, w.vy]).toEqual(
        near([dx, dy, dx * 4.2 + car.vx * 0.4, dy * 4.2 + car.vy * 0.4]),
      );
      expect(crew().armed).toEqual([]);
    }
  });

  test("the first after more than half a second, the last before nine", () => {
    const { sea, car, ticks, crew } = start();
    ticks();
    const all = [...crew().armed, ...crew().plain];
    Object.assign(car, { damage: 90, fuse: 25 });
    sea.told.length = 0;
    const began: number[] = [];
    const going = new Set<Walker>();
    for (let k = 1; k < 95; k++) {
      ticks();
      for (const w of all) {
        if (going.has(w) || (w.v === 0 && w.state !== "flee")) continue;
        going.add(w);
        began.push(k / 10);
      }
    }
    expect(going.size).toBe(all.length);
    expect(Math.min(...began)).toBeGreaterThan(0.5);
    expect(Math.max(...began)).toBeGreaterThan(5);
    expect(Math.max(...began)).toBeLessThan(9.3);
    // Exactly then: by the dice, one after the other, after those that they threw before.
    const rolls = Array.from({ length: 400 }, (_, n) => unit(hash(n, 31, 7, 339)));
    const moments = rolls.map((r) => 0.6 + r * 8.4);
    for (const t of began) {
      expect(moments.some((m) => t - m > 0 && t - m < 0.2)).toBe(true);
    }
  });

  test("from the gap between two rows they run to the railing first, and from between the containers they do not", () => {
    for (const side of [1, -1]) {
      const own = burns(-15.8, side * 4.9);
      const { ticks, at, w } = own;
      for (let k = 0; k < 95 && w.v === 0; k++) ticks();
      expect(w.v).toBeCloseTo(4, 6);
      expect(at()).toEqual(near([-15.8, side * 5.3]));
      // Ten steps of 40 centimetres, and then over it.
      expect(jumps(own)).toBe(11);
      expect(at()).toEqual(near([-15.8, side * 9.3]));
    }
    // As the game is today: from there they go right through the containers. An old mistake, and not one to repair in a move: issue #599.
    for (const b of [0.5, -0.5]) {
      const between = burns(-20, b);
      expect(jumps(between)).toBeGreaterThan(0);
      expect(between.at()).toEqual(near([-20, b]));
      const side = Math.sign(b);
      expect([between.w.dx, between.w.dy]).toEqual(
        near([-Math.sin(DIR) * side, Math.cos(DIR) * side]),
      );
    }
  });

  test("whoever lies there does not jump", () => {
    const own = burns(-23, 9.6);
    own.w.dazed = true;
    expect(jumps(own)).toBe(0);
    own.w.dazed = false;
    expect(jumps(own)).toBe(1);
  });

  test("they fall, and then swim away", () => {
    const own = burns(-23, 9.6);
    const { sea, ticks, w } = own;
    jumps(own);
    w.low = 0.61;
    ticks();
    expect([w.z, w.vz]).toEqual(near([0.01 + 0.28, 2.8 - 0.98]));
    // Never below the floor.
    Object.assign(w, { z: 0.1, vz: -4 });
    ticks();
    expect(w.z).toBe(0);
    expect(sea.told.filter(([what]) => what !== "take")).toEqual([]);
    w.low = 0.6;
    ticks();
    expect(sea.told).toEqual([
      ["flash", "plunge", w.x, w.y, 2 + w.look.dice],
      ["leaves", w.id],
    ]);
    ticks();
    expect(sea.told).toHaveLength(2);
  });

  test("whoever is hit on their way down flies by themselves", () => {
    const own = burns(-23, 9.6);
    jumps(own);
    Object.assign(own.w, { low: 3, state: "fly", z: 1, vz: 5 });
    own.ticks();
    expect([own.w.z, own.w.vz]).toEqual([1, 5]);
  });

  test("onto a quay they get up, and are somebody like all others", () => {
    const own = burns(-23, 9.6);
    jumps(own);
    own.sea.land.push({ x: own.w.x, y: own.w.y, r: 2 });
    own.w.low = 0;
    own.ticks();
    expect(own.w).toMatchObject({ duty: false, hired: false });
    expect([own.sea.walkers, own.sea.told]).toEqual([[own.w], []]);
    own.ticks(3);
    expect(own.sea.told).toEqual([]);
  });

  test("whoever jumped goes on falling when the ship is gone, and is nobody of a crew when they are gone", () => {
    const own = burns(-23, 9.6);
    const { sea, car, ticks, w } = own;
    jumps(own);
    w.low = 3;
    sea.town.remove(car);
    sea.told.length = 0;
    ticks();
    expect([sea.walkers, sea.told]).toEqual([[w], []]);
    w.low = 0;
    ticks();
    expect(sea.told.map(([what]) => what)).toEqual(["flash", "leaves"]);
    const other = burns(-23, 9.6);
    jumps(other);
    other.w.low = 0;
    other.sea.walkers.length = 0;
    other.ticks();
    expect(other.sea.told).toEqual([]);
  });

  test("the guards of a job jump too, each of them once, and not off a ship that nobody knows", () => {
    const sea = paperShips();
    const { car, vessel } = sea.ship(X, Y, DIR);
    sea.kept.add(car);
    sea.waits(0.1);
    sea.crews.tick();
    const [x, y] = vessel.toMap(-23, 9.6);
    const w = sea.walker(x, y, { low: SHIP.deck });
    Object.assign(car, { damage: 90, fuse: 25 });
    sea.crews.abandons({ car: sea.boat("debtor", 0, 0) } as unknown as Vessel, [w]);
    for (const _ of [1, 2]) sea.crews.abandons(vessel, [w]);
    expect(sea.crews.on(car)).toEqual({ armed: [], plain: [w] });
    for (let k = 0; k < 95; k++) {
      sea.waits(0.1);
      sea.crews.tick();
    }
    expect(w.state).toBe("flee");
    w.low = 0;
    sea.crews.tick();
    expect(sea.told.filter(([what]) => what === "leaves")).toEqual([["leaves", w.id]]);
    // They have no name in the crew, so nobody takes note when they are gone.
    const other = sea.walker(x, y, { low: SHIP.deck, hurt: true });
    sea.crews.abandons(vessel, [other]);
    sea.told.length = 0;
    sea.crews.tick();
    expect(sea.told).toEqual([]);
  });
});
