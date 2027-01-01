/**
 * The bank notes that fly from a till into the bag of who holds it up, on paper: where each of the six is, how it is turned, and its colour. It
 * goes through the list of the drawers, so it stays as it is when that code moves.
 */
import { expect, test } from "vitest";
import { NAMED } from "../../draw/drawers";
import type { Street } from "../../draw/part";
import { PATTERN } from "../../draw/solids";

/** To a thousandth, and without a minus before nothing. */
const short = (v: number) => Math.round(v * 1000) / 1000 + 0;

/** What is drawn at this moment for who stands at (20, 30), three metres up. Who fills the bag stands at (20 + `dx`, 30 + `dy`). */
function notes(clock: number, dx: number, dy: number) {
  const flow = { city: "here" };
  const asked: unknown[][] = [];
  const all: { at: number[]; box: unknown[] }[] = [];
  const life = {
    // The floor goes up to the east.
    floor: (x: number) => x / 100,
    layer(...given: unknown[]) {
      asked.push(given);
      return {
        at: (...at: number[]) => ({
          box: (...box: unknown[]) => void all.push({ at: at.map(short), box }),
        }),
      };
    },
  };
  const shop = { toMap: (a: number, b: number) => [20 + a, 30 + b] };
  const world = {
    ...{ flow, hero: { x: 20, y: 30, h: 3 } },
    holdup: { shop, clerk: { a: dx, b: dy } },
  };
  NAMED.till.street({ life, world, clock } as unknown as Street);
  expect(asked).toEqual([[flow, 20, 30, 3]]);
  return all;
}

test("six notes fly from whoever fills the bag to who holds it open", () => {
  const all = notes(2, 3, 4);
  // Where it is, how it is turned, and how high the floor is there.
  expect(all.map(({ at }) => at)).toEqual([
    [22.159, 32.631, -0.146, 0.989, 3.222],
    [21.634, 32.295, -0.962, -0.272, 3.216],
    [21.229, 31.87, 0.393, -0.919, 3.212],
    [21.173, 31.183, 0.861, 0.509, 3.212],
    [20.55, 30.921, -0.615, 0.788, 3.205],
    [22.401, 33.179, -0.702, -0.712, 3.224],
  ]);
  // Flat, in two greens, and highest halfway.
  const GREENS = [
    [112, 196, 122],
    [168, 226, 160],
  ];
  const high = [1.511, 1.739, 1.796, 1.666, 1.385, 1.173];
  expect(all.map(({ box }) => box)).toEqual(
    high.map((z, k) => [
      ...[
        [-0.15, 0.15],
        [-0.08, 0.08],
        [expect.closeTo(z, 3), expect.closeTo(z + 0.03, 3)],
      ],
      ...[GREENS[k % 2], PATTERN.light],
    ]),
  );
});

test("a moment later they are further, and turned", () => {
  expect(notes(2.25, 3, 4).map(({ at }) => at)).toEqual([
    [21.664, 31.799, -0.911, 0.412, 3.217],
    [21.057, 31.525, -0.291, -0.957, 3.211],
    [20.699, 31.064, 0.986, -0.166, 3.207],
    [20.43, 30.537, 0.037, 0.999, 3.204],
    [22.067, 32.955, -0.996, -0.092, 3.221],
    [21.896, 32.354, 0.219, -0.976, 3.219],
  ]);
});

test("on the very same spot they are still somewhere", () => {
  for (const { at } of notes(2, 0, 0)) expect(at.every(Number.isFinite)).toBe(true);
});

test("nobody holds anything up, and nothing flies", () => {
  const world = { holdup: null, hero: {}, flow: {} };
  // There is no layer to ask for here.
  expect(() => NAMED.till.street({ life: {}, world, clock: 2 } as unknown as Street)).not.toThrow();
});
