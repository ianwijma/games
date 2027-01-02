/** Which land somebody is on. What a land is: `land.ts`, and a real one: `jungle/jungle.test.ts`. */
import { expect, test } from "vitest";
import type { Land, LandMaker } from "./land";
import { Lands } from "./lands";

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

test("one that lies over the middle of the world is found there", () => {
  const lands = new Lands();
  const over = lands.join(land("over", 300, 0, 500), MAKER);
  expect([lands.at(0, 0), lands.at(-199, 0), lands.at(-201, 0)]).toEqual([over, over, null]);
});

test("the same land joins once", () => {
  const lands = new Lands();
  const one = lands.join(land("one", 9000, 0, 500), MAKER);
  expect(lands.join(land("one", 9000, 0, 500), MAKER)).toBe(one);
  expect(lands.all.length).toBe(1);
});
