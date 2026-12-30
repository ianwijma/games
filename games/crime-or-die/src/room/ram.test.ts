/** Players who ram each other: both feel it, once, as hard as it was. And what stands against a wall is wall. */
import { describe, expect, test, vi } from "vitest";
import { collide, STEP } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { PLAIN, testSpot } from "../play/testspot";
import type { Loose } from "../play/world";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000 });

const settings = {
  ...{ ...defaults(), ...PLAIN, traffic: 0, walkers: 0 },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);

interface Driver {
  page: Page;
  car: Loose;
}
/** Two guests in a car each, on an empty street. */
function open(first: string, second: string): { room: TestRoom; a: Driver; b: Driver } {
  const room = new TestRoom(city, settings, 3, 0.08);
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x: HERE.x, y: HERE.y - 7 });
  room.run(1);
  const [a, b] = [first, second].map((name, i): Driver => {
    const page = room.pages[i + 1] as Page;
    const real = room.live.town.free(
      vehicleOf(name),
      [90, 90, 90],
      0.4,
      HERE.x + i * 14,
      HERE.y,
      0,
    );
    real.driven = false;
    room.run(0.5);
    const { me } = page;
    for (let k = 0; k < 40 && !me.hero.car; k++) {
      const y = real.y + (k % 2 ? 1 : -1) * (real.wide / 2 + 0.6);
      Object.assign(me.hero, { x: real.x, y, h: 0, z: 0, down: 0, v: 0 });
      room.run(0.2);
      if (me.within()?.label === real.vehicle.label) me.use();
      room.run(0.3);
    }
    if (!me.hero.car) throw new Error(`Not in the ${name}`);
    // Nothing else to run into, and nobody flies out or gets hurt.
    me.near.wallsAt = () => [];
    for (const list of ["kerbs", "carts", "panels"] as const) {
      Object.defineProperty(me.near, list, { get: () => [], set() {} });
    }
    Object.defineProperty(page.flow, "bodies", { get: () => [], set() {} });
    Object.assign(me, { holdOn: () => {}, hurt: () => {} });
    return { page, car: me.hero.car };
  }) as [Driver, Driver];
  return { room, a, b };
}
/** The slowest and the fastest somebody went, along the road. */
type Range = { least: number; most: number };
/** Both drive like that until just before they touch. Gives back what they did in the second and a half after it. */
function ram(
  { room, a, b }: ReturnType<typeof open>,
  [ax, av]: [number, number],
  [bx, bv]: [number, number],
): [Range, Range] {
  const put = ({ car }: Driver, x: number, v: number) =>
    Object.assign(car, {
      x: HERE.x + x,
      y: HERE.y,
      dir: v < 0 ? Math.PI : 0,
      vx: v,
      vy: 0,
      spin: 0,
    });
  // Long enough that the other page knows how fast they go.
  put(a, ax - av * 0.8, av);
  put(b, bx - bv * 0.8, bv);
  // Nothing of it counts as a wreck, or they would have to get out.
  const whole = () => {
    for (const c of [a.car, b.car, ...room.live.town.loose]) {
      Object.assign(c, { damage: 0, fuse: Number.POSITIVE_INFINITY });
    }
  };
  // On the page of the first one the other is where it was a moment ago, so they touch earlier than that.
  const gap = bx - ax - (a.car.long + b.car.long) / 2 - Math.max(0, bv) * 0.35;
  room.run(0.8 + (gap / (av - bv)) * 0.85, () => {
    whole();
    // At the same speed, whatever the engine does.
    for (const [{ car }, v] of [
      [a, av],
      [b, bv],
    ] as const) {
      Object.assign(car, { vx: v, vy: 0, spin: 0, y: HERE.y, dir: v < 0 ? Math.PI : 0 });
    }
  });
  const range = (): Range => ({ least: Number.POSITIVE_INFINITY, most: Number.NEGATIVE_INFINITY });
  const got: [Range, Range] = [range(), range()];
  room.run(1.5, () => {
    whole();
    [a, b].forEach(({ car }, i) => {
      const r = got[i] as Range;
      [r.least, r.most] = [Math.min(r.least, car.vx), Math.max(r.most, car.vx)];
    });
  });
  return got;
}

describe("players who ram each other", () => {
  test("from behind: who is hit shoots forward, and who hits slows down", () => {
    const [hits, hit] = ram(open("merrow", "merrow"), [-14, 22], [0, 9]);
    expect(hits.least).toBeLessThan(18);
    // Before, they felt nothing at all.
    expect(hit.most).toBeGreaterThan(13);
    // But never faster than who hit them.
    expect(hit.most).toBeLessThan(23);
  });

  test("head-on: both stop, and neither is thrown back as if it was hit twice", () => {
    const [one, other] = ram(open("merrow", "merrow"), [-14, 18], [14, -18]);
    expect(Math.abs(one.least)).toBeLessThan(9);
    expect(Math.abs(other.most)).toBeLessThan(9);
  });

  test("a fire engine drives on, and the small one flies off", () => {
    const [big, small] = ram(open("fire-engine", "merrow"), [-14, 16], [0, 0]);
    expect(big.least).toBeGreaterThan(9);
    expect(small.most).toBeGreaterThan(10);
    expect(small.most).toBeLessThan(26);
  });
});

describe("a car that stands against a wall", () => {
  test("stops a lorry, instead of letting it in", () => {
    const room = new TestRoom(city, settings, 1);
    room.run(1);
    const { me } = room.pages[0] as Page;
    const { town } = me;
    const wall = { x: HERE.x + 12, y: HERE.y, dir: 0, long: 4, wide: 30, vx: 0, vy: 0, spin: 0 };
    me.near.wallsAt = () => [{ ...wall, mass: 0 }];
    const lorry = town.free(vehicleOf("fire-engine"), [200, 50, 50], 0.4, HERE.x - 6, HERE.y, 0);
    const small = town.free(
      vehicleOf("merrow"),
      [90, 90, 90],
      0.4,
      HERE.x + 6,
      HERE.y,
      Math.PI / 2,
    );
    me.hero.car = lorry;
    Object.assign(lorry, { vx: 20, vy: 0 });
    let deepest = 0;
    for (let k = 0; k < 90; k++) {
      lorry.x += lorry.vx * STEP;
      // It keeps on pushing.
      lorry.vx += 6 * STEP;
      town.meet(lorry, small, () => {});
      small.x += small.vx * STEP;
      collide(small, { ...wall, mass: 0 });
      const [p, q] = [
        { ...lorry, mass: 1 },
        { ...small, mass: 0 },
      ];
      collide(p, q);
      deepest = Math.max(deepest, Math.hypot(p.x - lorry.x, p.y - lorry.y));
    }
    expect(deepest).toBeLessThan(0.5);
    expect(lorry.x + lorry.long / 2).toBeLessThan(wall.x - wall.long / 2 - small.wide + 0.6);
  });
});
