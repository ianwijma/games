/** The way along the streets: that it stays on them, that it is no detour, and what happens on the way. */
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import type { Friend } from "../people/health";
import { Guide } from "./guide";
import { Streets } from "./streets";
import { PLAIN, testSpot } from "./testspot";
import type { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity({ ...defaults(), ...PLAIN });
const streets = new Streets(city);
const begin = testSpot(city);
const finder = new Finder(city);

type Pair = [number, number];
const pairs = (way: readonly number[]) =>
  Array.from({ length: way.length / 2 }, (_, i) => [way[i * 2], way[i * 2 + 1]] as Pair);
const long = (way: readonly number[]) =>
  pairs(way).reduce((sum, [x, y], i, all) => {
    const [px, py] = all[i - 1] ?? [x, y];
    return sum + Math.hypot(x - px, y - py);
  }, 0);
/** Junctions all over the city, the same ones every time. */
const spots = Array.from({ length: 40 }, (_, k) => {
  const at = Math.floor(((k * 0.618) % 1) * streets.ways.count);
  return { x: streets.ways.x(at), y: streets.ways.y(at) };
});

describe("the way there", () => {
  test("goes along streets, and ends where you want to be", () => {
    let found = 0;
    for (const to of spots) {
      for (const drives of [true, false]) {
        const way = streets.to(to.x, to.y, drives)?.from(begin.x, begin.y);
        if (!way) continue;
        found++;
        const all = pairs(way);
        const [x, y] = all[all.length - 1] as [number, number];
        expect(Math.hypot(x - to.x, y - to.y)).toBeLessThan(0.1);
        // Not over a block, apart from the first and the last bit.
        const inside = all.slice(1, -2).filter(([px, py]) => finder.blockAt(px, py));
        expect(inside.length / all.length).toBeLessThan(0.05);
        // Pieces of road are short. A big step would be one through the houses.
        for (const [i, [px, py]] of all.slice(1, -2).entries()) {
          const [qx, qy] = all[i] as [number, number];
          expect(Math.hypot(px - qx, py - qy)).toBeLessThan(400);
        }
      }
    }
    // Every island has a bridge, so nearly everything can be reached.
    expect(found).toBeGreaterThan(spots.length * 1.8);
  });

  test("on foot it is never longer than in a car", () => {
    for (const to of spots) {
      const [walk, drive] = [false, true].map((d) =>
        streets.to(to.x, to.y, d)?.from(begin.x, begin.y),
      );
      if (!walk || !drive) continue;
      // Both count from one end of the last piece, so they can differ by that piece.
      expect(long(walk)).toBeLessThan(long(drive) + 60);
      expect(long(walk)).toBeGreaterThan(Math.hypot(to.x - begin.x, to.y - begin.y) - 1);
    }
  });

  test("to somewhere in the same street it does not go round the block", () => {
    const lead = streets.to(begin.x + 18, begin.y, true);
    expect(long(lead?.from(begin.x, begin.y) ?? [])).toBeLessThan(40);
  });

  test("works out fast enough for a phone", () => {
    const t = performance.now();
    for (const to of spots.slice(0, 10)) streets.to(to.x, to.y, true);
    const each = (performance.now() - t) / 10;
    // A phone is some six times slower. Then this is still a hitch nobody sees.
    expect(each, `${streets.ways.count} points`).toBeLessThan(60);
  });
});

/** Somebody who walks around without a town. */
function start(friends: Friend[] = []) {
  const hero = { ...begin, car: null, rides: null } as unknown as World["hero"];
  const world = { hero, friends, travels: null, flow: { city } } as unknown as World;
  const guide = new Guide(world);
  let now = 0;
  /** Goes along the way for so many metres, and says how many are left every time. */
  const walk = (metres: number) => {
    const left: number[] = [];
    for (let d = 0; d < metres && guide.goal; d += 4) {
      const [, , x, y] = guide.way as [number, number, number, number];
      if (x === undefined || y === undefined) break;
      const far = Math.hypot(x - hero.x, y - hero.y) || 1;
      const step = Math.min(4, far);
      hero.x += ((x - hero.x) / far) * step;
      hero.y += ((y - hero.y) / far) * step;
      now += 0.5;
      guide.look(now);
      left.push(guide.metres);
    }
    return left;
  };
  const look = () => {
    now += 3;
    guide.look(now);
  };
  return { guide, hero, world, walk, look };
}
const goal = () => {
  const far = (s: { x: number; y: number }) => Math.hypot(s.x - begin.x, s.y - begin.y);
  const [near] = spots
    .filter((s) => far(s) > 400 && streets.to(s.x, s.y, false)?.from(begin.x, begin.y))
    .sort((a, b) => far(a) - far(b));
  if (!near) throw new Error("Nothing close by");
  return near;
};

describe("on the way", () => {
  test("it gets shorter with every step, and says so when you are there", () => {
    const { guide, walk, look } = start();
    guide.go({ name: "Somewhere", ...goal() });
    look();
    const all = guide.metres;
    expect(all).toBeGreaterThan(400);
    const left = walk(all + 100);
    for (const [i, m] of left.slice(0, -1).entries()) {
      expect(m).toBeLessThanOrEqual((left[i - 1] ?? all) + 0.5);
    }
    expect(guide.goal).toBe(null);
    expect(guide.news).toEqual({ name: "Somewhere", why: "there" });
    expect(guide.way).toEqual([]);
  });

  test("who goes another way gets another way", () => {
    const { guide, hero, look } = start();
    guide.go({ name: "Somewhere", ...goal() });
    look();
    const other = spots.find((s) => Math.hypot(s.x - hero.x, s.y - hero.y) > 900);
    expect(other).toBeDefined();
    Object.assign(hero, other);
    look();
    const [x, y] = guide.way as [number, number];
    expect(Math.hypot(x - hero.x, y - hero.y)).toBeLessThan(5);
    expect(guide.goal).not.toBe(null);
  });

  test("a friend is followed while they move, and it stops when they leave", () => {
    const at = goal();
    const friend = { id: "b", name: "Bo", ...at, h: 0, shop: 0, state: "walk" };
    const { guide, world, look } = start([friend]);
    guide.go({ name: "Bo", friend: "b", ...at });
    look();
    const end = () => guide.way.slice(-2);
    expect(end()).toEqual([at.x, at.y]);
    // Not for every step they take.
    friend.x += 5;
    look();
    expect(end()).toEqual([at.x, at.y]);
    Object.assign(friend, spots[7]);
    look();
    expect(end()).toEqual([friend.x, friend.y]);
    // Beside them there is no way left, but they stay the goal.
    Object.assign(world.hero, { x: friend.x + 1, y: friend.y });
    look();
    expect(guide.way).toEqual([]);
    expect(guide.goal?.friend).toBe("b");
    world.friends = [];
    look();
    expect(guide.goal).toBe(null);
    expect(guide.news).toEqual({ name: "Bo", why: "gone" });
  });

  test("in a boat there is only the direction, and on land again there is a way", () => {
    const { guide, hero, look } = start();
    const to = goal();
    const boat = { vehicle: vehicleOf("bobber") } as World["hero"]["car"];
    guide.go({ name: "Somewhere", ...to });
    hero.car = boat;
    look();
    expect(guide.way).toEqual([]);
    expect(guide.metres).toBeCloseTo(Math.hypot(to.x - hero.x, to.y - hero.y), 5);
    hero.car = null;
    look();
    expect(guide.way.length).toBeGreaterThan(3);
    // What has to go by boat is no walk, also as long as they are not in one.
    guide.go({ name: "A pier", sea: true, ...to });
    look();
    expect(guide.way).toEqual([]);
    Object.assign(hero, { car: boat, x: to.x + 14, y: to.y });
    look();
    expect(guide.news).toEqual({ name: "A pier", why: "there" });
  });

  test("a spot in the middle of a block counts as far as the street goes", () => {
    const { guide, look, walk } = start();
    const { x, y } = goal();
    // The furthest spot from any street round there.
    let deep = { x, y, off: 0 };
    for (let k = 0; k < 400; k++) {
      const [px, py] = [x + ((k % 20) - 10) * 9, y + (Math.floor(k / 20) - 10) * 9];
      const off = streets.door(px, py)?.off ?? 0;
      if (off > deep.off && off < 80) deep = { x: px, y: py, off };
    }
    expect(deep.off).toBeGreaterThan(15);
    guide.go({ name: "Your spot", x: deep.x, y: deep.y });
    look();
    walk(guide.metres + 100);
    expect(guide.news?.why).toBe("there");
  });
});
