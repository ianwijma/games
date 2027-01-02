/** Which land somebody is on. What a land is: `land.ts`, and a real one: `jungle/jungle.test.ts`. */
import { expect, test, vi } from "vitest";
import { atlasOf } from "./atlas/atlas";
import type { Land, LandMaker, LandPlan } from "./land";
import { KnownLand, Lands } from "./lands";

const MAKER = {} as LandMaker;
const land = (key: string, x: number, y: number, reach: number): Land => ({
  ...{ key, seed: 1, middle: { x, y }, reach },
});

test("a land answers up to its reach, and nobody else does", () => {
  const lands = new Lands();
  expect(lands.at(0, 0)).toBe(null);
  expect(lands.at(1e6, 1e6)).toBe(null);
  // One to the east, a small one before it in the north, and one behind the first.
  const all = [
    lands.join(land("east", 16_000, 0, 8000), MAKER),
    lands.join(land("north", -900, -6000, 1000), MAKER),
    lands.join(land("behind", 40_000, 9000, 15_000), MAKER),
  ];
  // As `at` did it before it looked first whether anybody is out of the city at all.
  const slow = (x: number, y: number) =>
    all.find(({ land: { middle, reach } }) => {
      const [dx, dy] = [x - middle.x, y - middle.y];
      return dx * dx + dy * dy <= reach * reach;
    }) ?? null;
  const found = new Set<string | undefined>();
  for (let x = -12_000; x <= 60_000; x += 250) {
    for (let y = -16_000; y <= 26_000; y += 250) {
      const own = lands.at(x, y);
      found.add(own?.land.key);
      if (own !== slow(x, y)) expect(own, `${x} ${y}`).toBe(slow(x, y));
    }
  }
  expect(found.size).toBe(4);
  // Right on its edge, on the side of the city.
  expect([lands.at(8000, 0), lands.at(7999.9, 0)]).toEqual([all[0], null]);
});

test("with the tens of lands of a whole world, from 10 to 400 km, the same one answers as when all of them are asked", () => {
  const lands = new Lands();
  const all = atlasOf(1, { x0: -5200, y0: -4000, x1: 5200, y1: 4000 }).map(({ name, ...own }) =>
    lands.join({ key: name, ...own }, MAKER),
  );
  expect(all.length).toBeGreaterThan(30);
  const found = new Set<string | undefined>();
  // All round the edge of each, just inside and just outside of it, and from its middle out.
  for (const { land: own } of all) {
    for (let k = 0; k < 720; k++) {
      const a = (k / 720) * Math.PI * 2;
      const far = own.reach * (k % 3 === 0 ? 0.99999 : k % 3 === 1 ? 1.00001 : k / 720);
      const [x, y] = [own.middle.x + Math.cos(a) * far, own.middle.y + Math.sin(a) * far];
      const isOn = ({ land: { middle, reach } }: KnownLand) =>
        (x - middle.x) ** 2 + (y - middle.y) ** 2 <= reach * reach;
      const got = lands.at(x, y);
      found.add(got?.land.key);
      expect(got, `${own.key}, ${k}`).toBe(all.find(isOn) ?? null);
    }
  }
  expect(found.size).toBe(all.length + 1);
});

test("one that lies over the middle of the world is found there", () => {
  const lands = new Lands();
  const over = lands.join(land("over", 300, 0, 500), MAKER);
  expect([lands.at(0, 0), lands.at(-199, 0), lands.at(-201, 0)]).toEqual([over, over, null]);
});

test("a plan is made once on a page, also for a second city with the same land in it, and another land has its own", () => {
  const plan = vi.fn(() => ({}) as LandPlan);
  const of = (at: Land) => new KnownLand(at, { plan } as unknown as LandMaker);
  const [one, same] = [of(land("plans", 9000, 0, 500)), of(land("plans", 9000, 0, 500))];
  expect(same.isPlanned).toBe(false);
  expect(one.plan).toBe(same.plan);
  expect([same.isPlanned, plan.mock.calls.length]).toEqual([true, 1]);
  // Elsewhere, or with other dice, it is another land.
  const others = [of(land("plans", 9500, 0, 500)), of({ ...land("plans", 9000, 0, 500), seed: 2 })];
  for (const other of others) expect(other.plan).not.toBe(one.plan);
  // And one from a worker takes the place of none.
  const sent = {} as LandPlan;
  const [late, early] = [same, of(land("sent", 0, 9000, 500))];
  late.takes(sent);
  early.takes(sent);
  expect([late.plan === one.plan, early.plan === sent, plan.mock.calls.length]).toEqual([
    true,
    true,
    3,
  ]);
});

test("the same land joins once", () => {
  const lands = new Lands();
  const one = lands.join(land("one", 9000, 0, 500), MAKER);
  expect(lands.join(land("one", 9000, 0, 500), MAKER)).toBe(one);
  expect(lands.all.length).toBe(1);
});
